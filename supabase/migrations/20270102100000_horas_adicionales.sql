-- UNIVERSA · Horas adicionales del docente (fuera de sus clases) y «My hours».
--
--  * El docente registra la actividad (tipo, fecha, hora, minutos, descripción). Queda pendiente hasta que administración la aprueba
--    (puede reconocer menos minutos, con motivo) o la rechaza (con motivo).
--  * Solo lo aprobado se paga: proporcional a los minutos, con la tarifa por hora de su tipo. Entra en horas_resumen / horas_detalle,
--    así que suma al total del periodo (28 al 27), al marcado de pago, al CSV y al reporte impreso.
--  * fecha_pago = fecha de la actividad; si ese periodo ya está pagado, pasa al primer día del siguiente periodo sin pagar.
--  * El docente puede consultar SUS horas y montos con las mismas funciones (solo recibe sus filas).
--
-- Repetible (idempotente). Requiere 20261231100000_pago_periodos.sql. Aplicar con `supabase db query --remote --yes --file` (nunca db push).
-- Ojo: repetir un archivo anterior de pago (20261229100000, 20261230110000…) pisa horas_resumen y horas_detalle: volver a aplicar este después.

begin;

create table if not exists public.tipos_adicionales (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  nombre text not null,
  precio_hora numeric(8, 2) not null check (precio_hora >= 0),
  max_minutos integer not null default 480 check (max_minutos between 5 and 480),
  orden smallint not null default 0
);
insert into public.tipos_adicionales (codigo, nombre, precio_hora, max_minutos, orden) values
  ('modelo', 'Model class', 13.00, 480, 1),
  ('presentacion', 'Presentation class', 13.00, 30, 2),
  ('tutoria', 'Tutoring / specialised advice', 13.00, 480, 3),
  ('corporativo', 'Corporate / Business English', 13.00, 480, 4)
on conflict (codigo) do nothing;

create table if not exists public.horas_adicionales (
  id uuid primary key default gen_random_uuid(),
  docente_id uuid not null references public.docentes(id),
  tipo_id uuid not null references public.tipos_adicionales(id),
  fecha date not null,
  hora_inicio time not null,
  minutos integer not null check (minutos between 5 and 480),
  descripcion text not null check (length(btrim(descripcion)) between 3 and 300),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  minutos_aprobados integer check (minutos_aprobados between 1 and 480),
  motivo_revision text check (length(motivo_revision) <= 300),
  fecha_pago date,
  revisada_at timestamptz,
  created_at timestamptz not null default now(),
  check (estado <> 'aprobada' or (minutos_aprobados is not null and fecha_pago is not null))
);
create index if not exists horas_adicionales_docente_idx on public.horas_adicionales (docente_id, fecha);
create index if not exists horas_adicionales_pago_idx on public.horas_adicionales (fecha_pago) where estado = 'aprobada';
create index if not exists horas_adicionales_tipo_idx on public.horas_adicionales (tipo_id);

alter table public.tipos_adicionales enable row level security;
alter table public.horas_adicionales enable row level security;
revoke all on public.tipos_adicionales, public.horas_adicionales from anon, authenticated;
-- Sin políticas: todo pasa por las funciones (security definer).

