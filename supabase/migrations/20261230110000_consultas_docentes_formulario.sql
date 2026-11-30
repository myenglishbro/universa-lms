-- UNIVERSA · Consultas de docentes: el docente clasifica su ticket igual que administración (área, tipo, prioridad, fecha límite y responsable).
--
--  * consulta_docente_crear recibe p_area, p_tipo, p_prioridad y p_fecha_limite en lugar de la categoría simple.
--  * El docente puede elegir a quién va dirigida (p_responsables). La lista (consulta_docente_personal) solo da un nombre corto, nunca el correo.
--    Con responsables elegidos, solo ellos reciben el aviso; sin responsables, avisa a todo el personal activo.
--  * Sigue siendo seguro: valores validados contra las mismas listas del Task Board; el equipo puede corregir cualquiera desde el ticket.
--
-- Repetible. Requiere 20261230100000_consultas_docentes.sql. Aplicar con `supabase db query --remote --yes --file` (nunca db push).

begin;

drop function if exists public.consulta_docente_crear(text, text, text);

-- Personal activo que el docente puede elegir. Solo nombre corto (la parte del correo antes de la @), sin correo ni rol.
create or replace function public.consulta_docente_personal() returns table (user_id uuid, nombre text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.consulta_exigir_docente();
  return query
    select p.user_id, initcap(replace(replace(split_part(u.email::text, '@', 1), '.', ' '), '_', ' '))
      from public.perfiles p join auth.users u on u.id = p.user_id
     where p.activo and p.rol in ('admin', 'comercial', 'rrhh')
     order by 2;
end $$;
revoke execute on function public.consulta_docente_personal() from public, anon;
grant execute on function public.consulta_docente_personal() to authenticated;
create or replace function public.consulta_docente_crear(p_titulo text, p_descripcion text, p_area text, p_tipo text, p_prioridad text, p_fecha_limite date default null, p_responsables uuid[] default '{}')
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid()); v_doc uuid := public.consulta_exigir_docente(); v_nombre text; t public.tickets;
  v_titulo text := btrim(coalesce(p_titulo, '')); v_desc text := btrim(coalesce(p_descripcion, ''));
  v_area text := nullif(btrim(coalesce(p_area, '')), '');
  v_tipo text := coalesce(nullif(btrim(coalesce(p_tipo, '')), ''), 'solicitud');
  v_prio text := coalesce(nullif(btrim(coalesce(p_prioridad, '')), ''), 'media'); v_resp uuid[];
begin
  if v_titulo = '' then raise exception 'Escribe un título para tu consulta'; end if;
  if length(v_titulo) > 200 then raise exception 'El título es demasiado largo'; end if;
  if v_desc = '' then raise exception 'Cuéntanos tu consulta con un poco de detalle'; end if;
  if length(v_desc) > 5000 then raise exception 'La descripción es demasiado larga'; end if;
  if v_area is null or v_area not in ('academica', 'administracion', 'finanzas', 'admisiones', 'soporte', 'tecnologia', 'direccion') then
    raise exception 'Elige el área de tu consulta';
  end if;
  if v_tipo not in ('tarea', 'solicitud', 'incidencia', 'informe') then raise exception 'El tipo no es válido'; end if;
  if v_prio not in ('baja', 'media', 'alta', 'urgente') then raise exception 'La prioridad no es válida'; end if;
  v_resp := public.ticket_normalizar_responsables(p_responsables);
  if cardinality(v_resp) > 5 then raise exception 'Elige hasta 5 personas'; end if;
  -- Frena el abuso: como máximo 10 consultas por hora por docente.
  if (select count(*) from public.tickets where docente_id = v_doc and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Has enviado muchas consultas seguidas. Inténtalo de nuevo en un rato.';
  end if;
  select nombre into v_nombre from public.docentes where id = v_doc;
  insert into public.tickets (titulo, descripcion, tipo, prioridad, area, fecha_limite, responsable_id, responsables, creado_por, origen, docente_id, docente_user_id, docente_nombre)
  values (v_titulo, v_desc, v_tipo, v_prio, v_area, p_fecha_limite, v_resp[1], v_resp, v_uid, 'docente', v_doc, v_uid, v_nombre)
  returning * into t;
  insert into public.ticket_historial (ticket_id, usuario_id, accion) values (t.id, v_uid, 'creó');
  insert into public.ticket_notificaciones (user_id, ticket_id, tipo, mensaje, creado_por)
  select p.user_id, t.id, 'consulta_docente', 'Consulta de ' || coalesce(v_nombre, 'un docente') || ' (' || t.codigo || '): ' || t.titulo, v_uid
    from public.perfiles p where p.activo and p.rol in ('admin', 'comercial', 'rrhh') and (cardinality(v_resp) = 0 or p.user_id = any (v_resp));
  return t.id;
end $$;

revoke execute on function public.consulta_docente_crear(text, text, text, text, text, date, uuid[]) from public, anon;
grant execute on function public.consulta_docente_crear(text, text, text, text, text, date, uuid[]) to authenticated;

commit;
