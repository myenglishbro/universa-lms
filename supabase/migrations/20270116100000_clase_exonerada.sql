-- UNIVERSA · Clase cancelada y exonerada: el alumno no la recupera, no se paga al docente y el temario sigue con la siguiente clase.
-- Solo administración (cancelar_sesion ya lo exige). Repetible. Se aplica a mano (no hay `db push`).
--  * La clase queda cancelada (no se paga, no avanza el temario) y marcada exonerada: no deja recuperación pendiente.
--  * El total de clases del salón baja en 1: no figura como "sin programar" ni se completa sola con otra fecha.
--  * No cuenta en contra en los indicadores del coordinador ni en "canceladas sin recuperar".
--  * "Correct" la puede reactivar: devuelve la clase al total y quita la marca.

alter table public.salon_sesiones add column if not exists exonerada boolean not null default false;
alter table public.salon_sesiones drop constraint if exists salon_sesiones_exonerada_cancelada;
alter table public.salon_sesiones add constraint salon_sesiones_exonerada_cancelada check (not exonerada or estado = 'cancelada');

-- Una clase exonerada no admite recuperación.
create or replace function public.sesion_sin_recuperar_exonerada() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.recupera_a is not null and exists (select 1 from public.salon_sesiones s where s.id = new.recupera_a and s.exonerada) then
    raise exception 'Esta clase fue exonerada: no se repone';
  end if;
  return new;
end $$;
drop trigger if exists salon_sesiones_no_recuperar_exonerada on public.salon_sesiones;
create trigger salon_sesiones_no_recuperar_exonerada before insert or update of recupera_a on public.salon_sesiones
  for each row execute function public.sesion_sin_recuperar_exonerada();

-- Cancelar: la firma nueva reemplaza a la anterior (si no, la llamada por RPC quedaría ambigua).
drop function if exists public.cancelar_sesion(uuid, text, jsonb);
create function public.cancelar_sesion(p_sesion_id uuid, p_nota text default null, p_recuperacion jsonb default null, p_exonerar boolean default false)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_s record;
  v_fin_ant date;
  v_total integer;
begin
  perform public.cal_exigir_admin();
  select * into v_s from public.salon_sesiones where id = p_sesion_id;
  if not found then
    raise exception 'La sesión no existe';
  end if;
  perform 1 from public.salones where id = v_s.salon_id for update;
  select * into v_s from public.salon_sesiones where id = p_sesion_id;

  if v_s.estado <> 'programada' then
    raise exception 'Solo se puede cancelar una sesión programada';
  end if;

  if p_exonerar then
    if p_recuperacion is not null then raise exception 'Una clase exonerada no tiene recuperación'; end if;
    if nullif(btrim(p_nota), '') is null then raise exception 'Indica el motivo por el que se exonera la clase'; end if;
    if v_s.tipo = 'extra' then raise exception 'Una clase extra no se exonera: simplemente se elimina'; end if;
    select total_sesiones into v_total from public.salones where id = v_s.salon_id;
    if v_total is null or v_total <= 1 then raise exception 'No se puede exonerar: el salón no tiene más clases en su total'; end if;
  end if;

  select fecha_fin_estimada into v_fin_ant from public.salones where id = v_s.salon_id;

  update public.salon_sesiones
  set estado = 'cancelada', exonerada = p_exonerar,
      nota = coalesce(nullif(btrim(p_nota), ''), nota)
  where id = p_sesion_id;

  if p_exonerar then
    update public.salones set total_sesiones = total_sesiones - 1 where id = v_s.salon_id;
  end if;

  if p_recuperacion is not null then
    perform public.cal_crear_recuperacion(
      p_sesion_id,
      (p_recuperacion->>'fecha')::date,
      (p_recuperacion->>'hora_inicio')::time,
      (p_recuperacion->>'hora_fin')::time
    );
  end if;

  perform public.cal_actualizar_fin(v_s.salon_id);
  perform public.cal_validar_docente_salon(
    v_s.salon_id, v_fin_ant,
    (p_recuperacion->>'fecha')::date, (p_recuperacion->>'hora_inicio')::time, (p_recuperacion->>'hora_fin')::time);
