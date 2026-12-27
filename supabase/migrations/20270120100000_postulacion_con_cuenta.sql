-- UNIVERSA · El postulante crea su cuenta al postular y sigue su avance dentro de la plataforma. Repetible; se aplica a mano.
--  * La cuenta se enlaza con la postulación SOLO desde el servidor (user_id). Nunca por el correo: no se verifica.
--  * Sin activar, la cuenta no tiene acceso a datos académicos. «Profesores registrados» no la muestra hasta activarla.
-- Requiere 20270119100000_postulacion_completar.sql.

alter table public.postulantes add column if not exists user_id uuid references auth.users(id) on delete set null;
create unique index if not exists postulantes_user_unico on public.postulantes (user_id) where user_id is not null;

-- Servidor: enlaza la cuenta recién creada y deja lista su ficha para poder activarla después.
create or replace function public.vincular_cuenta_postulante(p_id uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.postulantes;
  v_palabras text[];
  v_n int;
  v_corte int;
begin
  update public.postulantes set user_id = p_user where id = p_id and user_id is null returning * into p;
  if not found then raise exception 'Esta postulación ya tiene cuenta'; end if;
  v_palabras := regexp_split_to_array(btrim(p.nombre), '\s+');
  v_n := array_length(v_palabras, 1);
  v_corte := case when v_n >= 4 then v_n - 2 else greatest(v_n - 1, 1) end;
  insert into public.docente_registros (user_id, nombres, apellidos, celular, direccion)
  values (p_user, left(array_to_string(v_palabras[1:v_corte], ' '), 100),
          left(coalesce(nullif(array_to_string(v_palabras[v_corte + 1:v_n], ' '), ''), '-'), 100),
          left(coalesce(nullif(btrim(p.celular), ''), '-'), 30), coalesce(nullif(btrim(p.ciudad), ''), '-'))
  on conflict (user_id) do nothing;
end $$;
revoke execute on function public.vincular_cuenta_postulante(uuid, uuid) from public, anon, authenticated;
grant execute on function public.vincular_cuenta_postulante(uuid, uuid) to service_role;

-- El postulante con sesión: su propio avance (sin motivo ni notas). null = su cuenta no tiene postulación.
create or replace function public.mi_postulacion() returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.seguimiento_postulacion(p.token) || jsonb_build_object('token', p.token)
    from public.postulantes p where p.user_id = (select auth.uid())
$$;
revoke execute on function public.mi_postulacion() from public, anon;
grant execute on function public.mi_postulacion() to authenticated;

create or replace function public.datos_para_completar(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'nombre', p.nombre, 'correo', p.correo, 'celular', p.celular, 'ciudad', p.ciudad, 'presentacion', p.presentacion,
    'formacion', p.formacion, 'nivel_ingles', p.nivel_ingles, 'anios_experiencia', p.anios_experiencia, 'demo_url', p.demo_url,
    'disponibilidad', p.disponibilidad, 'tiene_foto', p.foto_path is not null,
    'tiene_cv', p.cv_path is not null or p.cv_url is not null,
    'tiene_cuenta', p.user_id is not null or exists (select 1 from auth.users u where lower(u.email) = p.correo))
  from public.postulantes p where p.token = p_token and p.situacion <> 'no_continua' and not p.no_recontactar
$$;

-- Si ya tiene cuenta y vuelve a completar su perfil, sus horarios de la cuenta se actualizan también.
create or replace function public.sincronizar_horarios_postulante() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is not null and exists (select 1 from public.docente_registros r where r.user_id = new.user_id) then
    delete from public.docente_disponibilidad where user_id = new.user_id;
    insert into public.docente_disponibilidad (user_id, dia, hora)
    select distinct new.user_id, x.dia::smallint, x.hora::smallint
      from jsonb_to_recordset(new.disponibilidad) as x(dia int, hora int)
     where x.dia between 1 and 7 and x.hora between 7 and 22;
  end if;
  return new;
end $$;
drop trigger if exists postulantes_sincronizar_horarios on public.postulantes;
create trigger postulantes_sincronizar_horarios after update of disponibilidad, user_id on public.postulantes
  for each row when (new.disponibilidad <> '[]'::jsonb) execute function public.sincronizar_horarios_postulante();

-- Al activarlo como docente, su postulación pasa a «Listo».
create or replace function public.marcar_postulante_activado() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.postulantes set etapa = 'listo', situacion = 'en_proceso', motivo = null, desde = now(), updated_at = now()
   where user_id = new.user_id and etapa <> 'listo';
  if found then
    insert into public.postulante_eventos (postulante_id, etapa, situacion, detalle, autor)
    select id, etapa, situacion, 'Activado como docente', (select u.email from auth.users u where u.id = (select auth.uid()))
      from public.postulantes where user_id = new.user_id;
  end if;
  return new;
end $$;
drop trigger if exists docente_registros_marcar_postulante on public.docente_registros;
create trigger docente_registros_marcar_postulante after update of docente_id on public.docente_registros
  for each row when (new.docente_id is not null and old.docente_id is null) execute function public.marcar_postulante_activado();

create or replace function public.admin_postulantes() returns setof jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.ve_personas() then raise exception 'No autorizado' using errcode = '42501'; end if;
  return query
    select to_jsonb(p) || jsonb_build_object('tiene_cuenta', c.user_id is not null, 'es_docente', c.docente_id is not null)
      from public.postulantes p
      left join lateral (
        select r.user_id, r.docente_id from public.docente_registros r join auth.users u on u.id = r.user_id
         where r.user_id = p.user_id or lower(u.email) = p.correo
         order by (r.user_id = p.user_id) desc nulls last limit 1) c on true
     order by p.desde, p.id;
end $$;

-- «Profesores registrados» no muestra a los postulantes sin activar (parte de la versión de 20261124, con RR. HH.).
create or replace function public.admin_registros_docentes() returns table (
  user_id uuid, nombres text, apellidos text, celular text, direccion text, foto_url text, correo text,
  docente_id uuid, docente_activo boolean, created_at timestamptz, disponibilidad jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select public.ve_personas()) then
    raise exception 'No tienes permisos para realizar esta acción' using errcode = '42501';
  end if;
  return query
    select r.user_id, r.nombres, r.apellidos, r.celular, r.direccion, r.foto_url, u.email::text,
           r.docente_id, d.activo, r.created_at,
           coalesce((select jsonb_agg(jsonb_build_object('dia', x.dia, 'hora', x.hora)) from public.docente_disponibilidad x where x.user_id = r.user_id), '[]'::jsonb)
      from public.docente_registros r
      join auth.users u on u.id = r.user_id
      left join public.docentes d on d.id = r.docente_id
     where r.docente_id is not null or not exists (select 1 from public.postulantes p where p.user_id = r.user_id)
     order by (r.docente_id is null) desc, r.created_at desc;
end $$;
