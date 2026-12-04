-- UNIVERSA · Al cambiar el docente de un salón, las clases ya pasadas siguen siendo (y se pagan) del docente anterior.
--
--  * salon_sesiones.docente_pago_id: docente que dictó una clase pasada. Vacío = el docente actual del salón.
--    El orden para saber a quién se paga: marca de entrada → docente_pago_id → docente del salón.
--  * Al cambiar salones.docente_id, un disparador fija el docente anterior en las clases pasadas o ya realizadas.
--  * Para cambios hechos ANTES de este archivo: asignar_docente_clases() (solo administración).
--
-- Repetible. Requiere 20270102110000. Aplicar con `supabase db query --remote --yes --file` (nunca db push).
-- Si se repite un archivo anterior de pago u horas adicionales, volver a aplicar este después.

begin;

alter table public.salon_sesiones add column if not exists docente_pago_id uuid references public.docentes(id);
create index if not exists salon_sesiones_docente_pago_idx on public.salon_sesiones (docente_pago_id) where docente_pago_id is not null;

create or replace function public.salon_conserva_docente() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.docente_id is not null and new.docente_id is distinct from old.docente_id then
    update public.salon_sesiones set docente_pago_id = old.docente_id
     where salon_id = old.id and docente_pago_id is null and estado <> 'cancelada'
       and (estado = 'realizada' or fecha < public.hoy_lima());
  end if;
  return new;
end $$;
drop trigger if exists salones_conserva_docente on public.salones;
create trigger salones_conserva_docente before update of docente_id on public.salones
  for each row execute function public.salon_conserva_docente();

-- Las funciones de pago pasan a mirar docente_pago_id antes que el docente del salón.
do $do$
declare r record; v_def text;
begin
  for r in select p.oid, p.proname from pg_catalog.pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.proname in ('horas_resumen', 'horas_detalle', 'docente_fecha_clase', 'adicional_insertar')
  loop
    v_def := pg_catalog.pg_get_functiondef(r.oid);
    if position('s.docente_pago_id' in v_def) > 0 then continue; end if;
    if position('coalesce(m.docente_id, sa.docente_id)' in v_def) = 0 then raise exception 'No se pudo actualizar %', r.proname; end if;
    execute replace(v_def, 'coalesce(m.docente_id, sa.docente_id)', 'coalesce(m.docente_id, s.docente_pago_id, sa.docente_id)');
  end loop;
end $do$;

-- Reparación: las clases del salón hasta p_hasta (sin marca de entrada) pasan a ser del docente indicado.
-- Devuelve cuántas cambiaron. No toca clases de periodos ya pagados.
create or replace function public.asignar_docente_clases(p_salon uuid, p_docente uuid, p_hasta date) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  if not (select public.es_admin()) then raise exception 'Solo administración puede reasignar clases' using errcode = '42501'; end if;
  if not exists (select 1 from public.docentes where id = p_docente) then raise exception 'Elige un docente'; end if;
  if p_hasta is null or p_hasta > public.hoy_lima() then raise exception 'La fecha límite no puede ser futura'; end if;
  update public.salon_sesiones s set docente_pago_id = p_docente
    from public.salones sa
   where sa.id = s.salon_id and s.salon_id = p_salon and s.fecha <= p_hasta and s.estado <> 'cancelada'
     and coalesce(s.docente_pago_id, sa.docente_id) is distinct from p_docente
     and not exists (select 1 from public.docente_marcas m where m.sesion_id = s.id)
     and not public.periodo_pagado(p_docente, s.fecha)
     and not public.periodo_pagado(coalesce(s.docente_pago_id, sa.docente_id), s.fecha);
  get diagnostics v_n = row_count;
  return v_n;
end $$;

revoke execute on function public.salon_conserva_docente() from public, anon, authenticated;
revoke execute on function public.asignar_docente_clases(uuid, uuid, date) from public, anon;
grant execute on function public.asignar_docente_clases(uuid, uuid, date) to authenticated;

commit;
