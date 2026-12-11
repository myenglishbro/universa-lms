-- Supervisión de clases del coordinador académico (solo administración, repetible; se aplica a mano en el SQL Editor).
--  * Evidencia de cada clase dictada: asistencia registrada, tema anotado y grabación subida dentro de 24 horas de terminada la clase.
--  * Registro de observaciones de clases (en vivo o desde la grabación) con rúbrica, acuerdos y fecha de seguimiento.
--  * Muestra aleatoria de grabaciones para revisar.
--  * Indicadores nuevos en el tablero del coordinador (evidencia, docentes observados, seguimientos cerrados).
-- Va después de 20270108100000_kpi_coordinador.sql. No modifica tablas existentes.

-- ============================================================
-- 1. Evidencia de cada clase dictada (uso interno)
--    docente de la clase = quien marcó entrada; si no, el suplente; si no, el docente al que se le paga esa clase; si no, el del salón
--    (el mismo orden que usa el pago de docentes).
-- ============================================================
create or replace function public.sup_clases(p_desde date, p_hasta date) returns table (
  sesion_id uuid, fecha date, hora_inicio time, salon_id uuid, salon text, activo boolean, docente_id uuid, docente text,
  asistencia boolean, tema boolean, grabacion text, horas_subida numeric)
language sql stable security definer set search_path = '' as $$
  select s.id, s.fecha, s.hora_inicio, z.id, z.nombre, (z.archivado_at is null), d.id, d.nombre,
         exists (select 1 from public.asistencias a where a.sesion_id = s.id),
         exists (select 1 from public.clase_registros c where c.sesion_id = s.id and btrim(coalesce(c.tema, '')) <> ''),
         case when g.subida is not null and g.subida <= f.limite then 'ok'
              when g.subida is not null then 'tarde'
              when now() > f.limite then 'falta'
              else 'en_plazo' end,
         case when g.subida is not null then round((extract(epoch from (g.subida - e.fin)) / 3600)::numeric, 1) end
    from public.salon_sesiones s
    join public.salones z on z.id = s.salon_id
    left join public.docente_marcas m on m.sesion_id = s.id
    left join public.reemplazos r on r.sesion_id = s.id
    left join public.docentes d on d.id = coalesce(m.docente_id, r.docente_id, s.docente_pago_id, z.docente_id)
    cross join lateral (select (s.fecha + s.hora_fin) at time zone 'America/Lima' as fin) e
    cross join lateral (select e.fin + interval '24 hours' as limite) f
    left join lateral (select min(l.created_at) as subida from public.curso_lecciones l where l.sesion_id = s.id and l.tipo = 'grabacion') g on true
   where s.estado = 'realizada' and s.fecha >= p_desde and s.fecha <= p_hasta
$$;

