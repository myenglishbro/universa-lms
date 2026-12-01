-- UNIVERSA · Pago de docentes: excluir clases del pago (con motivo) y montos que se recalculan.
--
--  * pago_exclusiones: una fila por clase que administración saca del pago, con su motivo. La clase puede ser de un salón (salon_sesiones.id)
--    o de un paquete sin salón (paquete_clases.id). Volver a marcarla la devuelve al pago (se borra la fila).
--  * horas_resumen: `minutos_pagables` y `monto` ya descuentan las excluidas; agrega `excluidas` y `minutos_excluidos`.
--  * horas_detalle: agrega `excluida` y `motivo_exclusion`. `dictada` sigue significando «la clase se dictó» (con entrada, o realizada antes de
--    las marcas); la clase se paga cuando dictada y no excluida.
--  * excluir_clase_pago(): solo administración; el motivo es obligatorio al excluir.
--
--  * pago_minutos: minutos que se pagan de una clase cuando difieren de lo programado (p. ej. 30 en vez de 60), con motivo.
--  * pago_tarifas_grupo: tarifa por hora propia de un docente en un salón o paquete durante UN periodo (clave: docente, grupo, inicio del periodo).
--    Reemplaza la tarifa de la tabla `tarifas_docente` solo ahí; el monto de esa clase y del total se recalcula.
--  * horas_resumen agrega `precio_ajustado`, `ajustadas` (clases con minutos corregidos) y `precio_base` (tarifa sin ajuste).
--  * horas_detalle agrega `minutos_pagados` y `motivo_minutos`.
--  * ajustar_minutos_clase() y fijar_tarifa_grupo(): solo administración; el motivo es obligatorio.
--
-- Repetible (idempotente). Aplicar con `supabase db query --remote --yes --file` (nunca db push). Requiere 20261230100000 (o la reemplaza por completo).

create table if not exists public.pago_exclusiones (
  clase_id uuid primary key,
  origen text not null check (origen in ('salon', 'paquete')),
  motivo text not null check (length(btrim(motivo)) between 3 and 300),
  created_at timestamptz not null default now()
);
alter table public.pago_exclusiones enable row level security;
revoke all on public.pago_exclusiones from anon, authenticated;
-- Sin políticas: todo pasa por las funciones (security definer).

create table if not exists public.pago_minutos (
  clase_id uuid primary key,
  origen text not null check (origen in ('salon', 'paquete')),
  minutos integer not null check (minutos between 1 and 720),
  motivo text not null check (length(btrim(motivo)) between 3 and 300),
  created_at timestamptz not null default now()
);
create table if not exists public.pago_tarifas_grupo (
  docente_id uuid not null references public.docentes(id),
  grupo_id uuid not null, -- salon (salones.id) o paquete (paquetes_horas.id)
  desde date not null,    -- inicio del periodo de pago
  precio_hora numeric(8, 2) not null check (precio_hora >= 0 and precio_hora <= 1000),
  motivo text not null check (length(btrim(motivo)) between 3 and 300),
  created_at timestamptz not null default now(),
  primary key (docente_id, grupo_id, desde)
);
alter table public.pago_minutos enable row level security;
alter table public.pago_tarifas_grupo enable row level security;
revoke all on public.pago_minutos, public.pago_tarifas_grupo from anon, authenticated;