create or replace function public.registrar_hora_adicional(p_tipo uuid, p_fecha date, p_hora time, p_minutos integer, p_descripcion text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_doc uuid := public.docente_actual();
  v_t public.tipos_adicionales;
  v_desc text := btrim(coalesce(p_descripcion, ''));
  v_ahora timestamp := now() at time zone 'America/Lima';
  v_ini timestamp := p_fecha + p_hora;
  v_fin timestamp;
  v_id uuid;
begin
  if v_doc is null then raise exception 'Only an active teacher can add hours' using errcode = '42501'; end if;
  select * into v_t from public.tipos_adicionales where id = p_tipo;
  if not found or p_fecha is null or p_hora is null or p_minutos is null then raise exception 'Complete the activity, date, start time and minutes'; end if;
  if p_minutos < 5 or p_minutos > v_t.max_minutos then raise exception '% allows from 5 to % minutes', v_t.nombre, v_t.max_minutos; end if;
  if length(v_desc) < 3 or length(v_desc) > 300 then raise exception 'Describe what you did (3 to 300 characters)'; end if;
  v_fin := v_ini + make_interval(mins => p_minutos);
  if v_fin > v_ahora then raise exception 'You can only add time you have already worked'; end if;
  if v_fin::date <> p_fecha then raise exception 'The activity must end on the same day'; end if;
  if p_fecha < v_ahora::date - 45 then raise exception 'Hours older than 45 days cannot be added: write to administration'; end if;
  -- Un candado por docente: dos envíos a la vez no pueden registrar el mismo horario.
  perform pg_advisory_xact_lock(hashtextextended(v_doc::text, 0));
  if exists (select 1 from public.horas_adicionales h where h.docente_id = v_doc and h.fecha = p_fecha and h.estado <> 'rechazada'
               and v_ini < h.fecha + h.hora_inicio + make_interval(mins => h.minutos) and v_fin > h.fecha + h.hora_inicio) then
    raise exception 'You already added hours that overlap with this time';
  end if;
  if exists (select 1 from public.salon_sesiones s join public.salones sa on sa.id = s.salon_id
              left join public.docente_marcas m on m.sesion_id = s.id
             where coalesce(m.docente_id, sa.docente_id) = v_doc and s.fecha = p_fecha and s.estado <> 'cancelada'
               and v_ini < s.fecha + s.hora_fin and v_fin > s.fecha + s.hora_inicio)
     or exists (select 1 from public.paquete_clases pc join public.paquetes_horas p on p.id = pc.paquete_id
             where p.salon_id is null and not p.anulado and coalesce(pc.docente_id, p.docente_id) = v_doc and pc.fecha = p_fecha and pc.estado <> 'cancelada'
               and v_ini < pc.fecha + pc.hora_fin and v_fin > pc.fecha + pc.hora_inicio) then
    raise exception 'This time overlaps with one of your classes, which is already counted';
  end if;
  insert into public.horas_adicionales (docente_id, tipo_id, fecha, hora_inicio, minutos, descripcion)
  values (v_doc, p_tipo, p_fecha, p_hora, p_minutos, v_desc) returning id into v_id;
  return v_id;
end $$;

-- El docente puede retirar lo que aún no se revisó.
create or replace function public.eliminar_hora_adicional(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.horas_adicionales where id = p_id and docente_id = public.docente_actual() and estado = 'pendiente';
  if not found then raise exception 'Only your pending requests can be removed' using errcode = '42501'; end if;
end $$;

-- p_decision: 'aprobada' | 'rechazada' | 'pendiente' (deshacer la revisión).
create or replace function public.revisar_hora_adicional(p_id uuid, p_decision text, p_minutos integer default null, p_motivo text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_h public.horas_adicionales;
  v_motivo text := nullif(btrim(coalesce(p_motivo, '')), '');
  v_min integer;
  v_pago date;
begin
  if not (select public.es_admin()) then raise exception 'Solo administración puede revisar horas adicionales' using errcode = '42501'; end if;
  if p_decision is null or p_decision not in ('aprobada', 'rechazada', 'pendiente') then raise exception 'Decisión no válida'; end if;
  select * into v_h from public.horas_adicionales where id = p_id for update;
  if not found then raise exception 'El registro no existe'; end if;
  if v_h.estado = 'aprobada' and public.periodo_pagado(v_h.docente_id, v_h.fecha_pago) then
    raise exception 'Estas horas ya se pagaron: reabre el periodo para cambiarlas';
  end if;
  if p_decision = 'aprobada' then
    v_min := coalesce(p_minutos, v_h.minutos);
    if v_min < 1 or v_min > v_h.minutos then raise exception 'Los minutos aprobados deben estar entre 1 y %', v_h.minutos; end if;
    if v_min < v_h.minutos and v_motivo is null then raise exception 'Escribe el motivo del recorte'; end if;
    v_pago := v_h.fecha;
    while public.periodo_pagado(v_h.docente_id, v_pago) loop
      select max(p.hasta) + 1 into v_pago from public.pago_periodos p where p.docente_id = v_h.docente_id and v_pago between p.desde and p.hasta;
    end loop;
  elsif p_decision = 'rechazada' and v_motivo is null then
    raise exception 'Escribe el motivo del rechazo';
  end if;
  update public.horas_adicionales
     set estado = p_decision, minutos_aprobados = v_min, fecha_pago = v_pago,
         motivo_revision = case when p_decision = 'pendiente' then null else v_motivo end,
         revisada_at = case when p_decision = 'pendiente' then null else now() end
   where id = p_id;
end $$;

-- Docente: sus registros. Administración y RR. HH.: todos. Siempre vienen los pendientes; los revisados, solo los del rango.
create or replace function public.horas_adicionales_lista(p_desde date, p_hasta date, p_propias boolean default false) returns table (
  id uuid, docente_id uuid, docente text, tipo_id uuid, tipo text, fecha date, hora_inicio time, minutos integer, descripcion text,
  estado text, minutos_aprobados integer, motivo_revision text, fecha_pago date)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_yo uuid := public.docente_actual();
  v_solo boolean := p_propias or not (select public.ve_personas());
begin
  if v_solo and v_yo is null then raise exception 'No tienes acceso a estas horas' using errcode = '42501'; end if;
  return query
    select h.id, h.docente_id, d.nombre::text, t.id, t.nombre, h.fecha, h.hora_inicio, h.minutos, h.descripcion,
           h.estado, h.minutos_aprobados, h.motivo_revision, h.fecha_pago
      from public.horas_adicionales h
      join public.tipos_adicionales t on t.id = h.tipo_id
      join public.docentes d on d.id = h.docente_id
     where (not v_solo or h.docente_id = v_yo)
       and (h.estado = 'pendiente' or h.fecha between p_desde and p_hasta or h.fecha_pago between p_desde and p_hasta)
     order by h.fecha desc, h.hora_inicio desc;
end $$;

-- Datos del docente que entra a «My hours»: su id, los tipos con tarifa y el pago del periodo si ya se hizo.
create or replace function public.mis_horas_info(p_desde date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_yo uuid := public.docente_actual();
begin
  if v_yo is null then raise exception 'Only an active teacher can see these hours' using errcode = '42501'; end if;
  return jsonb_build_object(
    'docente_id', v_yo,
    'tipos', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'nombre', t.nombre, 'precio_hora', t.precio_hora, 'max_minutos', t.max_minutos) order by t.orden), '[]'::jsonb) from public.tipos_adicionales t),
    'pago', (select jsonb_build_object('monto', p.monto, 'minutos', p.minutos, 'pagado_at', p.pagado_at) from public.pago_periodos p where p.docente_id = v_yo and p.desde = p_desde));
