-- UNIVERSA · Bonificaciones y descuentos docentes (gestión y simulación, solo administración).
--
--  * El pago base sale de horas_resumen(); aquí se guarda solo lo que administración corrige (apb_lineas), las incidencias y las
--    liquidaciones guardadas (foto completa del cálculo: conserva sus valores aunque luego cambien tarifas o reglas).
--  * Periodo = el mismo del pago: del 28 al 27.
--  * Solo las incidencias «aprobada» cuentan. La evidencia es opcional.
--  * Con la liquidación guardada, las incidencias y líneas de ese docente y periodo quedan bloqueadas hasta reabrirla.
--  * Los cálculos están en src/lib/bonificaciones.js.
--
-- Repetible (idempotente). Aplicar con `supabase db query --remote --yes --file` (nunca db push).

create table if not exists public.apb_config (
  id boolean primary key default true check (id),
  pct_max numeric(5, 2) not null check (pct_max >= 0 and pct_max <= 100),
  tramos jsonb not null,  -- [{desde, pct, medida}] con pct expresado para un máximo igual al del primer tramo
  plazos jsonb not null   -- [{nombre, plazo}]
);
insert into public.apb_config (pct_max, tramos, plazos) values (10,
  '[{"desde":0,"pct":10,"medida":"Regular follow-up"},{"desde":3,"pct":8,"medida":"Preventive warning"},{"desde":6,"pct":6,"medida":"Meeting with coordination"},{"desde":10,"pct":4,"medida":"Teaching improvement plan"},{"desde":15,"pct":2,"medida":"Review with HR"},{"desde":20,"pct":0,"medida":"Full performance review"}]',
  '[{"nombre":"Record attendance","plazo":"2 hours after class"},{"nombre":"Upload the recording","plazo":"24 hours"},{"nombre":"Update course progress","plazo":"24 hours"},{"nombre":"Share materials","plazo":"24 hours"},{"nombre":"Grade activities","plazo":"72 hours"},{"nombre":"Record final grades","plazo":"48 hours after closing"},{"nombre":"Report students at risk","plazo":"24 hours"},{"nombre":"Answer academic messages","plazo":"24 business hours"},{"nombre":"Update availability","plazo":"Weekly"}]'
) on conflict (id) do nothing;

create table if not exists public.apb_tipos (
  id text primary key,
  nombre text not null,
  categoria text not null check (categoria in ('tardanza', 'inasistencia', 'administrativa')),
  puntos integer not null check (puntos between 0 and 100),
  pct numeric(6, 2) not null check (pct >= 0 and pct <= 1000), -- % del valor de una hora
  orden smallint not null default 0
);
insert into public.apb_tipos (id, nombre, categoria, puntos, pct, orden) values
  ('tarde_1_3', 'Recurring lateness, 1–3 min', 'tardanza', 1, 5, 1),
  ('tarde_4_5', 'Lateness, 4–5 min', 'tardanza', 1, 10, 2),
  ('tarde_6_10', 'Lateness, 6–10 min', 'tardanza', 2, 15, 3),
  ('tarde_11_15', 'Lateness, 11–15 min', 'tardanza', 3, 25, 4),
  ('tarde_mas_15', 'Lateness over 15 min', 'tardanza', 4, 50, 5),
  ('sin_asistencia', 'Attendance not recorded', 'administrativa', 1, 10, 6),
  ('sin_grabacion', 'Recording not uploaded', 'administrativa', 1, 10, 7),
  ('sin_avance', 'Course progress not updated', 'administrativa', 1, 10, 8),
  ('sin_materiales', 'Required materials not shared', 'administrativa', 1, 10, 9),
  ('sin_disponibilidad', 'Availability not updated', 'administrativa', 1, 10, 10),
  ('sin_respuesta', 'Academic messages not answered', 'administrativa', 1, 10, 11),
  ('sin_riesgo', 'Students at risk not reported', 'administrativa', 2, 25, 12),
  ('notas_tarde', 'Grades not delivered on time', 'administrativa', 2, 25, 13),
  ('sin_feedback', 'Feedback not delivered', 'administrativa', 2, 25, 14),
  ('fin_anticipado', 'Class ended early', 'administrativa', 2, 25, 15),
  ('notas_incorrectas', 'Incorrect grades due to negligence', 'administrativa', 3, 50, 16),
  ('sin_evaluacion', 'Assessment system not applied', 'administrativa', 3, 50, 17),
  ('cancela_12_24', 'Unjustified cancellation, 12–24 h notice', 'administrativa', 2, 25, 18),
  ('cancela_2_12', 'Unjustified cancellation, 2–12 h notice', 'administrativa', 4, 50, 19),
  ('cancela_menos_2', 'Unjustified cancellation, under 2 h notice', 'administrativa', 5, 50, 20),
  ('inasistencia', 'Unjustified absence without notice', 'inasistencia', 6, 100, 21),
  ('queja_grave', 'Serious complaint (proven)', 'administrativa', 5, 100, 22),
  ('falsificacion', 'Falsified grades or attendance (proven)', 'administrativa', 10, 100, 23)
on conflict (id) do nothing;

