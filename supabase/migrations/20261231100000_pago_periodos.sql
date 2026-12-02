-- UNIVERSA · Pago de docentes: marcar un periodo como pagado (cerrado) por docente.
--
--  * pago_periodos: una fila por docente y periodo (clave: docente, inicio del periodo). Guarda el monto y las horas pagadas, la nota y
--    las clases que se pagaron (ids de salon_sesiones o paquete_clases), como foto del momento del pago.
--  * marcar_periodo_pagado(): solo administración. Solo se puede cerrar un periodo que ya terminó. Reabrirlo borra la fila.
--  * Un periodo pagado queda bloqueado: no se pueden exclusiones, minutos, tarifas ni marcas de ese docente en ese periodo
--    hasta reabrirlo (triggers sobre pago_exclusiones, pago_minutos, pago_tarifas_grupo y docente_marcas).
--  * pagos_periodo(desde): quién está pagado en un periodo. clases_pagadas_salon(): clases pagadas de un salón, para el calendario.
--
-- Repetible (idempotente). Aplicar con `supabase db query --remote --yes --file` (nunca db push). Requiere 20261230110000_pago_ajustes.sql.

create table if not exists public.pago_periodos (
  docente_id uuid not null references public.docentes(id),
  desde date not null,
  hasta date not null check (hasta >= desde),
  monto numeric(10, 2) not null,
  minutos integer not null,
  clases uuid[] not null default '{}',
  nota text check (nota is null or length(nota) <= 300),
  pagado_at timestamptz not null default now(),
  primary key (docente_id, desde)
);
alter table public.pago_periodos enable row level security;
revoke all on public.pago_periodos from anon, authenticated;
-- Sin políticas: todo pasa por las funciones (security definer).

-- ¿Ese docente ya tiene pagado el periodo que contiene la fecha?
create or replace function public.periodo_pagado(p_docente uuid, p_fecha date) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pago_periodos where docente_id = p_docente and p_fecha between desde and hasta)
$$;

-- Docente que cobra una clase y su fecha (misma regla del reporte: el de la marca; si no hay, el del salón o paquete).
create or replace function public.docente_fecha_clase(p_clase uuid, p_origen text) returns table (docente uuid, fecha date)
language sql stable security definer set search_path = '' as $$
  select coalesce(m.docente_id, sa.docente_id), s.fecha
    from public.salon_sesiones s
    join public.salones sa on sa.id = s.salon_id
    left join public.docente_marcas m on m.sesion_id = s.id
   where p_origen = 'salon' and s.id = p_clase
  union all
  select coalesce(pc.docente_id, p.docente_id), pc.fecha
    from public.paquete_clases pc join public.paquetes_horas p on p.id = pc.paquete_id
   where p_origen = 'paquete' and pc.id = p_clase
$$;

create or replace function public.bloquear_si_pagado() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid; v_fecha date; v_clase uuid; v_origen text; v_row record;
begin
  v_row := case when tg_op = 'DELETE' then old else new end;
  if tg_table_name = 'pago_tarifas_grupo' then
    if public.periodo_pagado(v_row.docente_id, v_row.desde) then
      raise exception 'Este periodo ya está pagado a ese docente: reábrelo para cambiar la tarifa';
    end if;
    return v_row;
  end if;
  if tg_table_name = 'docente_marcas' then
    v_clase := v_row.sesion_id; v_origen := 'salon';
    -- La marca nueva y la anterior (si cambia de docente) deben estar libres.
    if public.periodo_pagado(v_row.docente_id, (select s.fecha from public.salon_sesiones s where s.id = v_clase)) then
      raise exception 'El periodo de este docente ya está pagado: reábrelo para corregir la marca';
    end if;
    return v_row;
  end if;
  v_clase := v_row.clase_id; v_origen := v_row.origen;
  select d.docente, d.fecha into v_doc, v_fecha from public.docente_fecha_clase(v_clase, v_origen) d;
  if v_doc is not null and public.periodo_pagado(v_doc, v_fecha) then
    raise exception 'Este periodo ya está pagado a ese docente: reábrelo para cambiar esta clase';
  end if;
  return v_row;
end $$;

