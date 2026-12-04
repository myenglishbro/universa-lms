-- UNIVERSA · Anuncios para docentes: administración publica; el docente los ve al entrar y confirma con «Got it».
--
-- Repetible (idempotente). Aplicar con `supabase db query --remote --yes --file` (nunca db push).

begin;

create table if not exists public.anuncios (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (length(btrim(titulo)) between 3 and 120),
  mensaje text not null default '' check (length(mensaje) <= 4000),
  imagen_url text check (imagen_url ~ '^https://'),
  enlace_url text check (enlace_url ~ '^https://'),
  importante boolean not null default false,
  vence date, -- último día en que se muestra; null = sin vencimiento
  creado_en timestamptz not null default now(),
  check (btrim(mensaje) <> '' or imagen_url is not null)
);

create table if not exists public.anuncios_lecturas (
  anuncio_id uuid not null references public.anuncios (id) on delete cascade,
  docente_id uuid not null references public.docentes (id) on delete cascade,
  leido_en timestamptz not null default now(),
  primary key (anuncio_id, docente_id)
);

-- Sin políticas: solo se accede por las funciones de abajo.
alter table public.anuncios enable row level security;
alter table public.anuncios_lecturas enable row level security;
revoke all on public.anuncios, public.anuncios_lecturas from anon, authenticated;

-- Administración: crear (p_id null) o editar. Editar no borra las confirmaciones de lectura.
create or replace function public.guardar_anuncio(p_id uuid, p_titulo text, p_mensaje text, p_imagen text, p_enlace text, p_importante boolean, p_vence date) returns uuid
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
  if p_id is null then
    insert into public.anuncios (titulo, mensaje, imagen_url, enlace_url, importante, vence)
    values (v_titulo, v_mensaje, v_imagen, v_enlace, coalesce(p_importante, false), p_vence) returning id into v_id;
  else
    update public.anuncios set titulo = v_titulo, mensaje = v_mensaje, imagen_url = v_imagen, enlace_url = v_enlace, importante = coalesce(p_importante, false), vence = p_vence
     where id = p_id returning id into v_id;
    if v_id is null then raise exception 'That announcement no longer exists'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.eliminar_anuncio(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (select public.es_admin()) then raise exception 'Only administration can delete announcements' using errcode = '42501'; end if;
  delete from public.anuncios where id = p_id;
end $$;

-- Administración: todos los anuncios con quién ya confirmó y quién falta (docentes con cuenta de portal).
create or replace function public.anuncios_admin() returns table (id uuid, titulo text, mensaje text, imagen_url text, enlace_url text, importante boolean, vence date, creado_en timestamptz, leyeron text[], faltan text[])
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not (select public.es_admin()) then raise exception 'Only administration can manage announcements' using errcode = '42501'; end if;
  return query
    with con_cuenta as (
      select d.id, d.nombre::text as nombre from public.docentes d
       where d.activo and exists (select 1 from public.cuenta_roles c where c.rol = 'docente' and c.docente_id = d.id)
    )
    select a.id, a.titulo, a.mensaje, a.imagen_url, a.enlace_url, a.importante, a.vence, a.creado_en,
      array(select d.nombre from con_cuenta d where exists (select 1 from public.anuncios_lecturas l where l.anuncio_id = a.id and l.docente_id = d.id) order by d.nombre),
      array(select d.nombre from con_cuenta d where not exists (select 1 from public.anuncios_lecturas l where l.anuncio_id = a.id and l.docente_id = d.id) order by d.nombre)
    from public.anuncios a order by a.creado_en desc;
end $$;

-- Docente: anuncios vigentes y si ya los confirmó.
create or replace function public.mis_anuncios() returns table (id uuid, titulo text, mensaje text, imagen_url text, enlace_url text, importante boolean, creado_en timestamptz, leido boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_doc uuid := public.docente_actual();
begin
  if v_doc is null then raise exception 'Only teachers can see announcements' using errcode = '42501'; end if;
  return query
    select a.id, a.titulo, a.mensaje, a.imagen_url, a.enlace_url, a.importante, a.creado_en,
      exists (select 1 from public.anuncios_lecturas l where l.anuncio_id = a.id and l.docente_id = v_doc)
    from public.anuncios a
    where a.vence is null or a.vence >= public.hoy_lima()
    order by a.creado_en desc;
end $$;

create or replace function public.marcar_anuncio_leido(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid := public.docente_actual();
begin
  if v_doc is null then raise exception 'Only teachers can confirm announcements' using errcode = '42501'; end if;
  insert into public.anuncios_lecturas (anuncio_id, docente_id)
  select a.id, v_doc from public.anuncios a where a.id = p_id
  on conflict do nothing;
end $$;

revoke execute on function public.guardar_anuncio(uuid, text, text, text, text, boolean, date), public.eliminar_anuncio(uuid), public.anuncios_admin(), public.mis_anuncios(), public.marcar_anuncio_leido(uuid) from public, anon;
grant execute on function public.guardar_anuncio(uuid, text, text, text, text, boolean, date), public.eliminar_anuncio(uuid), public.anuncios_admin(), public.mis_anuncios(), public.marcar_anuncio_leido(uuid) to authenticated;

commit;
