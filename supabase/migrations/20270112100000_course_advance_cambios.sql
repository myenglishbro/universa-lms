-- UNIVERSA · Cambios al Course Advance. Repetible.
-- El temario se sigue generando solo; aquí se guardan únicamente las clases que administración cambió:
--   · de un salón: por número de clase (salon_id + clase);
--   · del temario base de un nivel: por la «firma» de la clase original (nivel_codigo + firma), y vale para todos sus salones.
-- Si hay las dos, manda la del salón. Nadie lee ni escribe la tabla directo: solo las dos funciones.
create table if not exists public.course_advance_cambios (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid references public.salones(id) on delete cascade,
  clase integer check (clase > 0),
  nivel_codigo text,
  firma text,
  lineas jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  check ((salon_id is not null and clase is not null and nivel_codigo is null and firma is null)
      or (salon_id is null and clase is null and nivel_codigo is not null and firma is not null))
);
create unique index if not exists course_advance_cambios_salon on public.course_advance_cambios (salon_id, clase) where salon_id is not null;
create unique index if not exists course_advance_cambios_base on public.course_advance_cambios (nivel_codigo, firma) where salon_id is null;
alter table public.course_advance_cambios enable row level security;
revoke all on public.course_advance_cambios from anon, authenticated;

-- Cambios que aplican a un salón: los suyos y los del temario base de su nivel.
create or replace function public.course_advance_cambios_salon(p_salon uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(public.puede_gestionar_curso(p_salon) or public.es_estudiante_de(p_salon), false) then
    raise exception 'No tienes acceso a este curso' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('clase', c.clase, 'firma', c.firma, 'lineas', c.lineas))
      from public.course_advance_cambios c
     where c.salon_id = p_salon
        or (c.salon_id is null and c.nivel_codigo = (select n.codigo from public.salones s join public.niveles n on n.id = s.nivel_id where s.id = p_salon))
  ), '[]'::jsonb);
end $$;

-- Guarda (o quita, con p_lineas nulo) un cambio. Con p_firma se cambia el temario base del nivel del salón.
create or replace function public.guardar_course_advance(p_salon uuid, p_clase integer, p_firma text, p_lineas jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_nivel text;
begin
  perform public.cal_exigir_admin();
  if p_lineas is not null then
    if jsonb_typeof(p_lineas) <> 'array' or jsonb_array_length(p_lineas) not between 1 and 30 then
      raise exception 'La clase necesita entre 1 y 30 actividades';
    end if;
    if exists (select 1 from jsonb_array_elements(p_lineas) l
                where jsonb_typeof(l) <> 'object' or btrim(coalesce(l->>'t', '')) = '' or length(l->>'t') > 500 or length(coalesce(l->>'m', '')) > 20) then
      raise exception 'Revisa las actividades: falta el texto o es demasiado largo';
    end if;
  end if;

  if p_firma is null then
    if not exists (select 1 from public.salones where id = p_salon) or coalesce(p_clase, 0) < 1 then raise exception 'Clase no válida'; end if;
    delete from public.course_advance_cambios where salon_id = p_salon and clase = p_clase;
    if p_lineas is not null then
      insert into public.course_advance_cambios (salon_id, clase, lineas) values (p_salon, p_clase, p_lineas);
    end if;
  else
    select n.codigo into v_nivel from public.salones s join public.niveles n on n.id = s.nivel_id where s.id = p_salon;
    if v_nivel is null then raise exception 'El salón no tiene nivel'; end if;
    delete from public.course_advance_cambios where salon_id is null and nivel_codigo = v_nivel and firma = p_firma;
    if p_lineas is not null then
      insert into public.course_advance_cambios (nivel_codigo, firma, lineas) values (v_nivel, p_firma, p_lineas);
    end if;
  end if;
end $$;

revoke all on function public.course_advance_cambios_salon(uuid), public.guardar_course_advance(uuid, integer, text, jsonb) from public, anon;
grant execute on function public.course_advance_cambios_salon(uuid), public.guardar_course_advance(uuid, integer, text, jsonb) to authenticated;
