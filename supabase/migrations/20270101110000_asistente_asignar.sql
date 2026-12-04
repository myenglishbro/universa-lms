-- UNIVERSA · Asistente para asignar ejercicios: formative_opciones() añade el nivel del salón y, por módulo, su ciclo, su orden y si es
-- el módulo que se está dictando hoy. Con eso la pantalla filtra el banco sola. Lo demás queda igual.
--
-- Repetible (idempotente). Aplicar con `supabase db query --remote --yes --file` (nunca db push). Requiere 20261129100000.

create or replace function public.formative_opciones(p_salon uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_sesion integer;
begin
  if not public.puede_gestionar_curso(p_salon) then raise exception 'No tienes acceso a este salón' using errcode = '42501'; end if;
  -- Número de la clase que toca hoy (las no canceladas hasta hoy).
  select count(*) into v_sesion from public.salon_sesiones s where s.salon_id = p_salon and s.estado <> 'cancelada' and s.fecha <= public.hoy_lima();
  return jsonb_build_object(
    'nivel_orden', (select n.orden from public.salones s join public.niveles n on n.id = s.nivel_id where s.id = p_salon),
    'destinos', coalesce((
      select jsonb_agg(jsonb_build_object('evaluacion_id', e.id, 'modulo_id', m.id, 'modulo', m.nombre, 'unidades', to_jsonb(e.unidades), 'max', 5,
               'ciclo', m.ciclo, 'orden', m.orden, 'actual', coalesce(greatest(v_sesion, 1) between m.sesion_desde and m.sesion_hasta, false)) order by m.orden, m.nombre)
        from public.eval_evaluaciones e join public.eval_modulos m on m.id = e.modulo_id join public.eval_componentes c on c.id = e.componente_id
       where m.salon_id = p_salon and c.tipo = 'formative'), '[]'::jsonb),
    'anteriores', '[]'::jsonb,
    'rubricas', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'nombre', r.nombre, 'tipo', r.tipo, 'por_defecto', lower(btrim(r.nombre)) = r.tipo) order by r.tipo, r.nombre)
        from public.eval_rubricas r
       where r.activa and r.tipo in ('writing', 'speaking') and exists (select 1 from public.eval_rubrica_criterios c where c.rubrica_id = r.id)), '[]'::jsonb));
end $$;
