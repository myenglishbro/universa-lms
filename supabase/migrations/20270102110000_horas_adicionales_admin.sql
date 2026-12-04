-- UNIVERSA · Horas adicionales: administración también las registra (entran aprobadas) y se agrega Conversation Club.
--
-- Repetible (idempotente). Requiere 20270102100000_horas_adicionales.sql. Aplicar con `supabase db query --remote --yes --file` (nunca db push).
-- Si se repite 20270102100000, volver a aplicar este después.

begin;

insert into public.tipos_adicionales (codigo, nombre, precio_hora, max_minutos, orden) values
  ('conversation_club', 'Conversation Club', 13.00, 480, 5)
on conflict (codigo) do nothing;

-- La clase modelo dura 30 minutos (S/ 6.50), igual que la de presentación.
update public.tipos_adicionales set max_minutos = 30 where codigo = 'modelo';

-- Validaciones y alta comunes al docente y a administración. Interna: no se concede a nadie.
create or replace function public.adicional_insertar(p_docente uuid, p_tipo uuid, p_fecha date, p_hora time, p_minutos integer, p_descripcion text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_t public.tipos_adicionales;
  v_desc text := btrim(coalesce(p_descripcion, ''));
  v_ahora timestamp := now() at time zone 'America/Lima';
  v_ini timestamp := p_fecha + p_hora;
  v_fin timestamp;
  v_id uuid;
begin
  select * into v_t from public.tipos_adicionales where id = p_tipo;
  if not found or p_fecha is null or p_hora is null or p_minutos is null then raise exception 'Complete the activity, date, start time and minutes'; end if;
  if p_minutos < 5 or p_minutos > v_t.max_minutos then raise exception '% allows from 5 to % minutes', v_t.nombre, v_t.max_minutos; end if;
  if length(v_desc) < 3 or length(v_desc) > 300 then raise exception 'Describe the work done (3 to 300 characters)'; end if;
  v_fin := v_ini + make_interval(mins => p_minutos);
  if v_fin > v_ahora then raise exception 'Only time already worked can be added'; end if;
  if v_fin::date <> p_fecha then raise exception 'The activity must end on the same day'; end if;
  -- Un candado por docente: dos envíos a la vez no pueden registrar el mismo horario.
  perform pg_advisory_xact_lock(hashtextextended(p_docente::text, 0));
  if exists (select 1 from public.horas_adicionales h where h.docente_id = p_docente and h.fecha = p_fecha and h.estado <> 'rechazada'
               and v_ini < h.fecha + h.hora_inicio + make_interval(mins => h.minutos) and v_fin > h.fecha + h.hora_inicio) then
    raise exception 'There are already additional hours that overlap with this time';
  end if;
  if exists (select 1 from public.salon_sesiones s join public.salones sa on sa.id = s.salon_id
              left join public.docente_marcas m on m.sesion_id = s.id
             where coalesce(m.docente_id, sa.docente_id) = p_docente and s.fecha = p_fecha and s.estado <> 'cancelada'
               and v_ini < s.fecha + s.hora_fin and v_fin > s.fecha + s.hora_inicio)
     or exists (select 1 from public.paquete_clases pc join public.paquetes_horas p on p.id = pc.paquete_id
             where p.salon_id is null and not p.anulado and coalesce(pc.docente_id, p.docente_id) = p_docente and pc.fecha = p_fecha and pc.estado <> 'cancelada'
               and v_ini < pc.fecha + pc.hora_fin and v_fin > pc.fecha + pc.hora_inicio) then
    raise exception 'This time overlaps with a class of the teacher, which is already counted';
  end if;
  insert into public.horas_adicionales (docente_id, tipo_id, fecha, hora_inicio, minutos, descripcion)
  values (p_docente, p_tipo, p_fecha, p_hora, p_minutos, v_desc) returning id into v_id;
  return v_id;
end $$;

-- Docente: queda pendiente; límite de 45 días.
create or replace function public.registrar_hora_adicional(p_tipo uuid, p_fecha date, p_hora time, p_minutos integer, p_descripcion text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid := public.docente_actual();
begin
  if v_doc is null then raise exception 'Only an active teacher can add hours' using errcode = '42501'; end if;
  if p_fecha < public.hoy_lima() - 45 then raise exception 'Hours older than 45 days cannot be added: write to administration'; end if;
  return public.adicional_insertar(v_doc, p_tipo, p_fecha, p_hora, p_minutos, p_descripcion);
end $$;

-- Administración: registra las horas de un docente y quedan aprobadas (si ese periodo ya está pagado, pasan al siguiente).
create or replace function public.agregar_hora_adicional_admin(p_docente uuid, p_tipo uuid, p_fecha date, p_hora time, p_minutos integer, p_descripcion text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not (select public.es_admin()) then raise exception 'Solo administración puede registrar horas de un docente' using errcode = '42501'; end if;
  if not exists (select 1 from public.docentes where id = p_docente) then raise exception 'Elige un docente'; end if;
  v_id := public.adicional_insertar(p_docente, p_tipo, p_fecha, p_hora, p_minutos, p_descripcion);
  perform public.revisar_hora_adicional(v_id, 'aprobada');
  return v_id;
end $$;

create or replace function public.tipos_adicionales_lista() returns table (id uuid, nombre text, precio_hora numeric, max_minutos integer)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not (select public.ve_personas()) then raise exception 'No tienes acceso a las tarifas' using errcode = '42501'; end if;
  return query select t.id, t.nombre, t.precio_hora, t.max_minutos from public.tipos_adicionales t order by t.orden;
end $$;

revoke execute on function public.adicional_insertar(uuid, uuid, date, time, integer, text) from public, anon, authenticated;
revoke execute on function public.registrar_hora_adicional(uuid, date, time, integer, text), public.agregar_hora_adicional_admin(uuid, uuid, date, time, integer, text), public.tipos_adicionales_lista() from public, anon;
grant execute on function public.registrar_hora_adicional(uuid, date, time, integer, text), public.agregar_hora_adicional_admin(uuid, uuid, date, time, integer, text), public.tipos_adicionales_lista() to authenticated;

commit;
