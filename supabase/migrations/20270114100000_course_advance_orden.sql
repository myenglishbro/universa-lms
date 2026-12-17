-- UNIVERSA · Redistribuir las clases del Course Advance (una unidad con más clases, otra con menos). Repetible.
-- Requiere 20270112100000_course_advance_cambios.sql.
-- Se guarda la lista completa de clases ya reordenada, para un salón o para el temario base del nivel.
-- `firma` identifica el temario generado del que salió: si el salón cambia de ciclo o duración, la lista deja de aplicarse.
create table if not exists public.course_advance_orden (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid references public.salones(id) on delete cascade,
  nivel_codigo text,
  firma text not null,
  clases jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  check ((salon_id is null) <> (nivel_codigo is null))
);
create unique index if not exists course_advance_orden_salon on public.course_advance_orden (salon_id) where salon_id is not null;
create unique index if not exists course_advance_orden_base on public.course_advance_orden (nivel_codigo, firma) where salon_id is null;
alter table public.course_advance_orden enable row level security;
revoke all on public.course_advance_orden from anon, authenticated;

create or replace function public.course_advance_cambios_salon(p_salon uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_nivel text;
begin
  if not coalesce(public.puede_gestionar_curso(p_salon) or public.es_estudiante_de(p_salon), false) then
    raise exception 'No tienes acceso a este curso' using errcode = '42501';
  end if;
  select n.codigo into v_nivel from public.salones s join public.niveles n on n.id = s.nivel_id where s.id = p_salon;
  return coalesce((
    select jsonb_agg(jsonb_build_object('clase', c.clase, 'firma', c.firma, 'lineas', c.lineas))
      from public.course_advance_cambios c
     where c.salon_id = p_salon or (c.salon_id is null and c.nivel_codigo = v_nivel)
  ), '[]'::jsonb) || coalesce((
    select jsonb_agg(jsonb_build_object('orden', o.clases, 'firma_curso', o.firma, 'de_salon', o.salon_id is not null))
      from public.course_advance_orden o
     where o.salon_id = p_salon or (o.salon_id is null and o.nivel_codigo = v_nivel)
  ), '[]'::jsonb);
end $$;

-- Guarda (o quita, con p_clases nulo) la distribución. Los cambios sueltos de clases de este salón quedan dentro de la lista
-- (o ya no corresponden a los números), por eso se borran.
create or replace function public.guardar_course_advance_orden(p_salon uuid, p_firma text, p_base boolean, p_clases jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_nivel text;
begin
  perform public.cal_exigir_admin();
  if not exists (select 1 from public.salones where id = p_salon) or coalesce(btrim(p_firma), '') = '' then raise exception 'Salón no válido'; end if;
  if p_clases is not null then
    if jsonb_typeof(p_clases) <> 'array' or jsonb_array_length(p_clases) not between 1 and 400 then raise exception 'La lista de clases no es válida'; end if;
    if exists (select 1 from jsonb_array_elements(p_clases) c where jsonb_typeof(c->'lines') is distinct from 'array') then raise exception 'Hay una clase sin actividades'; end if;
  end if;

  if p_base then
    select n.codigo into v_nivel from public.salones s join public.niveles n on n.id = s.nivel_id where s.id = p_salon;
    if v_nivel is null then raise exception 'El salón no tiene nivel'; end if;
    delete from public.course_advance_orden where salon_id is null and nivel_codigo = v_nivel and firma = p_firma;
    if p_clases is not null then
      insert into public.course_advance_orden (nivel_codigo, firma, clases) values (v_nivel, p_firma, p_clases);
    end if;
  end if;
  delete from public.course_advance_orden where salon_id = p_salon;
  if p_clases is not null and not p_base then
    insert into public.course_advance_orden (salon_id, firma, clases) values (p_salon, p_firma, p_clases);
  end if;
  delete from public.course_advance_cambios where salon_id = p_salon;
end $$;
revoke all on function public.guardar_course_advance_orden(uuid, text, boolean, jsonb) from public, anon;
grant execute on function public.guardar_course_advance_orden(uuid, text, boolean, jsonb) to authenticated;
