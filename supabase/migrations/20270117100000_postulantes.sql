-- UNIVERSA · Selección de docentes (parte 1): postulantes, etapas e historial. Repetible; se aplica a mano (no hay `db push`).
--  * Un postulante NO tiene cuenta ni es docente: no aparece en «Profesores» ni al asignar salones.
--  * Etapa (dónde va): postulacion → validacion → entrevista → contrato → cuenta → capacitacion → listo.
--  * Situación (cómo va): en_proceso, stand_by o no_continua. El motivo y «no recontactar» son de uso interno.
--  * Lo gestionan administración y RR. HH. (ve_personas). Cada cambio queda en el historial con quién y cuándo.
-- Requiere las migraciones de rol RR. HH. (20261124) y registro de docentes (20261121).

create table if not exists public.postulantes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (btrim(nombre) <> '' and length(nombre) <= 200),
  correo text check (correo is null or (correo = lower(btrim(correo)) and length(correo) <= 200)),
  celular text check (length(celular) <= 40),
  formacion text check (length(formacion) <= 500),
  nivel_ingles text check (nivel_ingles in ('B2', 'C1', 'C2', 'Native')),
  cv_url text check (cv_url is null or (cv_url ~ '^https://' and length(cv_url) <= 2000)),
  demo_url text check (demo_url is null or (demo_url ~ '^https://' and length(demo_url) <= 2000)),
  disponibilidad_url text check (disponibilidad_url is null or (disponibilidad_url ~ '^https://' and length(disponibilidad_url) <= 2000)),
  fecha_postulacion date not null default current_date,
  etapa text not null default 'postulacion'
    check (etapa in ('postulacion', 'validacion', 'entrevista', 'contrato', 'cuenta', 'capacitacion', 'listo')),
  situacion text not null default 'en_proceso' check (situacion in ('en_proceso', 'stand_by', 'no_continua')),
  motivo text check (length(motivo) <= 1000),
  no_recontactar boolean not null default false,
  entrevista_at timestamp, -- hora de Lima
  contrato_recibido date,
  capacitacion_at timestamp, -- hora de Lima
  capacitacion_responsable text check (length(capacitacion_responsable) <= 100),
  capacitacion_completada date,
  notas text check (length(notas) <= 2000),
  desde timestamptz not null default now(), -- cuándo entró a la etapa/situación actual
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists postulantes_correo_unico on public.postulantes (correo) where correo is not null;

create table if not exists public.postulante_eventos (
  id bigint generated always as identity primary key,
  postulante_id uuid not null references public.postulantes(id) on delete cascade,
  etapa text not null,
  situacion text not null,
  detalle text,
  autor text,
  created_at timestamptz not null default now()
);
create index if not exists postulante_eventos_postulante_idx on public.postulante_eventos (postulante_id, created_at desc);

alter table public.postulantes enable row level security;
alter table public.postulante_eventos enable row level security;
drop policy if exists "personal consulta" on public.postulantes;
create policy "personal consulta" on public.postulantes for select to authenticated using ((select public.ve_personas()));
drop policy if exists "personal consulta" on public.postulante_eventos;
create policy "personal consulta" on public.postulante_eventos for select to authenticated using ((select public.ve_personas()));
-- Sin políticas de escritura: se escribe solo con las funciones de abajo.

-- Lista con la marca de «ya tiene cuenta / ya es docente» (se reconoce por el correo).
create or replace function public.admin_postulantes() returns setof jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.ve_personas() then raise exception 'No autorizado' using errcode = '42501'; end if;
  return query
    select to_jsonb(p) || jsonb_build_object(
             'tiene_cuenta', c.user_id is not null,
             'es_docente', c.docente_id is not null)
      from public.postulantes p
      left join lateral (
        select r.user_id, r.docente_id from public.docente_registros r join auth.users u on u.id = r.user_id
         where lower(u.email) = p.correo limit 1) c on true
     order by p.desde, p.id;
end $$;