-- ============================================================
-- 2. Observaciones de clases
-- ============================================================
create table if not exists public.clase_observaciones (
  id uuid primary key default gen_random_uuid(),
  docente_id uuid not null references public.docentes(id) on delete cascade,
  salon_id uuid references public.salones(id) on delete set null,
  sesion_id uuid references public.salon_sesiones(id) on delete set null,
  fecha date not null,
  modalidad text not null check (modalidad in ('en_vivo', 'grabacion')),
  criterios jsonb not null check (jsonb_typeof(criterios) = 'object'), -- { criterio: 1..4 }
  puntaje numeric(5,2) not null check (puntaje >= 0 and puntaje <= 100),
  fortalezas text check (length(fortalezas) <= 2000),
  mejoras text check (length(mejoras) <= 2000),
  acuerdos text check (length(acuerdos) <= 2000),
  seguimiento_fecha date,
  seguimiento_hecho_at timestamptz,
  observador uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists clase_observaciones_docente_idx on public.clase_observaciones (docente_id, fecha desc);
create index if not exists clase_observaciones_fecha_idx on public.clase_observaciones (fecha);
alter table public.clase_observaciones enable row level security;
drop policy if exists "admin consulta" on public.clase_observaciones;
create policy "admin consulta" on public.clase_observaciones for select to authenticated using ((select public.es_admin()));

-- Guardar una observación. Criterios fijos (nivel 1 a 4); el puntaje 0–100 se calcula aquí: nivel 1 = 0, nivel 4 = 100.
create or replace function public.admin_guardar_observacion(p_datos jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_ids text[] := array['planificacion', 'metodologia', 'ingles', 'participacion', 'tiempo', 'recursos', 'profesionalismo'];
  v_crit jsonb := coalesce(p_datos->'criterios', '{}'::jsonb); v_k text; v_n numeric; v_suma numeric := 0; v_cant integer := 0;
  v_doc uuid := nullif(p_datos->>'docente_id', '')::uuid; v_mod text := p_datos->>'modalidad'; v_fecha date := nullif(p_datos->>'fecha', '')::date;
  v_seg date := nullif(p_datos->>'seguimiento_fecha', '')::date; v_id uuid;
begin
  perform public.cal_exigir_admin();
  if v_doc is null or not exists (select 1 from public.docentes where id = v_doc) then raise exception 'Elige el docente observado'; end if;
  if v_mod not in ('en_vivo', 'grabacion') then raise exception 'Indica si la observación fue en vivo o desde la grabación'; end if;
  if v_fecha is null or v_fecha > public.hoy_lima() then raise exception 'La fecha de la observación no puede ser futura'; end if;
  if v_seg is not null and v_seg < v_fecha then raise exception 'El seguimiento no puede ser anterior a la observación'; end if;
  for v_k in select jsonb_object_keys(v_crit) loop
    if not (v_k = any (v_ids)) then raise exception 'Criterio desconocido: %', v_k; end if;
    v_n := (v_crit->>v_k)::numeric;
    if v_n is null or v_n not in (1, 2, 3, 4) then raise exception 'Cada criterio se califica de 1 a 4'; end if;
    v_suma := v_suma + v_n; v_cant := v_cant + 1;
  end loop;
  if v_cant < 5 then raise exception 'Califica al menos 5 de los 7 criterios'; end if;
  insert into public.clase_observaciones (docente_id, salon_id, sesion_id, fecha, modalidad, criterios, puntaje, fortalezas, mejoras, acuerdos, seguimiento_fecha, observador)
  values (v_doc, nullif(p_datos->>'salon_id', '')::uuid, nullif(p_datos->>'sesion_id', '')::uuid, v_fecha, v_mod, v_crit,
          round(((v_suma / v_cant - 1) / 3 * 100)::numeric, 2),
          nullif(btrim(coalesce(p_datos->>'fortalezas', '')), ''), nullif(btrim(coalesce(p_datos->>'mejoras', '')), ''), nullif(btrim(coalesce(p_datos->>'acuerdos', '')), ''),
          v_seg, (select auth.uid()))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.admin_cerrar_seguimiento(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.cal_exigir_admin();
  update public.clase_observaciones set seguimiento_hecho_at = coalesce(seguimiento_hecho_at, now()) where id = p_id and seguimiento_fecha is not null;
  if not found then raise exception 'La observación no existe o no tiene seguimiento'; end if;
end $$;

create or replace function public.admin_observaciones(p_docente uuid default null, p_limite integer default 100) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.cal_exigir_admin();
  return coalesce((
    select jsonb_agg(to_jsonb(q) order by q.fecha desc, q.created_at desc)
      from (select o.id, o.docente_id, d.nombre as docente, o.salon_id, z.nombre as salon, o.fecha, o.modalidad, o.criterios, o.puntaje,
                   o.fortalezas, o.mejoras, o.acuerdos, o.seguimiento_fecha, o.seguimiento_hecho_at, o.created_at
              from public.clase_observaciones o
              join public.docentes d on d.id = o.docente_id
              left join public.salones z on z.id = o.salon_id
             where p_docente is null or o.docente_id = p_docente
             order by o.fecha desc, o.created_at desc
             limit least(greatest(coalesce(p_limite, 100), 1), 500)) q), '[]'::jsonb);
end $$;

-- ============================================================
-- 3. Pantalla de supervisión: clases con su evidencia, resumen por docente y por salón
-- ============================================================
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
               'canceladas_sin_recuperar', (select count(*) from public.salon_sesiones s where s.salon_id = z.id and s.estado = 'cancelada' and s.fecha <= public.hoy_lima()
                                              and not exists (select 1 from public.salon_sesiones r where r.recupera_a = s.id and r.estado <> 'cancelada')),
               'materiales', (select count(*) from public.curso_lecciones l where l.salon_id = z.id and l.tipo <> 'grabacion' and not l.oculta
                                 and (l.created_at at time zone 'America/Lima')::date >= v_desde and (l.created_at at time zone 'America/Lima')::date <= v_hasta))
             order by z.nombre)
        from public.salones z
        join public.salon_progreso p on p.salon_id = z.id
        left join public.docentes d on d.id = z.docente_id
       where z.archivado_at is null and z.estado = 'en_curso'), '[]'::jsonb));