end $$;
revoke execute on function public.cancelar_sesion(uuid, text, jsonb, boolean) from public, anon;
grant execute on function public.cancelar_sesion(uuid, text, jsonb, boolean) to authenticated;

-- Corrección: una exonerada reactivada devuelve su clase al total y pierde la marca.
-- Corrección EXPLÍCITA de una sesión realizada o cancelada (exige motivo). Es la única forma de cambiarlas.
create or replace function public.corregir_sesion(p_sesion_id uuid, p_nuevo_estado text, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_s record;
  v_total integer;
  v_real integer;
  v_prog integer;
begin
  perform public.cal_exigir_admin();
  if nullif(btrim(p_motivo), '') is null then
    raise exception 'Indica el motivo de la corrección';
  end if;
  if p_nuevo_estado not in ('programada', 'realizada', 'cancelada') then
    raise exception 'Estado no válido';
  end if;
  select * into v_s from public.salon_sesiones where id = p_sesion_id;
  if not found then
    raise exception 'La sesión no existe';
  end if;
  perform 1 from public.salones where id = v_s.salon_id for update;
  select * into v_s from public.salon_sesiones where id = p_sesion_id;

  if v_s.estado = 'programada' then
    raise exception 'La corrección aplica a sesiones realizadas o canceladas';
  end if;
  if p_nuevo_estado = v_s.estado then
    raise exception 'La sesión ya tiene ese estado';
  end if;
  if v_s.estado = 'cancelada' then
    if exists (select 1 from public.salon_sesiones r where r.recupera_a = p_sesion_id and r.estado <> 'cancelada') then
      raise exception 'Esta sesión cancelada ya tiene una recuperación activa; cancélala primero';
    end if;
    -- Reactivarla suma una sesión al conteo: solo si falta alguna por programar.
    select total_sesiones + case when v_s.exonerada then 1 else 0 end into v_total from public.salones where id = v_s.salon_id; -- una exonerada devuelve su clase al total
    select count(*) filter (where estado = 'realizada'), count(*) filter (where estado = 'programada')
      into v_real, v_prog from public.salon_sesiones where salon_id = v_s.salon_id;
    if v_total is null or v_total - v_real - v_prog <= 0 then
      raise exception 'El calendario ya tiene todas las sesiones necesarias; no se puede reactivar esta sesión';
    end if;
  end if;
  if p_nuevo_estado = 'realizada' and v_s.fecha > public.hoy_lima() then
    raise exception 'No se puede registrar como realizada una sesión futura';
  end if;

  update public.salon_sesiones
  set estado = p_nuevo_estado, exonerada = false,
      manual = true,
      nota = concat_ws(E'\n', nota,
        'Corrección (' || to_char(public.hoy_lima(), 'DD/MM/YYYY') || '): ' || v_s.estado || ' → ' || p_nuevo_estado
        || '. Motivo: ' || btrim(p_motivo))
  where id = p_sesion_id;
  if v_s.exonerada then
    update public.salones set total_sesiones = total_sesiones + 1 where id = v_s.salon_id;
  end if;
  perform public.cal_actualizar_fin(v_s.salon_id);
end $$;

-- Indicadores del coordinador y supervisión: las exoneradas no cuentan como canceladas sin recuperar.
create or replace function public.kpi_coordinador_mes(p_mes date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_ini date := date_trunc('month', p_mes)::date;
  v_fin date := (date_trunc('month', p_mes) + interval '1 month')::date; -- exclusivo
  v_hoy date := public.hoy_lima();
  v_real int; v_canc int; v_sin_cerrar int; v_vencidas int;
  v_canc_rec int; v_con_reemplazo int;
  v_marcas int; v_puntuales int;
  v_tk_crea int; v_tk_cerr int; v_tk_horas numeric; v_tk_con_limite int; v_tk_a_tiempo int; v_inc_cerr int; v_inc_horas numeric;
  v_tk_vencidos int; v_notas_pub int; v_notas_tarde int;
  v_enc int; v_enc_prom numeric; v_pres int;
  v_asis_tot int; v_asis_ok int;
  v_ev int; v_ev_comp int; v_gr_ok int; v_gr_tarde int; v_gr_falta int; v_sin_tema int; v_sin_asis int;
  v_doc_act int; v_doc_obs int; v_seg int; v_seg_ok int;
  v_hasta_ev date := least(v_fin - 1, v_hoy);
begin
  perform public.cal_exigir_admin();

  select count(*) filter (where estado = 'realizada'),
         count(*) filter (where estado = 'cancelada' and not exonerada),
         count(*) filter (where estado = 'programada' and fecha < v_hoy)
    into v_real, v_canc, v_sin_cerrar
    from public.salon_sesiones where fecha >= v_ini and fecha < v_fin and fecha <= v_hoy;

  select count(*) into v_canc_rec
    from public.salon_sesiones s
   where s.estado = 'cancelada' and not s.exonerada and s.fecha >= v_ini and s.fecha < v_fin and s.fecha <= v_hoy
     and exists (select 1 from public.salon_sesiones r where r.recupera_a = s.id and r.estado <> 'cancelada');

  -- Una cancelada que ya tiene su recuperación no resta: se cancela y se reprograma por la naturaleza del curso (arreglos, etc.).
  v_vencidas := v_real + (v_canc - v_canc_rec) + v_sin_cerrar;

  select count(*) into v_con_reemplazo
    from public.reemplazos r join public.salon_sesiones s on s.id = r.sesion_id
   where s.fecha >= v_ini and s.fecha < v_fin and s.fecha <= v_hoy;

  select count(*),
         count(*) filter (where (m.entrada at time zone 'America/Lima') <= (s.fecha + s.hora_inicio) + interval '5 minutes')
    into v_marcas, v_puntuales
    from public.docente_marcas m join public.salon_sesiones s on s.id = m.sesion_id
   where s.fecha >= v_ini and s.fecha < v_fin and s.estado = 'realizada';

  select count(*) filter (where (created_at at time zone 'America/Lima')::date >= v_ini and (created_at at time zone 'America/Lima')::date < v_fin),
         count(*) filter (where completado_at is not null and (completado_at at time zone 'America/Lima')::date >= v_ini and (completado_at at time zone 'America/Lima')::date < v_fin)
    into v_tk_crea, v_tk_cerr from public.tickets;
  select avg(extract(epoch from (completado_at - created_at)) / 3600),
         count(*) filter (where fecha_limite is not null),
         count(*) filter (where fecha_limite is not null and (completado_at at time zone 'America/Lima')::date <= fecha_limite),
         count(*) filter (where tipo = 'incidencia'),
         avg(extract(epoch from (completado_at - created_at)) / 3600) filter (where tipo = 'incidencia')
    into v_tk_horas, v_tk_con_limite, v_tk_a_tiempo, v_inc_cerr, v_inc_horas
    from public.tickets
   where completado_at is not null and (completado_at at time zone 'America/Lima')::date >= v_ini and (completado_at at time zone 'America/Lima')::date < v_fin;

  select count(*) into v_tk_vencidos from public.tickets where estado <> 'realizado' and not archivado and fecha_limite < v_hoy;

  select count(*) into v_notas_pub from public.eval_calificaciones
   where estado = 'publicada' and (publicada_at at time zone 'America/Lima')::date >= v_ini and (publicada_at at time zone 'America/Lima')::date < v_fin;
  select count(*) into v_notas_tarde from public.eval_calificaciones
   where estado = 'borrador' and (updated_at at time zone 'America/Lima')::date < v_hoy - 7 and puntaje is not null;

  select count(*), avg(e.general) into v_enc, v_enc_prom
    from public.clase_encuestas e join public.salon_sesiones s on s.id = e.sesion_id
   where s.fecha >= v_ini and s.fecha < v_fin;
  select count(*) into v_pres from public.asistencias a join public.salon_sesiones s on s.id = a.sesion_id
   where s.fecha >= v_ini and s.fecha < v_fin and a.estado in ('presente', 'tardanza');

  select count(*), count(*) filter (where a.estado in ('presente', 'tardanza', 'justificado')) into v_asis_tot, v_asis_ok
    from public.asistencias a join public.salon_sesiones s on s.id = a.sesion_id
   where s.fecha >= v_ini and s.fecha < v_fin;

  -- Evidencia de las clases dictadas cuyo plazo de grabación (24 h) ya venció
  select count(*) filter (where grabacion <> 'en_plazo'),
         count(*) filter (where grabacion <> 'en_plazo' and asistencia and tema and grabacion = 'ok'),
         count(*) filter (where grabacion = 'ok'), count(*) filter (where grabacion = 'tarde'), count(*) filter (where grabacion = 'falta'),
         count(*) filter (where not tema), count(*) filter (where not asistencia)
    into v_ev, v_ev_comp, v_gr_ok, v_gr_tarde, v_gr_falta, v_sin_tema, v_sin_asis
    from public.sup_clases(v_ini, v_hasta_ev);

  -- Supervisión docente: docentes con clases en el mes y cuántos fueron observados; acuerdos con seguimiento vencido y cerrado
  select count(distinct docente_id) into v_doc_act from public.sup_clases(v_ini, v_hasta_ev) where docente_id is not null;
  select count(distinct o.docente_id) into v_doc_obs
    from public.clase_observaciones o
   where o.fecha >= v_ini and o.fecha < v_fin
     and o.docente_id in (select docente_id from public.sup_clases(v_ini, v_hasta_ev) where docente_id is not null);
  select count(*), count(*) filter (where seguimiento_hecho_at is not null) into v_seg, v_seg_ok
    from public.clase_observaciones where seguimiento_fecha >= v_ini and seguimiento_fecha < v_fin and seguimiento_fecha <= v_hoy;

  return jsonb_build_object(
    'mes', v_ini,
    'clases', jsonb_build_object('vencidas', v_vencidas, 'realizadas', v_real, 'canceladas', v_canc, 'canceladas_recuperadas', v_canc_rec, 'sin_cerrar', v_sin_cerrar,
                                 'cumplimiento', case when v_vencidas > 0 then round(v_real::numeric / v_vencidas * 100, 1) end),
    'recuperacion', jsonb_build_object('canceladas', v_canc, 'recuperadas', v_canc_rec,
                                       'porcentaje', case when v_canc > 0 then round(v_canc_rec::numeric / v_canc * 100, 1) end),
    'reemplazos', jsonb_build_object('clases', v_con_reemplazo,
                                     'porcentaje', case when v_vencidas > 0 then round(v_con_reemplazo::numeric / v_vencidas * 100, 1) end),
    'marcas', jsonb_build_object('realizadas', v_real, 'con_marca', v_marcas, 'puntuales', v_puntuales,
                                 'cobertura', case when v_real > 0 then round(v_marcas::numeric / v_real * 100, 1) end,
                                 'puntualidad', case when v_marcas > 0 then round(v_puntuales::numeric / v_marcas * 100, 1) end),
    'tickets', jsonb_build_object('creados', v_tk_crea, 'cerrados', v_tk_cerr, 'horas_resolucion', round(v_tk_horas, 1),
                                  'con_limite', v_tk_con_limite, 'a_tiempo', v_tk_a_tiempo,
                                  'porcentaje_a_tiempo', case when v_tk_con_limite > 0 then round(v_tk_a_tiempo::numeric / v_tk_con_limite * 100, 1) end,
                                  'abiertos_vencidos_hoy', v_tk_vencidos, 'incidencias_cerradas', v_inc_cerr, 'horas_incidencia', round(v_inc_horas, 1)),
    'notas', jsonb_build_object('publicadas', v_notas_pub, 'borradores_antiguos_hoy', v_notas_tarde),
    'encuestas', jsonb_build_object('respuestas', v_enc, 'promedio', round(v_enc_prom, 2), 'asistentes', v_pres,
                                    'tasa_respuesta', case when v_pres > 0 then round(v_enc::numeric / v_pres * 100, 1) end),
    'asistencia', jsonb_build_object('registros', v_asis_tot, 'porcentaje', case when v_asis_tot > 0 then round(v_asis_ok::numeric / v_asis_tot * 100, 1) end),
    'evidencia', jsonb_build_object('clases', v_ev, 'completas', v_ev_comp, 'grab_a_tiempo', v_gr_ok, 'grab_tarde', v_gr_tarde, 'grab_faltan', v_gr_falta,
                                    'sin_tema', v_sin_tema, 'sin_asistencia', v_sin_asis,
                                    'porcentaje_completas', case when v_ev > 0 then round(v_ev_comp::numeric / v_ev * 100, 1) end,
                                    'porcentaje_grabacion', case when v_ev > 0 then round(v_gr_ok::numeric / v_ev * 100, 1) end),
    'supervision', jsonb_build_object('docentes_activos', v_doc_act, 'observados', v_doc_obs,
                                      'porcentaje_observados', case when v_doc_act > 0 then round(v_doc_obs::numeric / v_doc_act * 100, 1) end,
                                      'seguimientos', v_seg, 'cerrados', v_seg_ok,
                                      'porcentaje_seguimiento', case when v_seg > 0 then round(v_seg_ok::numeric / v_seg * 100, 1) end)
  );
end $$;

create or replace function public.admin_supervision_clases(p_desde date default null, p_hasta date default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_hasta date := least(coalesce(p_hasta, public.hoy_lima()), public.hoy_lima()); v_desde date; v_mes date := date_trunc('month', public.hoy_lima())::date;
begin
  perform public.cal_exigir_admin();
  v_desde := coalesce(p_desde, v_hasta - 29);
  return jsonb_build_object(
    'desde', v_desde, 'hasta', v_hasta,
    'clases', coalesce((
      select jsonb_agg(jsonb_build_object('sesion_id', c.sesion_id, 'fecha', c.fecha, 'hora', c.hora_inicio, 'salon_id', c.salon_id, 'salon', c.salon,
               'docente_id', c.docente_id, 'docente', c.docente, 'asistencia', c.asistencia, 'tema', c.tema, 'grabacion', c.grabacion, 'horas_subida', c.horas_subida)
               order by c.fecha desc, c.hora_inicio desc)
        from (select * from public.sup_clases(v_desde, v_hasta) where activo
                 and not (asistencia and tema and grabacion in ('ok', 'en_plazo')) order by fecha desc, hora_inicio desc limit 400) c), '[]'::jsonb),
    'docentes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'docente_id', x.docente_id, 'docente', x.docente, 'clases', x.clases, 'completas', x.completas,
               'grab_evaluables', x.grab_eval, 'grab_a_tiempo', x.grab_ok, 'grab_faltan', x.grab_falta, 'sin_tema', x.sin_tema, 'sin_asistencia', x.sin_asistencia,
               'observado_mes', exists (select 1 from public.clase_observaciones o where o.docente_id = x.docente_id and o.fecha >= v_mes),
               'ultima_observacion', (select max(o.fecha) from public.clase_observaciones o where o.docente_id = x.docente_id))
             order by x.docente)
        from (select docente_id, docente, count(*) as clases,
                     count(*) filter (where grabacion <> 'en_plazo' and asistencia and tema and grabacion = 'ok') as completas,
                     count(*) filter (where grabacion <> 'en_plazo') as grab_eval,
                     count(*) filter (where grabacion = 'ok') as grab_ok,
                     count(*) filter (where grabacion = 'falta') as grab_falta,
                     count(*) filter (where not tema) as sin_tema,
                     count(*) filter (where not asistencia) as sin_asistencia
                from public.sup_clases(v_desde, v_hasta) where activo and docente_id is not null group by docente_id, docente) x), '[]'::jsonb),
    'salones', coalesce((
      select jsonb_agg(jsonb_build_object(
               'salon_id', z.id, 'salon', z.nombre, 'docente', d.nombre, 'realizadas', p.realizadas, 'total', p.total_sesiones, 'programadas', p.programadas,
               'por_registrar', p.por_registrar, 'sin_programar', p.sin_programar,
               'canceladas_sin_recuperar', (select count(*) from public.salon_sesiones s where s.salon_id = z.id and s.estado = 'cancelada' and not s.exonerada and s.fecha <= public.hoy_lima()
                                              and not exists (select 1 from public.salon_sesiones r where r.recupera_a = s.id and r.estado <> 'cancelada')),
               'materiales', (select count(*) from public.curso_lecciones l where l.salon_id = z.id and l.tipo <> 'grabacion' and not l.oculta
                                 and (l.created_at at time zone 'America/Lima')::date >= v_desde and (l.created_at at time zone 'America/Lima')::date <= v_hasta))
             order by z.nombre)
        from public.salones z
        join public.salon_progreso p on p.salon_id = z.id
        left join public.docentes d on d.id = z.docente_id
       where z.archivado_at is null and z.estado = 'en_curso'), '[]'::jsonb));
end $$;
