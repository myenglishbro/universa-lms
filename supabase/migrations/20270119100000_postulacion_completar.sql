-- UNIVERSA · Completar perfil con el link personal (para quienes ya están en postulantes, p. ej. los cargados del Excel).
-- Repetible; se aplica a mano. Requiere 20270118100000_postulacion_publica.sql.
--  * Quien tiene el token ve y completa SOLO sus datos. Nunca ve etapa interna, motivo ni notas.
--  * «No continúa» y «no recontactar» no pueden usar el link.

-- Lo que el formulario necesita para mostrarse ya lleno.
create or replace function public.datos_para_completar(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'nombre', p.nombre, 'correo', p.correo, 'celular', p.celular, 'ciudad', p.ciudad, 'presentacion', p.presentacion,
    'formacion', p.formacion, 'nivel_ingles', p.nivel_ingles, 'anios_experiencia', p.anios_experiencia, 'demo_url', p.demo_url,
    'disponibilidad', p.disponibilidad, 'tiene_foto', p.foto_path is not null,
    'tiene_cv', p.cv_path is not null or p.cv_url is not null)
  from public.postulantes p where p.token = p_token and p.situacion <> 'no_continua' and not p.no_recontactar
$$;
revoke execute on function public.datos_para_completar(uuid) from public;
grant execute on function public.datos_para_completar(uuid) to anon, authenticated, service_role;

create or replace function public.completar_postulacion(p_token uuid, p_datos jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  a public.postulantes;
  v public.postulantes;
begin
  select * into a from public.postulantes
   where token = p_token and situacion <> 'no_continua' and not no_recontactar for update;
  if not found then raise exception 'ENLACE'; end if;
  v := jsonb_populate_record(a, jsonb_strip_nulls(p_datos));
  -- El correo identifica a la persona: si ya había uno, no se cambia desde aquí.
  v.correo := coalesce(a.correo, lower(btrim(v.correo)));
  if exists (select 1 from public.postulantes p where p.correo = v.correo and p.id <> a.id) then raise exception 'CORREO'; end if;
  update public.postulantes set nombre = v.nombre, correo = v.correo, celular = v.celular, ciudad = v.ciudad,
    presentacion = v.presentacion, formacion = v.formacion, nivel_ingles = v.nivel_ingles,
    anios_experiencia = v.anios_experiencia, demo_url = v.demo_url, disponibilidad = v.disponibilidad, updated_at = now()
   where id = a.id;
  insert into public.postulante_eventos (postulante_id, etapa, situacion, detalle, autor)
  values (a.id, a.etapa, a.situacion, 'Completó su perfil', 'Formulario público');
  return a.id;
end $$;
revoke execute on function public.completar_postulacion(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.completar_postulacion(uuid, jsonb) to service_role;

-- El seguimiento avisa si falta completar el perfil.
create or replace function public.seguimiento_postulacion(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'nombre', split_part(btrim(p.nombre), ' ', 1),
    'etapa', case when p.situacion = 'no_continua' then null else p.etapa end,
    'situacion', p.situacion,
    'incompleto', p.situacion <> 'no_continua' and (p.foto_path is null or p.disponibilidad = '[]'::jsonb),
    'entrevista_at', case when p.situacion = 'en_proceso' and p.etapa = 'entrevista' then p.entrevista_at end,
    'capacitacion_at', case when p.situacion = 'en_proceso' and p.etapa = 'capacitacion' then p.capacitacion_at end)
  from public.postulantes p where p.token = p_token
$$;