create or replace function public.ajustar_minutos_clase(p_clase uuid, p_origen text, p_minutos integer, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_motivo text := btrim(coalesce(p_motivo, ''));
begin
  if not (select public.es_admin()) then raise exception 'Solo administración puede cambiar los minutos de una clase' using errcode = '42501'; end if;
  if p_origen not in ('salon', 'paquete') then raise exception 'Origen no válido'; end if;
  if p_origen = 'salon' and not exists (select 1 from public.salon_sesiones where id = p_clase) then raise exception 'La clase no existe'; end if;
  if p_origen = 'paquete' and not exists (select 1 from public.paquete_clases where id = p_clase) then raise exception 'La clase no existe'; end if;
  if p_minutos is null then
    delete from public.pago_minutos where clase_id = p_clase;
    return;
  end if;
  if p_minutos < 1 or p_minutos > 720 then raise exception 'Los minutos deben estar entre 1 y 720'; end if;
  if length(v_motivo) < 3 or length(v_motivo) > 300 then raise exception 'Escribe el motivo (3 a 300 caracteres)'; end if;
  insert into public.pago_minutos (clase_id, origen, minutos, motivo) values (p_clase, p_origen, p_minutos, v_motivo)
  on conflict (clase_id) do update set minutos = excluded.minutos, motivo = excluded.motivo;
end $$;

-- precio null = volver a la tarifa de la tabla.
create or replace function public.fijar_tarifa_grupo(p_docente uuid, p_grupo uuid, p_desde date, p_precio numeric, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_motivo text := btrim(coalesce(p_motivo, ''));
begin
  if not (select public.es_admin()) then raise exception 'Solo administración puede cambiar la tarifa' using errcode = '42501'; end if;
  if p_docente is null or p_grupo is null or p_desde is null then raise exception 'Datos incompletos'; end if;
  if p_precio is null then
    delete from public.pago_tarifas_grupo where docente_id = p_docente and grupo_id = p_grupo and desde = p_desde;
    return;
  end if;
  if p_precio < 0 or p_precio > 1000 then raise exception 'La tarifa debe estar entre 0 y 1000'; end if;
  if length(v_motivo) < 3 or length(v_motivo) > 300 then raise exception 'Escribe el motivo (3 a 300 caracteres)'; end if;
  insert into public.pago_tarifas_grupo (docente_id, grupo_id, desde, precio_hora, motivo) values (p_docente, p_grupo, p_desde, round(p_precio, 2), v_motivo)
  on conflict (docente_id, grupo_id, desde) do update set precio_hora = excluded.precio_hora, motivo = excluded.motivo;
end $$;

create or replace function public.excluir_clase_pago(p_clase uuid, p_origen text, p_excluir boolean, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_motivo text := btrim(coalesce(p_motivo, ''));
begin
  if not (select public.es_admin()) then raise exception 'Solo administración puede excluir clases del pago' using errcode = '42501'; end if;
  if p_origen not in ('salon', 'paquete') then raise exception 'Origen no válido'; end if;
  if p_origen = 'salon' and not exists (select 1 from public.salon_sesiones where id = p_clase) then raise exception 'La clase no existe'; end if;
  if p_origen = 'paquete' and not exists (select 1 from public.paquete_clases where id = p_clase) then raise exception 'La clase no existe'; end if;
  if p_excluir then
    if length(v_motivo) < 3 or length(v_motivo) > 300 then raise exception 'Escribe el motivo (3 a 300 caracteres)'; end if;
    insert into public.pago_exclusiones (clase_id, origen, motivo) values (p_clase, p_origen, v_motivo)
    on conflict (clase_id) do update set motivo = excluded.motivo;
  else
    delete from public.pago_exclusiones where clase_id = p_clase;
  end if;
end $$;

drop function if exists public.horas_resumen(date, date);
create function public.horas_resumen(p_desde date, p_hasta date) returns table (
  docente_id uuid, docente text, salon_id uuid, salon text,
  programadas integer, dictadas integer, sin_marca integer, minutos_programados integer, minutos_pagables integer, minutos_tarde integer,
  nativo boolean, servicio_codigo text, servicio text, alumnos integer, precio_hora numeric, monto numeric, es_paquete boolean,
  excluidas integer, minutos_excluidos integer, precio_ajustado boolean, ajustadas integer, precio_base numeric)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_ref date := least(p_hasta, public.hoy_lima());
  v_corte date := coalesce((select c.valor::date from public.config_app c where c.clave = 'marcas_desde'), date '2026-11-28');
begin
  if not (select public.ve_personas()) then raise exception 'No tienes acceso a este reporte' using errcode = '42501'; end if;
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
    )
    select b.b_docente_id, b.b_docente, b.b_salon_id, b.b_salon,
           b.b_programadas, b.b_dictadas, b.b_sin_marca, b.b_min_prog, b.b_min_pag, b.b_min_tarde,
           b.b_nativo, b.b_servicio, tf.servicio_nombre, case when b.b_paq then 1 else al.n end, coalesce(ov.precio_hora, tf.precio_hora),
           case when coalesce(ov.precio_hora, tf.precio_hora) is null then null else round(b.b_min_pag / 60.0 * coalesce(ov.precio_hora, tf.precio_hora), 2) end,
           b.b_paq, b.b_excl, b.b_min_excl, (ov.precio_hora is not null), b.b_ajust, tf.precio_hora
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
     order by b.b_docente, b.b_salon;
end $$;

drop function if exists public.horas_detalle(date, date, uuid);
create function public.horas_detalle(p_desde date, p_hasta date, p_docente uuid) returns table (
  sesion_id uuid, fecha date, hora_inicio time, hora_fin time, salon_id uuid, salon text, tipo text,
  entrada timestamptz, salida timestamptz, ajustada boolean, nota text, minutos_programados integer, minutos_tarde integer, dictada boolean,
  estado text, es_paquete boolean, excluida boolean, motivo_exclusion text, minutos_pagados integer, motivo_minutos text)
language plpgsql stable security definer set search_path = '' as $$
declare v_corte date := coalesce((select c.valor::date from public.config_app c where c.clave = 'marcas_desde'), date '2026-11-28');
begin
  if not (select public.ve_personas()) then raise exception 'No tienes acceso a este reporte' using errcode = '42501'; end if;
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
    order by 2, 3;
end $$;

revoke execute on function public.horas_resumen(date, date), public.horas_detalle(date, date, uuid), public.excluir_clase_pago(uuid, text, boolean, text), public.ajustar_minutos_clase(uuid, text, integer, text), public.fijar_tarifa_grupo(uuid, uuid, date, numeric, text) from public, anon;
grant execute on function public.horas_resumen(date, date), public.horas_detalle(date, date, uuid), public.excluir_clase_pago(uuid, text, boolean, text), public.ajustar_minutos_clase(uuid, text, integer, text), public.fijar_tarifa_grupo(uuid, uuid, date, numeric, text) to authenticated;
