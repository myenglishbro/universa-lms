-- UNIVERSA · Clases del salón para el calendario con Course Advance. Repetible.
-- El número de clase del temario sale de TODAS las clases no canceladas (pasadas y futuras), que el estudiante no puede leer directo.
create or replace function public.course_advance_sesiones(p_salon uuid)
returns table (id uuid, fecha date, hora_inicio time, hora_fin time, tipo text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not coalesce(public.puede_gestionar_curso(p_salon) or public.es_estudiante_de(p_salon), false) then
    raise exception 'No tienes acceso a este curso' using errcode = '42501';
  end if;
  return query
    select s.id, s.fecha, s.hora_inicio, s.hora_fin, s.tipo
      from public.salon_sesiones s
     where s.salon_id = p_salon and s.estado <> 'cancelada'
     order by s.fecha, s.hora_inicio;
end $$;
revoke all on function public.course_advance_sesiones(uuid) from public, anon;
grant execute on function public.course_advance_sesiones(uuid) to authenticated;
