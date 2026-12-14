-- UNIVERSA · Anuncios también para estudiantes: cada anuncio tiene un público (docentes, estudiantes o todos).
--
-- Requiere 20270104100000_anuncios.sql. Los anuncios que ya existen quedan solo para docentes.
-- Repetible (idempotente). Aplicar con `supabase db query --remote --yes --file` (nunca db push).

begin;

alter table public.anuncios add column if not exists audiencia text not null default 'docentes';
alter table public.anuncios drop constraint if exists anuncios_audiencia_chk;
alter table public.anuncios add constraint anuncios_audiencia_chk check (audiencia in ('docentes', 'estudiantes', 'todos'));

create table if not exists public.anuncios_lecturas_estudiantes (
  anuncio_id uuid not null references public.anuncios (id) on delete cascade,
  alumno_id uuid not null references public.alumnos (id) on delete cascade,
  leido_en timestamptz not null default now(),
  primary key (anuncio_id, alumno_id)
);
alter table public.anuncios_lecturas_estudiantes enable row level security;
revoke all on public.anuncios_lecturas_estudiantes from anon, authenticated;

-- Cambian los parámetros o las columnas devueltas: se reemplazan las funciones anteriores.
-- Los parámetros nuevos tienen valor por defecto, así la versión ya publicada de la web sigue funcionando.
drop function if exists public.guardar_anuncio(uuid, text, text, text, text, boolean, date);
drop function if exists public.anuncios_admin();
drop function if exists public.mis_anuncios();
drop function if exists public.marcar_anuncio_leido(uuid);