create table if not exists public.apb_incidencias (
  id uuid primary key default gen_random_uuid(),
  docente_id uuid not null references public.docentes(id),
  tipo_id text not null references public.apb_tipos(id),
  fecha date not null,
  cantidad integer not null check (cantidad between 1 and 100),
  curso text not null default '' check (length(curso) <= 200), -- vacío = incidencia general
  precio_hora numeric(8, 2) not null check (precio_hora >= 0),
  puntos_unidad integer not null check (puntos_unidad between 0 and 100),
  pct_unidad numeric(6, 2) not null check (pct_unidad >= 0 and pct_unidad <= 1000),
  puntos_manual integer check (puntos_manual between 0 and 1000),            -- total, reemplaza al calculado
  penalizacion_manual numeric(10, 2) check (penalizacion_manual >= 0),        -- total, reemplaza al calculado
  motivo_ajuste text check (length(motivo_ajuste) <= 500),
  minutos integer not null default 0 check (minutos between 0 and 6000),     -- minutos no trabajados (total)
  descontar boolean not null default false,                                   -- restarlos del pago base
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'justificada', 'universa', 'anulada')),
  evidencia text check (length(evidencia) <= 1000),
  observaciones text check (length(observaciones) <= 1000),
  creado_at timestamptz not null default now()
);
-- Un mismo incumplimiento no se registra dos veces (para varios del mismo día y curso se usa la cantidad).
create unique index if not exists apb_incidencias_unica on public.apb_incidencias (docente_id, tipo_id, fecha, curso) where estado <> 'anulada';

create table if not exists public.apb_lineas (
  docente_id uuid not null references public.docentes(id),
  desde date not null,
  clave text not null check (length(clave) between 1 and 80), -- id del salón o paquete, o 'manual-…'
  nombre text not null check (length(nombre) between 1 and 200),
  minutos_programados integer not null check (minutos_programados between 0 and 60000),
  minutos_dictados integer not null check (minutos_dictados between 0 and 60000),
  precio_hora numeric(8, 2) not null check (precio_hora >= 0),
  motivo text check (length(motivo) <= 500),
  primary key (docente_id, desde, clave)
);

create table if not exists public.apb_liquidaciones (
  docente_id uuid not null references public.docentes(id),
  desde date not null,
  hasta date not null,
  datos jsonb not null,
  guardado_at timestamptz not null default now(),
  primary key (docente_id, desde)
);

alter table public.apb_config enable row level security;
alter table public.apb_tipos enable row level security;
alter table public.apb_incidencias enable row level security;
alter table public.apb_lineas enable row level security;
alter table public.apb_liquidaciones enable row level security;
revoke all on public.apb_config, public.apb_tipos, public.apb_incidencias, public.apb_lineas, public.apb_liquidaciones from anon, authenticated;
-- Sin políticas: todo pasa por las funciones.

create or replace function public.apb_exigir_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select public.es_admin()) then raise exception 'Solo administración gestiona bonificaciones y descuentos' using errcode = '42501'; end if;
end $$;

create or replace function public.apb_exigir_abierta(p_docente uuid, p_fecha date) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from public.apb_liquidaciones where docente_id = p_docente and p_fecha between desde and hasta) then
    raise exception 'La liquidación de este docente ya está guardada: reábrela para hacer cambios';
  end if;
end $$;