end $$;

-- Reporte por periodo (antes en 20261230110000): suma las horas adicionales y deja al docente ver lo suyo.
create or replace function public.horas_resumen(p_desde date, p_hasta date) returns table (
  docente_id uuid, docente text, salon_id uuid, salon text,
  programadas integer, dictadas integer, sin_marca integer, minutos_programados integer, minutos_pagables integer, minutos_tarde integer,
  nativo boolean, servicio_codigo text, servicio text, alumnos integer, precio_hora numeric, monto numeric, es_paquete boolean,
  excluidas integer, minutos_excluidos integer, precio_ajustado boolean, ajustadas integer, precio_base numeric)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_yo uuid := public.docente_actual();
  v_todo boolean := (select public.ve_personas());
  v_ref date := least(p_hasta, public.hoy_lima());
  v_corte date := coalesce((select c.valor::date from public.config_app c where c.clave = 'marcas_desde'), date '2026-11-28');
begin
  if not v_todo and v_yo is null then raise exception 'No tienes acceso a este reporte' using errcode = '42501'; end if;
  if p_desde is null or p_hasta is null or p_hasta < p_desde or p_hasta - p_desde > 120 then raise exception 'Periodo no válido'; end if;
  return query
    with base as (
      select d.id as b_docente_id, d.nombre as b_docente, d.nativo as b_nativo, sa.id as b_salon_id, sa.nombre as b_salon, sa.servicio_pago as b_servicio,
             count(*)::integer as b_programadas,
             (count(*) filter (where m.sesion_id is not null or (s.estado = 'realizada' and s.fecha < v_corte)))::integer as b_dictadas,
             (count(*) filter (where m.sesion_id is null and not (s.estado = 'realizada' and s.fecha < v_corte) and s.fecha < public.hoy_lima()))::integer as b_sin_marca,
             (sum(extract(epoch from (s.hora_fin - s.hora_inicio)) / 60))::integer as b_min_prog,
             (coalesce(sum(coalesce(aj.minutos, extract(epoch from (s.hora_fin - s.hora_inicio)) / 60)) filter (where (m.sesion_id is not null or (s.estado = 'realizada' and s.fecha < v_corte)) and ex.clase_id is null), 0))::integer as b_min_pag,
             (coalesce(sum(greatest(0, extract(epoch from (((m.entrada at time zone 'America/Lima')::time) - s.hora_inicio)) / 60)) filter (where m.sesion_id is not null), 0))::integer as b_min_tarde,
             (count(*) filter (where (m.sesion_id is not null or (s.estado = 'realizada' and s.fecha < v_corte)) and ex.clase_id is not null))::integer as b_excl,
             (coalesce(sum(coalesce(aj.minutos, extract(epoch from (s.hora_fin - s.hora_inicio)) / 60)) filter (where (m.sesion_id is not null or (s.estado = 'realizada' and s.fecha < v_corte)) and ex.clase_id is not null), 0))::integer as b_min_excl,
             (count(*) filter (where (m.sesion_id is not null or (s.estado = 'realizada' and s.fecha < v_corte)) and ex.clase_id is null and aj.clase_id is not null))::integer as b_ajust,
             false as b_paq
        from public.salon_sesiones s
        join public.salones sa on sa.id = s.salon_id
        left join public.docente_marcas m on m.sesion_id = s.id
        left join public.pago_exclusiones ex on ex.clase_id = s.id
        left join public.pago_minutos aj on aj.clase_id = s.id
        join public.docentes d on d.id = coalesce(m.docente_id, sa.docente_id)
       where s.fecha between p_desde and p_hasta and s.estado <> 'cancelada'
       group by d.id, d.nombre, d.nativo, sa.id, sa.nombre, sa.servicio_pago
      union all
      select d.id, d.nombre, d.nativo, p.id, ('Package · ' || a.nombre)::text, 'continuo'::text,
             count(*)::integer,
             (count(*) filter (where pc.estado = 'dictada'))::integer,
             (count(*) filter (where pc.estado = 'programada' and pc.fecha < public.hoy_lima()))::integer,
             sum(pc.minutos)::integer,
             (coalesce(sum(coalesce(aj.minutos, pc.minutos)) filter (where pc.estado = 'dictada' and ex.clase_id is null), 0))::integer,
             0,
             (count(*) filter (where pc.estado = 'dictada' and ex.clase_id is not null))::integer,
             (coalesce(sum(coalesce(aj.minutos, pc.minutos)) filter (where pc.estado = 'dictada' and ex.clase_id is not null), 0))::integer,
             (count(*) filter (where pc.estado = 'dictada' and ex.clase_id is null and aj.clase_id is not null))::integer,
             true
        from public.paquete_clases pc
        join public.paquetes_horas p on p.id = pc.paquete_id
        join public.alumnos a on a.id = p.alumno_id
        left join public.pago_exclusiones ex on ex.clase_id = pc.id
        left join public.pago_minutos aj on aj.clase_id = pc.id
        join public.docentes d on d.id = coalesce(pc.docente_id, p.docente_id)
       where p.salon_id is null and not p.anulado and pc.fecha between p_desde and p_hasta and pc.estado <> 'cancelada'
       group by d.id, d.nombre, d.nativo, p.id, a.nombre
      union all
      -- Horas adicionales aprobadas: un grupo por docente y tipo de actividad.
      select d.id, d.nombre, d.nativo, t.id, ('Additional · ' || t.nombre)::text, 'adicional'::text,
             count(*)::integer, count(*)::integer, 0,
             sum(h.minutos)::integer, sum(h.minutos_aprobados)::integer, 0, 0, 0,
             (count(*) filter (where h.minutos_aprobados <> h.minutos))::integer,
             false
        from public.horas_adicionales h
        join public.tipos_adicionales t on t.id = h.tipo_id
        join public.docentes d on d.id = h.docente_id
       where h.estado = 'aprobada' and h.fecha_pago between p_desde and p_hasta
       group by d.id, d.nombre, d.nativo, t.id, t.nombre
    )
    select b.b_docente_id, b.b_docente, b.b_salon_id, b.b_salon,
           b.b_programadas, b.b_dictadas, b.b_sin_marca, b.b_min_prog, b.b_min_pag, b.b_min_tarde,
           b.b_nativo, b.b_servicio, coalesce(ta.nombre, tf.servicio_nombre), case when ta.id is not null then 0 when b.b_paq then 1 else al.n end, coalesce(ov.precio_hora, ta.precio_hora, tf.precio_hora),
           case when coalesce(ov.precio_hora, ta.precio_hora, tf.precio_hora) is null then null else round(b.b_min_pag / 60.0 * coalesce(ov.precio_hora, ta.precio_hora, tf.precio_hora), 2) end,
           b.b_paq, b.b_excl, b.b_min_excl, (ov.precio_hora is not null), b.b_ajust, coalesce(ta.precio_hora, tf.precio_hora)
      from base b
      cross join lateral (
        select count(*)::integer as n from public.matriculas mt
         where not b.b_paq and mt.salon_id = b.b_salon_id and mt.fecha_inicio <= v_ref and (mt.fecha_fin is null or mt.fecha_fin >= v_ref)
      ) al
      left join lateral (
        select t.servicio_nombre, t.precio_hora from public.tarifas_docente t
         where t.servicio = b.b_servicio and t.alumnos_min <= greatest(al.n, 1) and (not t.nativo or b.b_nativo)
         order by t.nativo desc, t.alumnos_min desc limit 1
      ) tf on true
      left join lateral (
        select g.precio_hora from public.pago_tarifas_grupo g where g.docente_id = b.b_docente_id and g.grupo_id = b.b_salon_id and g.desde = p_desde
      ) ov on true
      left join public.tipos_adicionales ta on ta.id = b.b_salon_id
     where v_todo or b.b_docente_id = v_yo
     order by b.b_docente, b.b_salon;
