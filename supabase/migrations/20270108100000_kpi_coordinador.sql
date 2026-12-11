-- Tablero del coordinador académico: indicadores mensuales del área, solo agregados (sin nombres de estudiantes ni de docentes).
-- Solo lectura y solo administración. Repetible. Se aplica a mano en el SQL Editor (no hay `db push`).
-- Cada indicador sale de datos que la plataforma ya guarda con fecha, así que se puede calcular también hacia atrás (línea base).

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
begin
  perform public.cal_exigir_admin();

  -- Clases del mes (solo las que ya les tocaba: fecha hasta hoy)
  select count(*) filter (where estado = 'realizada'),
         count(*) filter (where estado = 'cancelada'),
         count(*) filter (where estado = 'programada' and fecha < v_hoy)
    into v_real, v_canc, v_sin_cerrar
    from public.salon_sesiones where fecha >= v_ini and fecha < v_fin and fecha <= v_hoy;

  -- Clases canceladas que ya tienen una clase de recuperación (no cancelada)
  select count(*) into v_canc_rec
    from public.salon_sesiones s
   where s.estado = 'cancelada' and s.fecha >= v_ini and s.fecha < v_fin and s.fecha <= v_hoy
     and exists (select 1 from public.salon_sesiones r where r.recupera_a = s.id and r.estado <> 'cancelada');

  -- Una cancelada que ya tiene su recuperación no resta: se cancela y se reprograma por la naturaleza del curso (arreglos, etc.).
  -- Cuenta en contra solo la cancelada que sigue sin recuperar; la recuperación, al dictarse, suma como cualquier otra clase.
  v_vencidas := v_real + (v_canc - v_canc_rec) + v_sin_cerrar;

  -- Clases del mes dictadas por un docente suplente
  select count(*) into v_con_reemplazo
    from public.reemplazos r join public.salon_sesiones s on s.id = r.sesion_id
   where s.fecha >= v_ini and s.fecha < v_fin and s.fecha <= v_hoy;

  -- Marca de entrada del docente: cuántas clases realizadas tienen marca y cuántas fueron puntuales (hasta 5 min tarde)
  select count(*),
         count(*) filter (where (m.entrada at time zone 'America/Lima') <= (s.fecha + s.hora_inicio) + interval '5 minutes')
    into v_marcas, v_puntuales
    from public.docente_marcas m join public.salon_sesiones s on s.id = m.sesion_id
   where s.fecha >= v_ini and s.fecha < v_fin and s.estado = 'realizada';

  -- Task Board (todo el equipo): creados, cerrados, tiempo de resolución y cumplimiento de fecha límite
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

  -- Tareas abiertas que ya pasaron su fecha límite (foto de hoy: no se puede reconstruir hacia atrás)
  select count(*) into v_tk_vencidos from public.tickets where estado <> 'realizado' and not archivado and fecha_limite < v_hoy;

  -- Notas publicadas en el mes
  select count(*) into v_notas_pub from public.eval_calificaciones
   where estado = 'publicada' and (publicada_at at time zone 'America/Lima')::date >= v_ini and (publicada_at at time zone 'America/Lima')::date < v_fin;
  select count(*) into v_notas_tarde from public.eval_calificaciones
   where estado = 'borrador' and (updated_at at time zone 'America/Lima')::date < v_hoy - 7 and puntaje is not null;

  -- Encuesta de clase: promedio general y tasa de respuesta (respuestas ÷ estudiantes que asistieron a esas clases)
  select count(*), avg(e.general) into v_enc, v_enc_prom
    from public.clase_encuestas e join public.salon_sesiones s on s.id = e.sesion_id
   where s.fecha >= v_ini and s.fecha < v_fin;
  select count(*) into v_pres from public.asistencias a join public.salon_sesiones s on s.id = a.sesion_id
   where s.fecha >= v_ini and s.fecha < v_fin and a.estado in ('presente', 'tardanza');

  -- Asistencia de estudiantes (contexto del área, no depende solo del coordinador)
  select count(*), count(*) filter (where a.estado in ('presente', 'tardanza', 'justificado')) into v_asis_tot, v_asis_ok
    from public.asistencias a join public.salon_sesiones s on s.id = a.sesion_id
   where s.fecha >= v_ini and s.fecha < v_fin;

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
    'asistencia', jsonb_build_object('registros', v_asis_tot, 'porcentaje', case when v_asis_tot > 0 then round(v_asis_ok::numeric / v_asis_tot * 100, 1) end)
  );
end $$;

-- Últimos p_meses meses (el más antiguo primero), terminando en el mes de p_hasta: sirve para la línea base y la tendencia.
create or replace function public.admin_kpi_coordinador(p_hasta date default null, p_meses integer default 6) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_fin date := date_trunc('month', coalesce(p_hasta, public.hoy_lima()))::date; v_n integer := least(greatest(coalesce(p_meses, 6), 1), 24); v_out jsonb := '[]'::jsonb; i integer;
begin
  perform public.cal_exigir_admin();
  for i in reverse (v_n - 1)..0 loop
    v_out := v_out || jsonb_build_array(public.kpi_coordinador_mes((v_fin - make_interval(months => i))::date));
  end loop;
  return v_out;
end $$;

revoke execute on function public.kpi_coordinador_mes(date), public.admin_kpi_coordinador(date, integer) from public, anon, authenticated;
grant execute on function public.admin_kpi_coordinador(date, integer) to authenticated;
