-- UNIVERSA · Un paquete con salón descuenta horas SOLO desde el calendario del salón.
-- Error corregido: la misma clase se registraba en el calendario (asistencia) y en las clases del paquete (paquete_clases), y descontaba dos veces.
-- Ahora, si el paquete tiene salón, no se pueden programar clases de paquete nuevas ni marcarlas como dictadas o canceladas con cargo.
-- Los paquetes sin salón siguen igual. Repetible. Aplicar con `supabase db query --remote --yes --file` (nunca db push).

create or replace function public.paquete_con_salon_solo_calendario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.paquetes_horas where id = new.paquete_id and salon_id is not null)
     and (tg_op = 'INSERT' or (new.estado is distinct from old.estado and (new.estado = 'dictada' or new.cancelacion = 'tardia'))) then
    raise exception 'Este paquete tiene salón: programa y registra las clases en el calendario del salón (así las horas no se descuentan dos veces)';
  end if;
  return new;
end $$;
revoke all on function public.paquete_con_salon_solo_calendario() from public, anon, authenticated;

drop trigger if exists paquete_clases_solo_calendario on public.paquete_clases;
create trigger paquete_clases_solo_calendario before insert or update of estado on public.paquete_clases
  for each row execute function public.paquete_con_salon_solo_calendario();
