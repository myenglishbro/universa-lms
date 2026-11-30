-- UNIVERSA · Consultas de docentes en el Task Board (sin pasar por WhatsApp).
--
--  * El docente crea su consulta desde el portal (Teacher > Support). Se guarda como un ticket normal con origen = 'docente', así el
--    equipo la gestiona en el Task Board sin copiar y pegar.
--  * El docente solo ve SUS consultas y únicamente los mensajes marcados como visibles para él (ticket_comentarios.visible_docente).
--    Los comentarios internos del equipo siguen siendo internos. Todo pasa por funciones SECURITY DEFINER: el docente no tiene SELECT
--    sobre ninguna tabla de tickets, y nunca ve correos ni nombres del personal (solo «You» / «Support»).
--  * Cuando el equipo responde al docente se enciende tickets.docente_aviso (respuesta sin leer); al abrir la consulta se apaga.
--  * Si el docente escribe de nuevo en una consulta ya resuelta, se reabre (pendiente). Al personal le llega una notificación.
--  * ticket_comentar recibe p_visible_docente (por defecto false: nada cambia para los tickets internos).
--
-- Repetible. Requiere 20261223140000_task_board_area.sql y 20261123100000_banco_ejercicios.sql. Una sola transacción.
-- Aplicar con `supabase db query --remote --yes --file` (nunca db push).

begin;

alter table public.tickets add column if not exists origen text not null default 'interno';
alter table public.tickets drop constraint if exists tickets_origen_check;
alter table public.tickets add constraint tickets_origen_check check (origen in ('interno', 'docente'));
alter table public.tickets add column if not exists docente_id uuid references public.docentes(id) on delete set null;
alter table public.tickets add column if not exists docente_user_id uuid references auth.users(id) on delete set null;
alter table public.tickets add column if not exists docente_nombre text;
alter table public.tickets add column if not exists docente_aviso boolean not null default false;
create index if not exists tickets_docente_idx on public.tickets (docente_id, updated_at desc) where docente_id is not null;

alter table public.ticket_comentarios add column if not exists visible_docente boolean not null default false;

alter table public.ticket_notificaciones drop constraint if exists ticket_notificaciones_tipo_check;
alter table public.ticket_notificaciones add constraint ticket_notificaciones_tipo_check
  check (tipo in ('asignado', 'reasignado', 'consulta_docente', 'respuesta_docente'));

