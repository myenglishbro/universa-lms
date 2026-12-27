-- UNIVERSA · Selección de docentes (parte 2): formulario público, foto y CV, y link privado de seguimiento. Repetible; se aplica a mano.
--  * La Edge Function `postulacion` (service_role) crea la fila y sube la foto y el CV a un bucket privado.
--  * Cada postulante tiene un `token`: con él consulta SOLO su etapa y sus citas (nunca el motivo ni las notas internas).
-- Requiere 20270117100000_postulantes.sql.

alter table public.postulantes add column if not exists token uuid not null default gen_random_uuid();
alter table public.postulantes add column if not exists origen text not null default 'manual';
alter table public.postulantes add column if not exists ciudad text check (length(ciudad) <= 100);
alter table public.postulantes add column if not exists presentacion text check (length(presentacion) <= 600);
alter table public.postulantes add column if not exists anios_experiencia smallint check (anios_experiencia between 0 and 60);
alter table public.postulantes add column if not exists disponibilidad jsonb not null default '[]'::jsonb;
alter table public.postulantes add column if not exists foto_path text;
alter table public.postulantes add column if not exists cv_path text;
create unique index if not exists postulantes_token_unico on public.postulantes (token);

-- Alta desde el formulario. Devuelve {duplicado: true} sin crear nada si el correo o el celular ya existen (y lo anota en su historial).
create or replace function public.registrar_postulacion(p_datos jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v public.postulantes;
  v_otro public.postulantes;
  v_digitos text;
begin
  -- Freno contra envíos masivos.
  if (select count(*) from public.postulantes where origen = 'formulario' and created_at > now() - interval '1 hour') >= 40 then
    raise exception 'DEMASIADAS';
  end if;
  v := jsonb_populate_record(null::public.postulantes, p_datos);
  v.correo := lower(btrim(v.correo));
  v_digitos := right(regexp_replace(coalesce(v.celular, ''), '\D', '', 'g'), 9);

  select * into v_otro from public.postulantes p
   where p.correo = v.correo
      or (length(v_digitos) = 9 and right(regexp_replace(coalesce(p.celular, ''), '\D', '', 'g'), 9) = v_digitos)
   limit 1;
  if found then
    insert into public.postulante_eventos (postulante_id, etapa, situacion, detalle, autor)
    values (v_otro.id, v_otro.etapa, v_otro.situacion, 'Volvió a enviar el formulario', 'Formulario público');
    return jsonb_build_object('duplicado', true);
  end if;

  insert into public.postulantes (nombre, correo, celular, ciudad, presentacion, formacion, nivel_ingles, anios_experiencia, demo_url, disponibilidad, origen)
  values (v.nombre, v.correo, v.celular, v.ciudad, v.presentacion, v.formacion, v.nivel_ingles, v.anios_experiencia, v.demo_url,
          coalesce(v.disponibilidad, '[]'::jsonb), 'formulario')
  returning * into v;
  insert into public.postulante_eventos (postulante_id, etapa, situacion, detalle, autor)
  values (v.id, v.etapa, v.situacion, 'Postuló desde el formulario', 'Formulario público');
  return jsonb_build_object('id', v.id, 'token', v.token);
end $$;
revoke execute on function public.registrar_postulacion(jsonb) from public, anon, authenticated;
grant execute on function public.registrar_postulacion(jsonb) to service_role;

-- Seguimiento con el link privado. «No continúa» y «stand by» no muestran más que eso.
create or replace function public.seguimiento_postulacion(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'nombre', split_part(btrim(p.nombre), ' ', 1),
    'etapa', case when p.situacion = 'no_continua' then null else p.etapa end,
    'situacion', p.situacion,
    'entrevista_at', case when p.situacion = 'en_proceso' and p.etapa = 'entrevista' then p.entrevista_at end,
    'capacitacion_at', case when p.situacion = 'en_proceso' and p.etapa = 'capacitacion' then p.capacitacion_at end)
  from public.postulantes p where p.token = p_token
$$;
revoke execute on function public.seguimiento_postulacion(uuid) from public;
grant execute on function public.seguimiento_postulacion(uuid) to anon, authenticated;

-- Al crear su cuenta de docente con el mismo correo, se copian los horarios que marcó al postular.
create or replace function public.copiar_disponibilidad_postulante() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.docente_disponibilidad (user_id, dia, hora)
  select distinct new.user_id, x.dia::smallint, x.hora::smallint
    from auth.users u
    join public.postulantes p on p.correo = lower(u.email)
    cross join lateral jsonb_to_recordset(p.disponibilidad) as x(dia int, hora int)
   where u.id = new.user_id and x.dia between 1 and 7 and x.hora between 7 and 22
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists docente_registros_copiar_disponibilidad on public.docente_registros;
create trigger docente_registros_copiar_disponibilidad after insert on public.docente_registros
  for each row execute function public.copiar_disponibilidad_postulante();

-- Archivos privados: los sube solo el servidor; los ve administración y RR. HH.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('postulantes', 'postulantes', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "personal ve archivos de postulantes" on storage.objects;
create policy "personal ve archivos de postulantes" on storage.objects for select to authenticated
  using (bucket_id = 'postulantes' and (select public.ve_personas()));
