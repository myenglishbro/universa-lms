-- UNIVERSA · Administración registra a mano clases dictadas que el docente no pudo marcar (por ejemplo, se cayó la web).
--
--  * marcar_clases_dictadas: varias clases a la vez, con el horario programado y motivo obligatorio. Quedan como marcas «corregidas».
--  * ajustar_marca: la marca nueva va al docente que dictó la clase (docente_pago_id), no al docente actual del salón.
--
-- Repetible. Requiere 20270103100000. Aplicar con `supabase db query --remote --yes --file` (nunca db push).

begin;

create or replace function public.marcar_clases_dictadas(p_docente uuid, p_sesiones uuid[], p_motivo text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_motivo text := btrim(coalesce(p_motivo, ''));
  v_n integer;
begin
  if not (select public.es_admin()) then raise exception 'Solo administración puede registrar clases dictadas' using errcode = '42501'; end if;
  if length(v_motivo) < 3 or length(v_motivo) > 300 then raise exception 'Write the reason (3 to 300 characters)'; end if;
  if coalesce(cardinality(p_sesiones), 0) = 0 then raise exception 'Choose at least one class'; end if;
  insert into public.docente_marcas (sesion_id, docente_id, entrada, salida, ajustada, nota)
  select s.id, p_docente, (s.fecha + s.hora_inicio) at time zone 'America/Lima', (s.fecha + s.hora_fin) at time zone 'America/Lima', true, v_motivo
    from public.salon_sesiones s
    join public.salones sa on sa.id = s.salon_id
   where s.id = any (p_sesiones) and coalesce(s.docente_pago_id, sa.docente_id) = p_docente and s.estado <> 'cancelada'
     and s.fecha + s.hora_fin <= now() at time zone 'America/Lima'
     and not public.periodo_pagado(p_docente, s.fecha)
  on conflict (sesion_id) do nothing;
  get diagnostics v_n = row_count;
  -- Todo o nada: si alguna ya no se puede registrar, no se guarda ninguna.
  if v_n <> cardinality(p_sesiones) then raise exception 'Some classes can no longer be added: reload the page and try again'; end if;
  return v_n;
end $$;

create or replace function public.ajustar_marca(p_sesion uuid, p_entrada timestamptz, p_salida timestamptz, p_nota text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_s public.salon_sesiones;
  v_doc uuid;
begin
  if not (select public.es_admin()) then raise exception 'Solo administración puede corregir marcas' using errcode = '42501'; end if;
  select * into v_s from public.salon_sesiones where id = p_sesion;
  if not found then raise exception 'La clase no existe'; end if;
  select coalesce(v_s.docente_pago_id, docente_id) into v_doc from public.salones where id = v_s.salon_id;
  if p_entrada is null then
    delete from public.docente_marcas where sesion_id = p_sesion;
    return;
  end if;
  if p_salida is not null and p_salida < p_entrada then raise exception 'La salida no puede ser antes que la entrada'; end if;
  if v_doc is null and not exists (select 1 from public.docente_marcas where sesion_id = p_sesion) then raise exception 'El salón no tiene docente asignado'; end if;
  insert into public.docente_marcas (sesion_id, docente_id, entrada, salida, ajustada, nota)
  values (p_sesion, coalesce(v_doc, (select docente_id from public.docente_marcas where sesion_id = p_sesion)), p_entrada, p_salida, true, nullif(btrim(coalesce(p_nota, '')), ''))
  on conflict (sesion_id) do update set entrada = excluded.entrada, salida = excluded.salida, ajustada = true, nota = excluded.nota, updated_at = now();
end $$;

revoke execute on function public.marcar_clases_dictadas(uuid, uuid[], text), public.ajustar_marca(uuid, timestamptz, timestamptz, text) from public, anon;
grant execute on function public.marcar_clases_dictadas(uuid, uuid[], text), public.ajustar_marca(uuid, timestamptz, timestamptz, text) to authenticated;

commit;
