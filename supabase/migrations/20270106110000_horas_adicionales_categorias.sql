-- UNIVERSA · Horas adicionales: administración crea nuevas categorías (reunión de trabajo, etc.) con su tarifa por hora.
--
-- Repetible. Requiere 20270102100000. Aplicar con `supabase db query --remote --yes --file` (nunca db push).

begin;

create or replace function public.crear_tipo_adicional(p_nombre text, p_precio numeric) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_nombre text := btrim(coalesce(p_nombre, ''));
  v_id uuid;
begin
  if not (select public.es_admin()) then raise exception 'Solo administración puede crear categorías' using errcode = '42501'; end if;
  if length(v_nombre) < 3 or length(v_nombre) > 60 then raise exception 'The category name needs 3 to 60 characters'; end if;
  if p_precio is null or p_precio < 0 or p_precio > 999 then raise exception 'Write a rate per hour from 0 to 999'; end if;
  -- Candado: dos altas a la vez no pueden repetir el nombre.
  perform pg_advisory_xact_lock(hashtextextended('tipos_adicionales', 0));
  if exists (select 1 from public.tipos_adicionales t where lower(t.nombre) = lower(v_nombre)) then
    raise exception 'That category already exists';
  end if;
  insert into public.tipos_adicionales (codigo, nombre, precio_hora, orden)
  values ('cat_' || gen_random_uuid(), v_nombre, p_precio, (select coalesce(max(t.orden), 0) + 1 from public.tipos_adicionales t))
  returning id into v_id;
  return v_id;
end $$;

revoke execute on function public.crear_tipo_adicional(text, numeric) from public, anon;
grant execute on function public.crear_tipo_adicional(text, numeric) to authenticated;

commit;