end $$;

-- Muestra aleatoria de clases grabadas para revisar (p_por_docente por docente) en el rango dado.
create or replace function public.admin_muestra_grabaciones(p_desde date, p_hasta date, p_por_docente integer default 2) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.cal_exigir_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object('docente_id', m.docente_id, 'docente', m.docente, 'sesion_id', m.sesion_id, 'fecha', m.fecha, 'salon', m.salon, 'titulo', m.titulo, 'url', m.url)
                     order by m.docente, m.fecha)
      from (select c.docente_id, c.docente, c.sesion_id, c.fecha, c.salon, l.titulo, l.url,
                   row_number() over (partition by c.docente_id order by random()) as n
              from public.sup_clases(coalesce(p_desde, public.hoy_lima() - 29), least(coalesce(p_hasta, public.hoy_lima()), public.hoy_lima())) c
              join lateral (select l2.titulo, l2.url from public.curso_lecciones l2 where l2.sesion_id = c.sesion_id and l2.tipo = 'grabacion' and not l2.oculta order by l2.created_at limit 1) l on true
             where c.docente_id is not null and c.activo) m
     where m.n <= least(greatest(coalesce(p_por_docente, 2), 1), 10)), '[]'::jsonb);
end $$;

-- ============================================================
-- 4. Indicadores nuevos en el tablero del coordinador
-- ============================================================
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
         count(*) filter (where estado = 'cancelada'),
         count(*) filter (where estado = 'programada' and fecha < v_hoy)
    into v_real, v_canc, v_sin_cerrar
    from public.salon_sesiones where fecha >= v_ini and fecha < v_fin and fecha <= v_hoy;

  select count(*) into v_canc_rec
    from public.salon_sesiones s
   where s.estado = 'cancelada' and s.fecha >= v_ini and s.fecha < v_fin and s.fecha <= v_hoy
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

-- ============================================================
-- 5. Permisos: las funciones internas no se exponen; las de administración, solo a usuarios autenticados.
-- ============================================================
revoke execute on function public.sup_clases(date, date), public.kpi_coordinador_mes(date) from public, anon, authenticated;
revoke execute on function public.admin_guardar_observacion(jsonb), public.admin_cerrar_seguimiento(uuid), public.admin_observaciones(uuid, integer),
  public.admin_supervision_clases(date, date), public.admin_muestra_grabaciones(date, date, integer) from public, anon, authenticated;
grant execute on function public.admin_guardar_observacion(jsonb), public.admin_cerrar_seguimiento(uuid), public.admin_observaciones(uuid, integer),
  public.admin_supervision_clases(date, date), public.admin_muestra_grabaciones(date, date, integer) to authenticated;