-- Administración: crear (p_id null) o editar. p_audiencia null al editar conserva el público que tenía.
create or replace function public.guardar_anuncio(p_id uuid, p_titulo text, p_mensaje text, p_imagen text, p_enlace text, p_importante boolean, p_vence date, p_audiencia text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_titulo text := btrim(coalesce(p_titulo, ''));
  v_mensaje text := btrim(coalesce(p_mensaje, ''));
  v_imagen text := nullif(btrim(coalesce(p_imagen, '')), '');
  v_enlace text := nullif(btrim(coalesce(p_enlace, '')), '');
  v_id uuid;
begin
  if not (select public.es_admin()) then raise exception 'Only administration can publish announcements' using errcode = '42501'; end if;
  if length(v_titulo) < 3 or length(v_titulo) > 120 then raise exception 'Write a title (3 to 120 characters)'; end if;
  if v_mensaje = '' and v_imagen is null then raise exception 'Add a message or an image'; end if;
  if length(v_mensaje) > 4000 then raise exception 'The message allows up to 4000 characters'; end if;
  if coalesce(v_imagen !~ '^https://', false) or coalesce(v_enlace !~ '^https://', false) then raise exception 'Links must start with https://'; end if;
  if p_audiencia not in ('docentes', 'estudiantes', 'todos') then raise exception 'Choose who the announcement is for'; end if;
  if p_id is null then
    insert into public.anuncios (titulo, mensaje, imagen_url, enlace_url, importante, vence, audiencia)
    values (v_titulo, v_mensaje, v_imagen, v_enlace, coalesce(p_importante, false), p_vence, coalesce(p_audiencia, 'docentes')) returning id into v_id;
  else
    update public.anuncios set titulo = v_titulo, mensaje = v_mensaje, imagen_url = v_imagen, enlace_url = v_enlace, importante = coalesce(p_importante, false), vence = p_vence,
           audiencia = coalesce(p_audiencia, audiencia)
     where id = p_id returning id into v_id;
    if v_id is null then raise exception 'That announcement no longer exists'; end if;
  end if;
  return v_id;
end $$;

-- Administración: todos los anuncios con quién confirmó y quién falta, por separado (solo cuentas de portal del público elegido).
create or replace function public.anuncios_admin() returns table (id uuid, titulo text, mensaje text, imagen_url text, enlace_url text, importante boolean, vence date, creado_en timestamptz, audiencia text, leyeron text[], faltan text[], leyeron_estudiantes text[], faltan_estudiantes text[])
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not (select public.es_admin()) then raise exception 'Only administration can manage announcements' using errcode = '42501'; end if;
  return query
    with docentes_cuenta as (
      select d.id, d.nombre::text as nombre from public.docentes d
       where d.activo and exists (select 1 from public.cuenta_roles c where c.rol = 'docente' and c.docente_id = d.id)
    ), alumnos_cuenta as (
      select al.id, al.nombre::text as nombre from public.alumnos al
       where al.activo and exists (select 1 from public.cuenta_roles c where c.rol = 'estudiante' and c.alumno_id = al.id)
    )
    select a.id, a.titulo, a.mensaje, a.imagen_url, a.enlace_url, a.importante, a.vence, a.creado_en, a.audiencia,
      array(select d.nombre from docentes_cuenta d where a.audiencia <> 'estudiantes' and exists (select 1 from public.anuncios_lecturas l where l.anuncio_id = a.id and l.docente_id = d.id) order by d.nombre),
      array(select d.nombre from docentes_cuenta d where a.audiencia <> 'estudiantes' and not exists (select 1 from public.anuncios_lecturas l where l.anuncio_id = a.id and l.docente_id = d.id) order by d.nombre),
      array(select e.nombre from alumnos_cuenta e where a.audiencia <> 'docentes' and exists (select 1 from public.anuncios_lecturas_estudiantes l where l.anuncio_id = a.id and l.alumno_id = e.id) order by e.nombre),
      array(select e.nombre from alumnos_cuenta e where a.audiencia <> 'docentes' and not exists (select 1 from public.anuncios_lecturas_estudiantes l where l.anuncio_id = a.id and l.alumno_id = e.id) order by e.nombre)
    from public.anuncios a order by a.creado_en desc;
end $$;

-- Portal: anuncios vigentes para la vista con la que se entra (p_rol: 'docente' o 'estudiante') y si ya los confirmó.
create or replace function public.mis_anuncios(p_rol text default 'docente') returns table (id uuid, titulo text, mensaje text, imagen_url text, enlace_url text, importante boolean, creado_en timestamptz, leido boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_doc uuid := case when p_rol = 'docente' then public.docente_actual() end;
  v_alu uuid := case when p_rol = 'estudiante' then public.alumno_actual() end;
begin
  if v_doc is null and v_alu is null then raise exception 'Only teachers and students can see announcements' using errcode = '42501'; end if;
  return query
    select a.id, a.titulo, a.mensaje, a.imagen_url, a.enlace_url, a.importante, a.creado_en,
      exists (select 1 from public.anuncios_lecturas l where l.anuncio_id = a.id and l.docente_id = v_doc)
      or exists (select 1 from public.anuncios_lecturas_estudiantes e where e.anuncio_id = a.id and e.alumno_id = v_alu)
    from public.anuncios a
    where (a.vence is null or a.vence >= public.hoy_lima())
      and a.audiencia in ('todos', case when v_doc is not null then 'docentes' else 'estudiantes' end)
    order by a.creado_en desc;
end $$;

create or replace function public.marcar_anuncio_leido(p_id uuid, p_rol text default 'docente') returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_doc uuid := case when p_rol = 'docente' then public.docente_actual() end;
  v_alu uuid := case when p_rol = 'estudiante' then public.alumno_actual() end;
begin
  if v_doc is not null then
    insert into public.anuncios_lecturas (anuncio_id, docente_id)
    select a.id, v_doc from public.anuncios a where a.id = p_id and a.audiencia in ('todos', 'docentes')
    on conflict do nothing;
  elsif v_alu is not null then
    insert into public.anuncios_lecturas_estudiantes (anuncio_id, alumno_id)
    select a.id, v_alu from public.anuncios a where a.id = p_id and a.audiencia in ('todos', 'estudiantes')
    on conflict do nothing;
  else
    raise exception 'Only teachers and students can confirm announcements' using errcode = '42501';
  end if;
end $$;

revoke execute on function public.guardar_anuncio(uuid, text, text, text, text, boolean, date, text), public.anuncios_admin(), public.mis_anuncios(text), public.marcar_anuncio_leido(uuid, text) from public, anon;
grant execute on function public.guardar_anuncio(uuid, text, text, text, text, boolean, date, text), public.anuncios_admin(), public.mis_anuncios(text), public.marcar_anuncio_leido(uuid, text) to authenticated;

notify pgrst, 'reload schema';

commit;