create or replace function public.apb_datos(p_desde date, p_hasta date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.apb_exigir_admin();
  return jsonb_build_object(
    'config', (select to_jsonb(c) - 'id' from public.apb_config c),
    'tipos', (select coalesce(jsonb_agg(to_jsonb(t) order by t.orden), '[]') from public.apb_tipos t),
    'tarifas', (select coalesce(jsonb_agg(to_jsonb(t) order by t.orden, t.alumnos_min, t.nativo), '[]') from public.tarifas_docente t),
    'incidencias', (select coalesce(jsonb_agg(to_jsonb(i) order by i.fecha, i.creado_at), '[]') from public.apb_incidencias i where i.fecha between p_desde and p_hasta),
    'lineas', (select coalesce(jsonb_agg(to_jsonb(l) order by l.nombre), '[]') from public.apb_lineas l where l.desde = p_desde),
    'liquidaciones', (select coalesce(jsonb_agg(to_jsonb(q)), '[]') from public.apb_liquidaciones q where q.desde = p_desde));
end $$;

create or replace function public.apb_guardar_incidencia(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v public.apb_incidencias; v_id uuid := nullif(p->>'id', '')::uuid; v_ant public.apb_incidencias;
begin
  perform public.apb_exigir_admin();
  v := jsonb_populate_record(null::public.apb_incidencias, p - 'id'); -- el id llega vacío al crear
  v.curso := btrim(coalesce(v.curso, ''));
  v.evidencia := nullif(btrim(coalesce(v.evidencia, '')), '');
  v.observaciones := nullif(btrim(coalesce(v.observaciones, '')), '');
  v.motivo_ajuste := nullif(btrim(coalesce(v.motivo_ajuste, '')), '');
  if v.fecha is null or v.docente_id is null then raise exception 'Faltan el docente o la fecha'; end if;
  if (v.puntos_manual is not null or v.penalizacion_manual is not null) and v.motivo_ajuste is null then raise exception 'Indica el motivo del ajuste manual'; end if;
  if v.estado in ('justificada', 'universa') and v.observaciones is null then raise exception 'Explica la justificación en las observaciones'; end if;
  perform public.apb_exigir_abierta(v.docente_id, v.fecha);
  if v_id is not null then
    select * into v_ant from public.apb_incidencias where id = v_id for update;
    if not found then raise exception 'La incidencia no existe'; end if;
    perform public.apb_exigir_abierta(v_ant.docente_id, v_ant.fecha);
  end if;
  v.id := coalesce(v_id, gen_random_uuid());
  v.creado_at := coalesce(v_ant.creado_at, now());
  v.descontar := coalesce(v.descontar, false);
  v.minutos := coalesce(v.minutos, 0);
  begin
    delete from public.apb_incidencias where id = v.id;
    insert into public.apb_incidencias select v.*;
  exception when unique_violation then
    raise exception 'Esa incidencia ya está registrada para ese docente, fecha y curso: edítala y cambia la cantidad';
  end;
  return v.id;
end $$;

create or replace function public.apb_borrar_incidencia(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.apb_incidencias;
begin
  perform public.apb_exigir_admin();
  select * into v from public.apb_incidencias where id = p_id;
  if not found then return; end if;
  perform public.apb_exigir_abierta(v.docente_id, v.fecha);
  delete from public.apb_incidencias where id = p_id;
end $$;

-- p_linea null = quitar la corrección (vuelve a las horas del sistema).
create or replace function public.apb_guardar_linea(p_docente uuid, p_desde date, p_clave text, p_linea jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.apb_exigir_admin();
  perform public.apb_exigir_abierta(p_docente, p_desde);
  delete from public.apb_lineas where docente_id = p_docente and desde = p_desde and clave = p_clave;
  if p_linea is not null and jsonb_typeof(p_linea) = 'object' then
    insert into public.apb_lineas values (p_docente, p_desde, p_clave, btrim(p_linea->>'nombre'), (p_linea->>'minutos_programados')::integer,
      (p_linea->>'minutos_dictados')::integer, (p_linea->>'precio_hora')::numeric, nullif(btrim(coalesce(p_linea->>'motivo', '')), ''));
  end if;
end $$;

-- p_datos null = reabrir.
create or replace function public.apb_guardar_liquidacion(p_docente uuid, p_desde date, p_hasta date, p_datos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.apb_exigir_admin();
  if p_datos is null or jsonb_typeof(p_datos) <> 'object' then
    delete from public.apb_liquidaciones where docente_id = p_docente and desde = p_desde;
    return;
  end if;
  if extract(day from p_desde) <> 28 or p_hasta <= p_desde then raise exception 'Periodo no válido'; end if;
  perform public.apb_exigir_abierta(p_docente, p_desde);
  insert into public.apb_liquidaciones (docente_id, desde, hasta, datos) values (p_docente, p_desde, p_hasta, p_datos);
end $$;

create or replace function public.apb_guardar_reglas(p_pct_max numeric, p_tramos jsonb, p_plazos jsonb, p_tipos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.apb_exigir_admin();
  if jsonb_typeof(p_tramos) <> 'array' or jsonb_array_length(p_tramos) = 0 or jsonb_typeof(p_plazos) <> 'array' then raise exception 'Reglas no válidas'; end if;
  update public.apb_config set pct_max = p_pct_max, tramos = p_tramos, plazos = p_plazos where id;
  update public.apb_tipos t set puntos = x.puntos, pct = x.pct
    from jsonb_to_recordset(p_tipos) as x(id text, puntos integer, pct numeric) where t.id = x.id;
end $$;

-- Tarifas por hora (las mismas que usa «Teacher hours»).
create or replace function public.apb_guardar_tarifas(p_tarifas jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.apb_exigir_admin();
  update public.tarifas_docente t set precio_hora = x.precio_hora
    from jsonb_to_recordset(p_tarifas) as x(id uuid, precio_hora numeric) where t.id = x.id and x.precio_hora >= 0;
end $$;

revoke execute on function public.apb_exigir_admin(), public.apb_exigir_abierta(uuid, date) from public, anon, authenticated;
revoke execute on function public.apb_datos(date, date), public.apb_guardar_incidencia(jsonb), public.apb_borrar_incidencia(uuid),
  public.apb_guardar_linea(uuid, date, text, jsonb), public.apb_guardar_liquidacion(uuid, date, date, jsonb),
  public.apb_guardar_reglas(numeric, jsonb, jsonb, jsonb), public.apb_guardar_tarifas(jsonb) from public, anon;
grant execute on function public.apb_datos(date, date), public.apb_guardar_incidencia(jsonb), public.apb_borrar_incidencia(uuid),
  public.apb_guardar_linea(uuid, date, text, jsonb), public.apb_guardar_liquidacion(uuid, date, date, jsonb),
  public.apb_guardar_reglas(numeric, jsonb, jsonb, jsonb), public.apb_guardar_tarifas(jsonb) to authenticated;