end $$;

create or replace function public.horas_detalle(p_desde date, p_hasta date, p_docente uuid) returns table (
  sesion_id uuid, fecha date, hora_inicio time, hora_fin time, salon_id uuid, salon text, tipo text,
  entrada timestamptz, salida timestamptz, ajustada boolean, nota text, minutos_programados integer, minutos_tarde integer, dictada boolean,
  estado text, es_paquete boolean, excluida boolean, motivo_exclusion text, minutos_pagados integer, motivo_minutos text)
language plpgsql stable security definer set search_path = '' as $$
declare v_corte date := coalesce((select c.valor::date from public.config_app c where c.clave = 'marcas_desde'), date '2026-11-28');
begin
  if not (select public.ve_personas()) and (p_docente is null or p_docente is distinct from public.docente_actual()) then raise exception 'No tienes acceso a este reporte' using errcode = '42501'; end if;
  if p_desde is null or p_hasta is null or p_hasta < p_desde or p_hasta - p_desde > 120 then raise exception 'Periodo no válido'; end if;
  return query
    select s.id, s.fecha, s.hora_inicio, s.hora_fin, sa.id, sa.nombre, s.tipo::text, m.entrada, m.salida, coalesce(m.ajustada, false), m.nota,
           (extract(epoch from (s.hora_fin - s.hora_inicio)) / 60)::integer,
           case when m.sesion_id is null then null
                else greatest(0, extract(epoch from (((m.entrada at time zone 'America/Lima')::time) - s.hora_inicio)) / 60)::integer end,
           (s.estado <> 'cancelada' and (m.sesion_id is not null or (s.estado = 'realizada' and s.fecha < v_corte))),
           s.estado::text, false, (ex.clase_id is not null), ex.motivo,
           coalesce(aj.minutos, (extract(epoch from (s.hora_fin - s.hora_inicio)) / 60)::integer), aj.motivo
      from public.salon_sesiones s
      join public.salones sa on sa.id = s.salon_id
      left join public.docente_marcas m on m.sesion_id = s.id
      left join public.pago_exclusiones ex on ex.clase_id = s.id
      left join public.pago_minutos aj on aj.clase_id = s.id
     where s.fecha between p_desde and p_hasta and coalesce(m.docente_id, sa.docente_id) = p_docente
    union all
    select pc.id, pc.fecha, pc.hora_inicio, pc.hora_fin, p.id, ('Package · ' || a.nombre)::text, 'regular'::text,
           null::timestamptz, null::timestamptz, false, pc.nota, pc.minutos, null::integer,
           (pc.estado = 'dictada'), pc.estado::text, true, (ex.clase_id is not null), ex.motivo, coalesce(aj.minutos, pc.minutos), aj.motivo
      from public.paquete_clases pc
      join public.paquetes_horas p on p.id = pc.paquete_id
      join public.alumnos a on a.id = p.alumno_id
      left join public.pago_exclusiones ex on ex.clase_id = pc.id
      left join public.pago_minutos aj on aj.clase_id = pc.id
     where p.salon_id is null and not p.anulado and pc.fecha between p_desde and p_hasta and coalesce(pc.docente_id, p.docente_id) = p_docente
    union all
    select h.id, h.fecha, h.hora_inicio, h.hora_inicio + make_interval(mins => h.minutos), t.id, ('Additional · ' || t.nombre)::text, 'adicional'::text,
           null::timestamptz, null::timestamptz, false, h.descripcion, h.minutos, null::integer,
           true, 'aprobada'::text, false, false, null::text, h.minutos_aprobados,
           case when h.minutos_aprobados <> h.minutos then h.motivo_revision end
      from public.horas_adicionales h
      join public.tipos_adicionales t on t.id = h.tipo_id
     where h.estado = 'aprobada' and h.fecha_pago between p_desde and p_hasta and h.docente_id = p_docente
    order by 2, 3;
end $$;

revoke execute on function public.horas_resumen(date, date), public.horas_detalle(date, date, uuid),
  public.registrar_hora_adicional(uuid, date, time, integer, text), public.eliminar_hora_adicional(uuid),
  public.revisar_hora_adicional(uuid, text, integer, text), public.horas_adicionales_lista(date, date, boolean), public.mis_horas_info(date) from public, anon;
grant execute on function public.horas_resumen(date, date), public.horas_detalle(date, date, uuid),
  public.registrar_hora_adicional(uuid, date, time, integer, text), public.eliminar_hora_adicional(uuid),
  public.revisar_hora_adicional(uuid, text, integer, text), public.horas_adicionales_lista(date, date, boolean), public.mis_horas_info(date) to authenticated;

commit;
