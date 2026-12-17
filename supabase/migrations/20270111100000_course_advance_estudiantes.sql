-- UNIVERSA · El estudiante ve el Course Advance de su salón.
-- El estudiante no puede leer salones, planes ni frecuencias: esta función entrega solo lo que hace falta para armar el temario,
-- a administración, al docente del salón y a los estudiantes matriculados. Repetible.
create or replace function public.course_advance_parametros(p_salon uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(public.puede_gestionar_curso(p_salon) or public.es_estudiante_de(p_salon), false) then
    raise exception 'No tienes acceso a este curso' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'nombre', s.nombre,
      'capacidad', s.capacidad,
      'ciclo_desde', s.ciclo_desde,
      'ciclo_hasta', s.ciclo_hasta,
      'nivel_codigo', n.codigo,
      'minutos_plan', p.minutos_clase,
      'tipo_alumno', p.tipo_alumno,
      'modalidad_codigo', m.codigo,
      'minutos_frecuencia', f.minutos_por_clase[1],
      'formato', f.formato,
      'minutos_horario', (select (extract(epoch from (h.hora_fin - h.hora_inicio)) / 60)::int from public.salon_horarios h where h.salon_id = s.id limit 1),
      'paquete', exists (select 1 from public.paquetes_horas x where x.salon_id = s.id and not x.anulado)
    )
    from public.salones s
    left join public.niveles n on n.id = s.nivel_id
    left join public.planes_academicos p on p.id = s.plan_id
    left join public.modalidades m on m.id = p.modalidad_id
    left join public.frecuencias f on f.id = s.frecuencia_id
    where s.id = p_salon
  );
end $$;
revoke all on function public.course_advance_parametros(uuid) from public, anon;
grant execute on function public.course_advance_parametros(uuid) to authenticated;
