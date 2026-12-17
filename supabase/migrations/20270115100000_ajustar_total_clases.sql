-- UNIVERSA · Alinear el calendario del salón con el temario (más o menos clases). Repetible.
-- Solo agrega fechas al final o quita las últimas programadas: no recalcula ni toca lo dictado, lo extra ni lo fijado a mano.
-- Con p_aplicar = false hace lo mismo y lo deshace: sirve para mostrar el resultado antes de confirmar.
create or replace function public.ajustar_total_clases(p_salon uuid, p_total integer, p_aplicar boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_s public.salones;
  v_actual integer;
  v_nuevo integer;
  v_fin date;
  v_quitadas integer;
  v_choques text;
begin
  perform public.cal_exigir_admin();
  select * into v_s from public.salones where id = p_salon for update;
  if not found then raise exception 'El salón no existe'; end if;
  if coalesce(p_total, 0) not between 1 and 400 then raise exception 'La cantidad de clases no es válida'; end if;

  select count(*) into v_actual from public.salon_sesiones where salon_id = p_salon and tipo <> 'extra' and estado <> 'cancelada';
  -- Los salones de paquete no se tocan: sus clases consumen horas compradas por el alumno.
  if exists (select 1 from public.paquetes_horas where salon_id = p_salon and not anulado) then
    return jsonb_build_object('paquete', true, 'actual', v_actual, 'nuevo', v_actual);
  end if;
  if v_s.estado = 'finalizado' then raise exception 'El salón ya finalizó'; end if;
  v_nuevo := v_actual;
  v_fin := v_s.fecha_fin_estimada;

  if v_actual > 0 and p_total <> v_actual then
    begin
      update public.salones set total_sesiones = p_total where id = p_salon;
      if p_total > v_actual then
        perform public.cal_completar(p_salon);
      else
        delete from public.salon_sesiones where id in (
          select s.id from public.salon_sesiones s
           where s.salon_id = p_salon and s.estado = 'programada' and s.tipo = 'regular' and s.manual = false and s.fecha >= public.hoy_lima()
             and not exists (select 1 from public.clase_registros r where r.sesion_id = s.id)
           order by s.fecha desc, s.hora_inicio desc
           limit v_actual - p_total);
        get diagnostics v_quitadas = row_count;
        if v_quitadas < v_actual - p_total then
          raise exception 'Solo se pueden quitar % clases futuras: las demás ya se dictaron o se fijaron a mano', v_quitadas;
        end if;
        perform public.cal_actualizar_fin(p_salon);
      end if;

      select count(*) into v_nuevo from public.salon_sesiones where salon_id = p_salon and tipo <> 'extra' and estado <> 'cancelada';
      select fecha_fin_estimada into v_fin from public.salones where id = p_salon;
      if v_nuevo <> p_total then raise exception 'No se pudo completar el calendario: revisa el horario del salón'; end if;

      if v_s.docente_id is not null and p_total > v_actual then
        select string_agg(c.titulo, ', ') into v_choques
          from public.choques_horario_salon(
                 (select coalesce(jsonb_agg(jsonb_build_object('dia', h.dia, 'hora_inicio', h.hora_inicio, 'hora_fin', h.hora_fin)), '[]'::jsonb)
                    from public.salon_horarios h where h.salon_id = p_salon),
                 greatest(public.hoy_lima(), coalesce(v_s.fecha_fin_estimada + 1, v_s.fecha_inicio)), v_fin, v_s.docente_id, p_salon) c; -- solo las fechas nuevas
        if v_choques is not null then raise exception 'Las fechas nuevas chocan con otro horario del docente: %', v_choques; end if;
      end if;

      if not p_aplicar then raise exception using errcode = 'UN001'; end if;
    exception when sqlstate 'UN001' then null; -- simulación: se deshacen los cambios, las variables conservan el resultado
    end;
  elsif v_actual = 0 and p_aplicar then
    update public.salones set total_sesiones = p_total where id = p_salon;
  end if;

  return jsonb_build_object('paquete', false, 'actual', v_actual, 'nuevo', v_nuevo, 'fin_actual', v_s.fecha_fin_estimada, 'fin_nuevo', v_fin);
end $$;
revoke all on function public.ajustar_total_clases(uuid, integer, boolean) from public, anon;
grant execute on function public.ajustar_total_clases(uuid, integer, boolean) to authenticated;
