-- UNIVERSA · ¿El salón es privado (de un paquete de horas)?
-- El Course Advance estándar es grupal: un salón privado no debe usarlo. Los docentes no pueden leer paquetes_horas,
-- así que la respuesta sale de esta función (solo devuelve verdadero/falso, no datos del paquete). Repetible.
create or replace function public.salon_es_privado(p_salon uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.paquetes_horas p where p.salon_id = p_salon and not p.anulado)
$$;
revoke all on function public.salon_es_privado(uuid) from public, anon;
grant execute on function public.salon_es_privado(uuid) to authenticated;
