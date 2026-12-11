-- Administración puede borrar una hora adicional registrada por error (repetible; se aplica a mano en el SQL Editor).
-- No se puede borrar si ya fue aprobada dentro de un periodo pagado: ahí hay que reabrir el periodo primero.
create or replace function public.admin_eliminar_hora_adicional(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_h public.horas_adicionales;
begin
  if not (select public.es_admin()) then raise exception 'Solo administración puede borrar horas adicionales' using errcode = '42501'; end if;
  select * into v_h from public.horas_adicionales where id = p_id for update;
  if not found then raise exception 'El registro no existe'; end if;
  if v_h.estado = 'aprobada' and public.periodo_pagado(v_h.docente_id, v_h.fecha_pago) then
    raise exception 'Estas horas ya se pagaron: reabre el periodo para borrarlas';
  end if;
  delete from public.horas_adicionales where id = p_id;
end $$;

revoke execute on function public.admin_eliminar_hora_adicional(uuid) from public, anon;
grant execute on function public.admin_eliminar_hora_adicional(uuid) to authenticated;