-- ============================================================
-- Personal: comentar (opcionalmente visible para el docente)
-- ============================================================
drop function if exists public.ticket_comentar(uuid, text);
create or replace function public.ticket_comentar(p_id uuid, p_texto text, p_visible_docente boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v public.tickets; v_visible boolean;
begin
  perform public.ticket_exigir_personal();
  select * into v from public.tickets where id = p_id for update;
  if not found then raise exception 'El ticket no existe'; end if;
  if v.archivado then raise exception 'El ticket está archivado: restáuralo para comentar'; end if;
  if btrim(coalesce(p_texto, '')) = '' then raise exception 'Escribe un comentario'; end if;
  v_visible := coalesce(p_visible_docente, false) and v.origen = 'docente';
  insert into public.ticket_comentarios (ticket_id, autor_id, texto, visible_docente) values (p_id, v_uid, btrim(p_texto), v_visible);
  insert into public.ticket_historial (ticket_id, usuario_id, accion) values (p_id, v_uid, case when v_visible then 'respondió al docente' else 'comentó' end);
  update public.tickets set n_comentarios = n_comentarios + 1, updated_at = now(), docente_aviso = docente_aviso or v_visible where id = p_id;
end $$;

revoke execute on function public.ticket_comentar(uuid, text, boolean) from public, anon;
grant execute on function public.ticket_comentar(uuid, text, boolean) to authenticated;

-- ============================================================
-- Docente: sus consultas
-- ============================================================
create or replace function public.consulta_exigir_docente() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_doc uuid := public.docente_actual();
begin
  if (select auth.uid()) is null or v_doc is null then
    raise exception 'No tienes permisos para realizar esta acción' using errcode = '42501';
  end if;
  return v_doc;
end $$;

-- Crea la consulta. p_categoria: clases | horario | pagos | plataforma | otro (decide el área del ticket).
create or replace function public.consulta_docente_crear(p_titulo text, p_descripcion text, p_categoria text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid()); v_doc uuid := public.consulta_exigir_docente(); v_nombre text; t public.tickets; v_area text;
  v_titulo text := btrim(coalesce(p_titulo, '')); v_desc text := btrim(coalesce(p_descripcion, ''));
begin
  if v_titulo = '' then raise exception 'Escribe un título para tu consulta'; end if;
  if length(v_titulo) > 200 then raise exception 'El título es demasiado largo'; end if;
  if v_desc = '' then raise exception 'Cuéntanos tu consulta con un poco de detalle'; end if;
  if length(v_desc) > 5000 then raise exception 'La descripción es demasiado larga'; end if;
  v_area := case coalesce(p_categoria, 'otro')
    when 'clases' then 'academica' when 'horario' then 'administracion' when 'pagos' then 'finanzas'
    when 'plataforma' then 'tecnologia' when 'otro' then 'soporte'
    else null end;
  if v_area is null then raise exception 'La categoría no es válida'; end if;
  -- Frena el abuso: como máximo 10 consultas por hora por docente.
  if (select count(*) from public.tickets where docente_id = v_doc and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Has enviado muchas consultas seguidas. Inténtalo de nuevo en un rato.';
  end if;
  select nombre into v_nombre from public.docentes where id = v_doc;
  insert into public.tickets (titulo, descripcion, tipo, prioridad, area, creado_por, origen, docente_id, docente_user_id, docente_nombre)
  values (v_titulo, v_desc, 'solicitud', 'media', v_area, v_uid, 'docente', v_doc, v_uid, v_nombre)
  returning * into t;
  insert into public.ticket_historial (ticket_id, usuario_id, accion) values (t.id, v_uid, 'creó');
  insert into public.ticket_notificaciones (user_id, ticket_id, tipo, mensaje, creado_por)
  select p.user_id, t.id, 'consulta_docente', 'Consulta de ' || coalesce(v_nombre, 'un docente') || ' (' || t.codigo || '): ' || t.titulo, v_uid
    from public.perfiles p where p.activo and p.rol in ('admin', 'comercial', 'rrhh');
  return t.id;
end $$;

create or replace function public.consultas_docente_mias()
returns table (id uuid, codigo text, titulo text, descripcion text, estado text, area text, created_at timestamptz, updated_at timestamptz, con_aviso boolean, n_mensajes integer)
language plpgsql stable security definer set search_path = '' as $$
declare v_doc uuid := public.consulta_exigir_docente();
begin
  return query
    select t.id, t.codigo, t.titulo, t.descripcion, t.estado, t.area, t.created_at, t.updated_at, t.docente_aviso,
           (select count(*)::integer from public.ticket_comentarios c where c.ticket_id = t.id and c.visible_docente)
      from public.tickets t
     where t.docente_id = v_doc and t.origen = 'docente' and not t.archivado
     order by t.docente_aviso desc, t.updated_at desc
     limit 200;
end $$;

-- Mensajes visibles de una consulta mía. Abrirla apaga el aviso de «respuesta sin leer».
create or replace function public.consulta_docente_mensajes(p_id uuid)
returns table (id uuid, del_docente boolean, texto text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid := public.consulta_exigir_docente(); v public.tickets;
begin
  select * into v from public.tickets where tickets.id = p_id and docente_id = v_doc and origen = 'docente';
  if not found then raise exception 'La consulta no existe'; end if;
  if v.docente_aviso then update public.tickets set docente_aviso = false where tickets.id = p_id; end if;
  return query
    select c.id, (c.autor_id is not distinct from v.docente_user_id), c.texto, c.created_at
      from public.ticket_comentarios c where c.ticket_id = p_id and c.visible_docente order by c.created_at;
end $$;

create or replace function public.consulta_docente_comentar(p_id uuid, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_doc uuid := public.consulta_exigir_docente(); v public.tickets; v_txt text := btrim(coalesce(p_texto, ''));
begin
  if v_txt = '' then raise exception 'Escribe tu mensaje'; end if;
  if length(v_txt) > 2000 then raise exception 'El mensaje es demasiado largo'; end if;
  select * into v from public.tickets where id = p_id and docente_id = v_doc and origen = 'docente' for update;
  if not found then raise exception 'La consulta no existe'; end if;
  if v.archivado then raise exception 'Esta consulta ya fue archivada: crea una nueva'; end if;
  insert into public.ticket_comentarios (ticket_id, autor_id, texto, visible_docente) values (p_id, v_uid, v_txt, true);
  insert into public.ticket_historial (ticket_id, usuario_id, accion) values (p_id, v_uid, 'comentó');
  if v.estado = 'realizado' then
    insert into public.ticket_historial (ticket_id, usuario_id, accion, campo, valor_anterior, valor_nuevo) values (p_id, v_uid, 'cambió', 'estado', 'realizado', 'pendiente');
  end if;
  update public.tickets set n_comentarios = n_comentarios + 1, updated_at = now(),
         estado = case when estado = 'realizado' then 'pendiente' else estado end,
         completado_at = case when estado = 'realizado' then null else completado_at end
   where id = p_id;
  insert into public.ticket_notificaciones (user_id, ticket_id, tipo, mensaje, creado_por)
  select p.user_id, p_id, 'respuesta_docente', coalesce(v.docente_nombre, 'El docente') || ' respondió en ' || v.codigo || ': ' || v.titulo, v_uid
    from public.perfiles p
   where p.activo and p.rol in ('admin', 'comercial', 'rrhh')
     and (cardinality(v.responsables) = 0 or p.user_id = any (v.responsables));
end $$;

-- Cuántas consultas tienen respuesta sin leer (para el punto del menú).
create or replace function public.consultas_docente_sin_leer() returns integer
language plpgsql stable security definer set search_path = '' as $$
declare v_doc uuid := public.consulta_exigir_docente();
begin
  return (select count(*)::integer from public.tickets where docente_id = v_doc and origen = 'docente' and docente_aviso and not archivado);
end $$;

revoke execute on function public.consulta_exigir_docente() from public, anon, authenticated;
revoke execute on function public.consulta_docente_crear(text, text, text), public.consultas_docente_mias(), public.consulta_docente_mensajes(uuid),
  public.consulta_docente_comentar(uuid, text), public.consultas_docente_sin_leer() from public, anon;
grant execute on function public.consulta_docente_crear(text, text, text), public.consultas_docente_mias(), public.consulta_docente_mensajes(uuid),
  public.consulta_docente_comentar(uuid, text), public.consultas_docente_sin_leer() to authenticated;

commit;
