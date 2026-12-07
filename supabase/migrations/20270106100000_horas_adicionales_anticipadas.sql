-- UNIVERSA · Horas adicionales con anticipación (solo administración).
--
--  * Administración puede registrar una actividad que aún no termina: queda pendiente.
--  * Nadie puede aprobarla antes de que termine (hora de Lima). Los docentes siguen registrando solo lo ya trabajado.
--
-- Repetible. Requiere 20270103100000. Aplicar con `supabase db query --remote --yes --file` (nunca db push).
-- Si se repite 20270102110000, volver a aplicar 20270103100000 y después este.

begin;

-- Se edita la definición vigente (20270103100000 la modificó): no se vuelve a escribir entera.
do $do$
declare v_def text;
begin
  select pg_catalog.pg_get_functiondef(p.oid) into v_def from pg_catalog.pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname = 'adicional_insertar';
  if position('v_fin > v_ahora and not' in v_def) = 0 then
    if position('if v_fin > v_ahora then' in v_def) = 0 then raise exception 'No se pudo actualizar adicional_insertar'; end if;
    execute replace(v_def, 'if v_fin > v_ahora then', 'if v_fin > v_ahora and not (select public.es_admin()) then');
  end if;
end $do$;

-- Lo ya trabajado entra aprobado, como antes; lo que aún no termina queda pendiente.
create or replace function public.agregar_hora_adicional_admin(p_docente uuid, p_tipo uuid, p_fecha date, p_hora time, p_minutos integer, p_descripcion text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not (select public.es_admin()) then raise exception 'Solo administración puede registrar horas de un docente' using errcode = '42501'; end if;
  if not exists (select 1 from public.docentes where id = p_docente) then raise exception 'Elige un docente'; end if;
  v_id := public.adicional_insertar(p_docente, p_tipo, p_fecha, p_hora, p_minutos, p_descripcion);
  if p_fecha + p_hora + make_interval(mins => p_minutos) <= now() at time zone 'America/Lima' then
    perform public.revisar_hora_adicional(v_id, 'aprobada');
  end if;
  return v_id;
end $$;

create or replace function public.adicional_aprobar_terminada() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.estado = 'aprobada' and new.fecha + new.hora_inicio + make_interval(mins => new.minutos) > now() at time zone 'America/Lima' then
    raise exception 'This activity has not finished yet: approve it after it ends';
  end if;
  return new;
end $$;
drop trigger if exists horas_adicionales_aprobar_terminada on public.horas_adicionales;
create trigger horas_adicionales_aprobar_terminada before insert or update of estado on public.horas_adicionales
  for each row execute function public.adicional_aprobar_terminada();

revoke execute on function public.adicional_aprobar_terminada() from public, anon, authenticated;

commit;