drop trigger if exists pago_exclusiones_bloqueo on public.pago_exclusiones;
create trigger pago_exclusiones_bloqueo before insert or update or delete on public.pago_exclusiones for each row execute function public.bloquear_si_pagado();
drop trigger if exists pago_minutos_bloqueo on public.pago_minutos;
create trigger pago_minutos_bloqueo before insert or update or delete on public.pago_minutos for each row execute function public.bloquear_si_pagado();
drop trigger if exists pago_tarifas_grupo_bloqueo on public.pago_tarifas_grupo;
create trigger pago_tarifas_grupo_bloqueo before insert or update or delete on public.pago_tarifas_grupo for each row execute function public.bloquear_si_pagado();
drop trigger if exists docente_marcas_bloqueo on public.docente_marcas;
create trigger docente_marcas_bloqueo before insert or update or delete on public.docente_marcas for each row execute function public.bloquear_si_pagado();

-- p_pagado = true: guarda la foto del periodo (monto, horas y clases pagadas). false: reabre.
create or replace function public.marcar_periodo_pagado(p_docente uuid, p_desde date, p_hasta date, p_pagado boolean, p_nota text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_monto numeric; v_min integer; v_clases uuid[]; v_sinTarifa integer;
begin
  if not (select public.es_admin()) then raise exception 'Solo administración puede marcar un periodo como pagado' using errcode = '42501'; end if;
  if p_docente is null or p_desde is null or p_hasta is null or p_hasta < p_desde then raise exception 'Periodo no válido'; end if;
  if not p_pagado then
    delete from public.pago_periodos where docente_id = p_docente and desde = p_desde;
    return;
  end if;
  if extract(day from p_desde) <> 28 then raise exception 'El periodo debe empezar el día 28'; end if;
  if p_hasta > public.hoy_lima() then raise exception 'El periodo aún no termina: se puede marcar como pagado desde el %', to_char(p_hasta, 'DD/MM/YYYY'); end if;
  select coalesce(sum(r.monto), 0), coalesce(sum(r.minutos_pagables), 0), count(*) filter (where r.precio_hora is null and r.minutos_pagables > 0)
    into v_monto, v_min, v_sinTarifa
    from public.horas_resumen(p_desde, p_hasta) r where r.docente_id = p_docente;
  if v_sinTarifa > 0 then raise exception 'Hay salones sin tarifa: asígnales un servicio antes de marcar el pago'; end if;
  select coalesce(array_agg(d.sesion_id), '{}') into v_clases
    from public.horas_detalle(p_desde, p_hasta, p_docente) d where d.dictada and not d.excluida;
  insert into public.pago_periodos (docente_id, desde, hasta, monto, minutos, clases, nota)
  values (p_docente, p_desde, p_hasta, v_monto, v_min, v_clases, nullif(btrim(coalesce(p_nota, '')), ''))
  on conflict (docente_id, desde) do update set hasta = excluded.hasta, monto = excluded.monto, minutos = excluded.minutos, clases = excluded.clases, nota = excluded.nota, pagado_at = now();
end $$;

create or replace function public.pagos_periodo(p_desde date) returns table (docente_id uuid, monto numeric, minutos integer, nota text, pagado_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select public.ve_personas()) then raise exception 'No tienes acceso a este reporte' using errcode = '42501'; end if;
  return query select p.docente_id, p.monto, p.minutos, p.nota, p.pagado_at from public.pago_periodos p where p.desde = p_desde;
end $$;

-- Clases de un salón que ya se pagaron (administración y docente del salón).
create or replace function public.clases_pagadas_salon(p_salon uuid) returns table (sesion_id uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.puede_gestionar_curso(p_salon) then raise exception 'No tienes acceso a este salón' using errcode = '42501'; end if;
  return query select s.id from public.salon_sesiones s
    where s.salon_id = p_salon and exists (select 1 from public.pago_periodos p where s.id = any (p.clases));
end $$;

revoke execute on function public.marcar_periodo_pagado(uuid, date, date, boolean, text), public.pagos_periodo(date), public.clases_pagadas_salon(uuid),
  public.periodo_pagado(uuid, date), public.docente_fecha_clase(uuid, text), public.bloquear_si_pagado() from public, anon, authenticated;
grant execute on function public.marcar_periodo_pagado(uuid, date, date, boolean, text), public.pagos_periodo(date), public.clases_pagadas_salon(uuid) to authenticated;