-- Crea (sin id) o corrige (con id) los datos de un postulante. No cambia su etapa.
create or replace function public.admin_guardar_postulante(p_datos jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := nullif(p_datos->>'id', '')::uuid;
  v public.postulantes;
  v_otro public.postulantes;
  v_digitos text;
begin
  if not public.ve_personas() then raise exception 'No autorizado' using errcode = '42501'; end if;
  v := jsonb_populate_record(null::public.postulantes, jsonb_build_object(
    'nombre', btrim(coalesce(p_datos->>'nombre', '')),
    'correo', nullif(lower(btrim(coalesce(p_datos->>'correo', ''))), ''),
    'celular', nullif(btrim(coalesce(p_datos->>'celular', '')), ''),
    'formacion', nullif(btrim(coalesce(p_datos->>'formacion', '')), ''),
    'nivel_ingles', nullif(p_datos->>'nivel_ingles', ''),
    'cv_url', nullif(btrim(coalesce(p_datos->>'cv_url', '')), ''),
    'demo_url', nullif(btrim(coalesce(p_datos->>'demo_url', '')), ''),
    'disponibilidad_url', nullif(btrim(coalesce(p_datos->>'disponibilidad_url', '')), ''),
    'notas', nullif(btrim(coalesce(p_datos->>'notas', '')), '')));
  if v.nombre = '' then raise exception 'Escribe el nombre'; end if;
  if v.correo is null and v.celular is null then raise exception 'Indica un correo o un celular'; end if;

  -- Duplicados por correo o por los últimos 9 dígitos del celular.
  v_digitos := right(regexp_replace(coalesce(v.celular, ''), '\D', '', 'g'), 9);
  select * into v_otro from public.postulantes p
   where p.id is distinct from v_id
     and ((v.correo is not null and p.correo = v.correo)
       or (length(v_digitos) = 9 and right(regexp_replace(coalesce(p.celular, ''), '\D', '', 'g'), 9) = v_digitos))
   order by p.no_recontactar desc limit 1;
  if found then
    raise exception '% ya está en postulantes con ese correo o celular%', v_otro.nombre,
      case when v_otro.no_recontactar then ' y está marcado como NO RECONTACTAR' else '' end;
  end if;

  if v_id is null then
    insert into public.postulantes (nombre, correo, celular, formacion, nivel_ingles, cv_url, demo_url, disponibilidad_url, notas)
    values (v.nombre, v.correo, v.celular, v.formacion, v.nivel_ingles, v.cv_url, v.demo_url, v.disponibilidad_url, v.notas)
    returning id into v_id;
    insert into public.postulante_eventos (postulante_id, etapa, situacion, detalle, autor)
    values (v_id, 'postulacion', 'en_proceso', 'Alta', (select u.email from auth.users u where u.id = (select auth.uid())));
  else
    update public.postulantes set nombre = v.nombre, correo = v.correo, celular = v.celular, formacion = v.formacion,
      nivel_ingles = v.nivel_ingles, cv_url = v.cv_url, demo_url = v.demo_url, disponibilidad_url = v.disponibilidad_url,
      notas = v.notas, updated_at = now()
     where id = v_id;
    if not found then raise exception 'Ese postulante ya no existe'; end if;
  end if;
  return v_id;
end $$;

-- Cambia etapa, situación y datos de la etapa. Solo se modifican las claves que lleguen.
create or replace function public.admin_mover_postulante(p_id uuid, p_cambios jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.postulantes;
  n public.postulantes;
begin
  if not public.ve_personas() then raise exception 'No autorizado' using errcode = '42501'; end if;
  select * into a from public.postulantes where id = p_id for update;
  if not found then raise exception 'Ese postulante ya no existe'; end if;
  n := jsonb_populate_record(a, (
    select coalesce(jsonb_object_agg(key, case when value = '""'::jsonb then 'null'::jsonb else value end), '{}'::jsonb)
      from jsonb_each(p_cambios)
     where key in ('etapa', 'situacion', 'motivo', 'no_recontactar', 'entrevista_at', 'contrato_recibido',
                   'capacitacion_at', 'capacitacion_responsable', 'capacitacion_completada')));
  if n.situacion = 'no_continua' and btrim(coalesce(n.motivo, '')) = '' then raise exception 'Escribe el motivo'; end if;
  if n.situacion <> 'no_continua' then n.no_recontactar := false; end if;
  if n.situacion = 'en_proceso' then n.motivo := null; end if;

  update public.postulantes set etapa = n.etapa, situacion = n.situacion, motivo = n.motivo,
    no_recontactar = coalesce(n.no_recontactar, false), entrevista_at = n.entrevista_at, contrato_recibido = n.contrato_recibido,
    capacitacion_at = n.capacitacion_at, capacitacion_responsable = n.capacitacion_responsable,
    capacitacion_completada = n.capacitacion_completada,
    desde = case when (n.etapa, n.situacion) is distinct from (a.etapa, a.situacion) then now() else desde end,
    updated_at = now()
   where id = p_id;

  if (n.etapa, n.situacion) is distinct from (a.etapa, a.situacion) then
    insert into public.postulante_eventos (postulante_id, etapa, situacion, detalle, autor)
    values (p_id, n.etapa, n.situacion, n.motivo, (select u.email from auth.users u where u.id = (select auth.uid())));
  end if;
end $$;

revoke execute on function public.admin_postulantes(), public.admin_guardar_postulante(jsonb), public.admin_mover_postulante(uuid, jsonb) from public, anon;
grant execute on function public.admin_postulantes(), public.admin_guardar_postulante(jsonb), public.admin_mover_postulante(uuid, jsonb) to authenticated;
