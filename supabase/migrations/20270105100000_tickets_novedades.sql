-- UNIVERSA · Task Board: que ningún ticket se pase (avisos de comentarios y cambios de estado, y «visto por última vez»).
--
--  * Avisos nuevos en ticket_notificaciones: 'comentario' (alguien comentó) y 'estado' (alguien cambió el estado).
--    Les llegan al creador, a los responsables y a quienes ya comentaron en el ticket (solo personal activo), nunca a quien hizo la acción.
--    Los docentes no reciben avisos aquí (siguen con su propio aviso de respuesta).
--  * ticket_vistos: cuándo vio cada persona cada ticket por última vez. ticket_marcar_visto la actualiza; ticket_novedades devuelve, solo para
--    los tickets donde la persona participa, los comentarios de otros sin leer y los tickets asignados que aún no abrió.
--    Al aplicar esta migración se siembra «visto = ahora» para el personal activo y los tickets existentes: nada antiguo aparece como nuevo.
--  * ticket_comentar y ticket_actualizar siguen igual y además generan los avisos y dejan visto el ticket a quien actúa.
--  * Urgencia con criterio: un ticket urgente exige un motivo (tickets.motivo_urgencia) y cada persona puede tener como máximo 3 urgentes
--    abiertos creados por ella; un administrador puede superar el tope al confirmar. Quien recibe el ticket puede bajar la urgencia con una nota
--    y el creador recibe un aviso ('prioridad'). Marcar un ticket como urgente avisa a sus responsables.
--  * Seguimiento: tickets.proximo_paso (una línea: qué sigue y para cuándo) y ticket_pedir_novedades (avisa a los responsables, máximo una vez al día
--    por ticket y persona; aviso 'pedido').
--
--  * Equipos: cada área (Academic, Finance…) es un equipo con cuentas integrantes (ticket_equipo_miembros) y, opcionalmente, los nombres de las
--    personas detrás de una cuenta compartida (ticket_equipos.personas, p. ej. «Geraldine», «Yoland»). Un ticket se asigna a UN equipo (tickets.equipo)
--    en vez de etiquetar a varias personas: les aparece como suyo y les llegan los avisos a todas las cuentas integrantes. «Tomado por»
--    (tickets.tomado_por) indica cuál de esas personas lo lleva. Solo un administrador arma los equipos (ticket_equipo_guardar).
--
-- Repetible. Requiere 20261230100000_consultas_docentes.sql y 20261223140000_task_board_area.sql. Una sola transacción.
-- Aplicar con `supabase db query --remote --yes --file` (nunca db push).

begin;

alter table public.ticket_notificaciones drop constraint if exists ticket_notificaciones_tipo_check;
alter table public.ticket_notificaciones add constraint ticket_notificaciones_tipo_check
  check (tipo in ('asignado', 'reasignado', 'consulta_docente', 'respuesta_docente', 'comentario', 'estado', 'prioridad', 'pedido'));

alter table public.tickets add column if not exists motivo_urgencia text;
alter table public.tickets add column if not exists proximo_paso text;
alter table public.tickets add column if not exists equipo text;
alter table public.tickets add column if not exists tomado_por text;
alter table public.tickets drop constraint if exists tickets_equipo_check;
alter table public.tickets add constraint tickets_equipo_check
  check (equipo is null or equipo in ('academica', 'administracion', 'finanzas', 'admisiones', 'soporte', 'tecnologia', 'direccion'));
create index if not exists tickets_equipo_idx on public.tickets (equipo) where equipo is not null;

-- Equipos = las áreas del Task Board. `personas`: nombres de quienes están detrás de la(s) cuenta(s) del equipo (para cuentas compartidas).
create table if not exists public.ticket_equipos (
  area text primary key check (area in ('academica', 'administracion', 'finanzas', 'admisiones', 'soporte', 'tecnologia', 'direccion')),
  personas text[] not null default '{}'
);
create table if not exists public.ticket_equipo_miembros (
  area text not null references public.ticket_equipos(area) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (area, user_id)
);
create index if not exists ticket_equipo_miembros_user_idx on public.ticket_equipo_miembros (user_id);
alter table public.ticket_equipos enable row level security;
alter table public.ticket_equipo_miembros enable row level security;
revoke all on public.ticket_equipos, public.ticket_equipo_miembros from anon, authenticated;
grant select on public.ticket_equipos, public.ticket_equipo_miembros to authenticated;
drop policy if exists "personal ve equipos" on public.ticket_equipos;
create policy "personal ve equipos" on public.ticket_equipos for select to authenticated using ((select public.tiene_perfil()));
drop policy if exists "personal ve integrantes" on public.ticket_equipo_miembros;
create policy "personal ve integrantes" on public.ticket_equipo_miembros for select to authenticated using ((select public.tiene_perfil()));

-- Cuentas activas integrantes de un equipo (vacío si no hay equipo).
create or replace function public.ticket_equipo_miembros_de(p_area text) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.user_id), '{}'::uuid[])
    from public.ticket_equipo_miembros m join public.perfiles p on p.user_id = m.user_id
   where m.area = p_area and p.activo and p.rol in ('admin', 'comercial', 'rrhh')
$$;
revoke execute on function public.ticket_equipo_miembros_de(text) from public, anon, authenticated;

-- Los 7 equipos con sus nombres de personas y cuentas integrantes (para elegir equipo y para la pantalla de administración).
create or replace function public.ticket_equipos_listar() returns table (area text, personas text[], miembros uuid[])
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.ticket_exigir_personal();
  return query
    select a.area, coalesce(e.personas, '{}'::text[]), coalesce((select array_agg(m.user_id) from public.ticket_equipo_miembros m where m.area = a.area), '{}'::uuid[])
      from unnest(array['academica', 'administracion', 'finanzas', 'admisiones', 'soporte', 'tecnologia', 'direccion']) as a(area)
      left join public.ticket_equipos e on e.area = a.area;
end $$;

-- Solo un administrador arma los equipos: sus cuentas integrantes y los nombres de las personas detrás de ellas.
create or replace function public.ticket_equipo_guardar(p_area text, p_personas text[], p_miembros uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_personas text[]; v_u uuid; v_miembros uuid[];
begin
  perform public.ticket_exigir_personal();
  if not exists (select 1 from public.perfiles where user_id = v_uid and activo and rol = 'admin') then
    raise exception 'Solo un administrador puede armar los equipos' using errcode = '42501';
  end if;
  if p_area is null or p_area not in ('academica', 'administracion', 'finanzas', 'admisiones', 'soporte', 'tecnologia', 'direccion') then
    raise exception 'El equipo no es válido';
  end if;
  v_personas := array(select x from (select btrim(e) as x, min(o) as o from unnest(coalesce(p_personas, '{}'::text[])) with ordinality t(e, o) where btrim(e) <> '' group by btrim(e)) s order by o);
  if cardinality(v_personas) > 8 then raise exception 'Un equipo admite hasta 8 nombres'; end if;
  if exists (select 1 from unnest(v_personas) x where length(x) > 40) then raise exception 'Cada nombre admite hasta 40 caracteres'; end if;
  v_miembros := array(select distinct x from unnest(coalesce(p_miembros, '{}'::uuid[])) x where x is not null);
  foreach v_u in array v_miembros loop
    if not exists (select 1 from public.ticket_equipo_miembros where area = p_area and user_id = v_u) then perform public.ticket_validar_responsable(v_u); end if;
  end loop;
  insert into public.ticket_equipos (area, personas) values (p_area, v_personas)
  on conflict (area) do update set personas = excluded.personas;
  delete from public.ticket_equipo_miembros where area = p_area and not (user_id = any (v_miembros));
  insert into public.ticket_equipo_miembros (area, user_id) select p_area, x from unnest(v_miembros) x on conflict do nothing;
end $$;

alter table public.tickets drop constraint if exists tickets_motivo_urgencia_largo;
alter table public.tickets add constraint tickets_motivo_urgencia_largo check (motivo_urgencia is null or length(motivo_urgencia) <= 300);
alter table public.tickets drop constraint if exists tickets_proximo_paso_largo;
alter table public.tickets add constraint tickets_proximo_paso_largo check (proximo_paso is null or length(proximo_paso) <= 200);

-- Reglas de urgencia: motivo obligatorio y tope de 3 urgentes abiertos por creador (un administrador puede superarlo al confirmar).
create or replace function public.ticket_validar_urgencia(p_creador uuid, p_actor uuid, p_excluir uuid, p_motivo text) returns void
language plpgsql stable security definer set search_path = '' as $$
declare v_admin boolean;
begin
  if length(btrim(coalesce(p_motivo, ''))) < 5 then
    raise exception 'Un ticket urgente necesita un motivo: explica qué clase o estudiantes se afectan hoy';
  end if;
  select exists (select 1 from public.perfiles where user_id = p_actor and activo and rol = 'admin') into v_admin;
  if not v_admin and (select count(*) from public.tickets t
                       where t.creado_por = p_creador and t.prioridad = 'urgente' and t.estado <> 'realizado' and not t.archivado
                         and t.origen = 'interno' and t.id is distinct from p_excluir) >= 3 then
    raise exception 'Ya tienes 3 tickets urgentes abiertos. Cierra uno o pide a un administrador que lo confirme';
  end if;
end $$;
revoke execute on function public.ticket_validar_urgencia(uuid, uuid, uuid, text) from public, anon, authenticated;

-- ============================================================
-- Visto por última vez
-- ============================================================
create table if not exists public.ticket_vistos (
  user_id uuid not null references auth.users(id) on delete cascade,
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  visto_at timestamptz not null default now(),
  primary key (user_id, ticket_id)
);
create index if not exists ticket_vistos_ticket_idx on public.ticket_vistos (ticket_id);

alter table public.ticket_vistos enable row level security;
revoke all on public.ticket_vistos from anon, authenticated;
grant select on public.ticket_vistos to authenticated;
drop policy if exists "ver mis vistos" on public.ticket_vistos;
create policy "ver mis vistos" on public.ticket_vistos for select to authenticated using (user_id = (select auth.uid()));

-- Siembra única: lo que ya existe cuenta como visto (solo si la tabla estaba vacía, para que sea repetible sin borrar avances).
insert into public.ticket_vistos (user_id, ticket_id, visto_at)
select p.user_id, t.id, now()
  from public.perfiles p cross join public.tickets t
 where p.activo and p.rol in ('admin', 'comercial', 'rrhh')
   and not exists (select 1 from public.ticket_vistos)
on conflict do nothing;

create or replace function public.ticket_marcar_visto(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.ticket_exigir_personal();
  insert into public.ticket_vistos (user_id, ticket_id, visto_at)
  select (select auth.uid()), t.id, now() from public.tickets t where t.id = p_id
  on conflict (user_id, ticket_id) do update set visto_at = now();
end $$;

-- Novedades de MIS tickets (creados por mí, asignados a mí o donde comenté): comentarios de otros sin leer y tickets asignados sin abrir.
-- Devuelve también cuándo los vi por última vez (para marcar «nuevo desde tu última visita» en el detalle).
create or replace function public.ticket_novedades() returns table (ticket_id uuid, sin_leer integer, nuevo boolean, visto_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_eq text[];
begin
  perform public.ticket_exigir_personal();
  v_eq := array(select m.area from public.ticket_equipo_miembros m where m.user_id = v_uid);
  return query
    select x.tid, x.n, x.nuevo, x.visto
      from (
        select t.id as tid,
               (select count(*)::integer from public.ticket_comentarios c
                 where c.ticket_id = t.id and c.autor_id is distinct from v_uid and c.created_at > coalesce(vv.visto_at, '-infinity'::timestamptz)) as n,
               (vv.user_id is null and (v_uid = any (t.responsables) or t.equipo = any (v_eq))) as nuevo,
               vv.visto_at as visto
          from public.tickets t
          left join public.ticket_vistos vv on vv.ticket_id = t.id and vv.user_id = v_uid
         where not t.archivado
           and (t.creado_por = v_uid or v_uid = any (t.responsables) or t.equipo = any (v_eq)
                or exists (select 1 from public.ticket_comentarios c2 where c2.ticket_id = t.id and c2.autor_id = v_uid))
      ) x
     where x.n > 0 or x.nuevo;
end $$;

-- ============================================================
-- Crear: con motivo de urgencia y próximo paso
-- ============================================================
drop function if exists public.ticket_crear(text, text, text, text, uuid[], date, text);
drop function if exists public.ticket_crear(text, text, text, text, uuid[], date, text, text, text);
create or replace function public.ticket_crear(p_titulo text, p_descripcion text, p_tipo text, p_prioridad text, p_responsables uuid[], p_fecha_limite date, p_area text default null, p_motivo_urgencia text default null, p_proximo_paso text default null, p_equipo text default null)
returns public.tickets
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid()); t public.tickets; v_resp uuid[]; v_u uuid; v_area text := nullif(btrim(coalesce(p_area, '')), '');
  v_prio text := coalesce(nullif(p_prioridad, ''), 'media'); v_motivo text := nullif(btrim(coalesce(p_motivo_urgencia, '')), '');
  v_equipo text := nullif(btrim(coalesce(p_equipo, '')), '');
begin
  perform public.ticket_exigir_personal();
  v_resp := public.ticket_normalizar_responsables(p_responsables);
  if v_equipo is not null and v_equipo not in ('academica', 'administracion', 'finanzas', 'admisiones', 'soporte', 'tecnologia', 'direccion') then raise exception 'El equipo no es válido'; end if;
  if v_equipo is not null and v_area is null then v_area := v_equipo; end if;
  if btrim(coalesce(p_titulo, '')) = '' then raise exception 'El título es obligatorio'; end if;
  if v_area is not null and v_area not in ('academica', 'administracion', 'finanzas', 'admisiones', 'soporte', 'tecnologia', 'direccion') then
    raise exception 'El área no es válida';
  end if;
  if v_prio = 'urgente' then perform public.ticket_validar_urgencia(v_uid, v_uid, null, v_motivo); else v_motivo := null; end if;
  insert into public.tickets (titulo, descripcion, tipo, prioridad, area, equipo, responsable_id, responsables, creado_por, fecha_limite, motivo_urgencia, proximo_paso)
  values (btrim(p_titulo), nullif(btrim(coalesce(p_descripcion, '')), ''), coalesce(nullif(p_tipo, ''), 'tarea'), v_prio,
          v_area, v_equipo, v_resp[1], v_resp, v_uid, p_fecha_limite, v_motivo, nullif(btrim(coalesce(p_proximo_paso, '')), ''))
  returning * into t;
  insert into public.ticket_historial (ticket_id, usuario_id, accion) values (t.id, v_uid, 'creó');
  foreach v_u in array v_resp loop
    if v_u <> v_uid then
      insert into public.ticket_notificaciones (user_id, ticket_id, tipo, mensaje, creado_por)
      values (v_u, t.id, 'asignado', case when v_prio = 'urgente' then 'URGENTE: ' else '' end || 'Te asignaron ' || t.codigo || ': ' || t.titulo, v_uid);
    end if;
  end loop;
  -- Equipo: avisa a todas las cuentas integrantes (menos a quien crea y a quien ya recibió el aviso por ser responsable).
  if v_equipo is not null then
    insert into public.ticket_notificaciones (user_id, ticket_id, tipo, mensaje, creado_por)
    select m, t.id, 'asignado', case when v_prio = 'urgente' then 'URGENTE: ' else '' end || 'Nuevo para tu equipo ' || t.codigo || ': ' || t.titulo, v_uid
      from unnest(public.ticket_equipo_miembros_de(v_equipo)) m where m <> v_uid and not (m = any (v_resp));
  end if;
  insert into public.ticket_vistos (user_id, ticket_id, visto_at) values (v_uid, t.id, now())
  on conflict (user_id, ticket_id) do update set visto_at = now();
  return t;
end $$;
revoke execute on function public.ticket_crear(text, text, text, text, uuid[], date, text, text, text, text) from public, anon;
grant execute on function public.ticket_crear(text, text, text, text, uuid[], date, text, text, text, text) to authenticated;

-- ============================================================
-- Comentar: avisa a quienes siguen el ticket
-- ============================================================
create or replace function public.ticket_comentar(p_id uuid, p_texto text, p_visible_docente boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v public.tickets; v_visible boolean; v_quien text;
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

  select split_part(u.email::text, '@', 1) into v_quien from auth.users u where u.id = v_uid;
  insert into public.ticket_notificaciones (user_id, ticket_id, tipo, mensaje, creado_por)
  select p.user_id, p_id, 'comentario', coalesce(v_quien, 'Alguien') || ' comentó en ' || v.codigo || ': ' || v.titulo, v_uid
    from public.perfiles p
   where p.activo and p.rol in ('admin', 'comercial', 'rrhh') and p.user_id <> v_uid
     and (p.user_id = v.creado_por or p.user_id = any (v.responsables) or p.user_id = any (public.ticket_equipo_miembros_de(v.equipo))
          or exists (select 1 from public.ticket_comentarios c where c.ticket_id = p_id and c.autor_id = p.user_id));

  insert into public.ticket_vistos (user_id, ticket_id, visto_at) values (v_uid, p_id, now())
  on conflict (user_id, ticket_id) do update set visto_at = now();
end $$;

revoke execute on function public.ticket_comentar(uuid, text, boolean) from public, anon;
grant execute on function public.ticket_comentar(uuid, text, boolean) to authenticated;

-- ============================================================
-- Actualizar: además avisa de los cambios de estado
-- ============================================================
create or replace function public.ticket_actualizar(p_id uuid, p_cambios jsonb) returns public.tickets
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v public.tickets; n public.tickets; v_u uuid; v_quien text; v_estado text; v_nota text := nullif(btrim(coalesce(p_cambios ->> 'nota', '')), '');
begin
  perform public.ticket_exigir_personal();
  select * into v from public.tickets where id = p_id for update;
  if not found then raise exception 'El ticket no existe'; end if;
  if v.archivado then raise exception 'El ticket está archivado: restáuralo para editarlo'; end if;
  n := v;
  if p_cambios ? 'titulo' then
    n.titulo := btrim(coalesce(p_cambios ->> 'titulo', ''));
    if n.titulo = '' then raise exception 'El título es obligatorio'; end if;
  end if;
  if p_cambios ? 'descripcion' then n.descripcion := nullif(btrim(coalesce(p_cambios ->> 'descripcion', '')), ''); end if;
  if p_cambios ? 'tipo' then n.tipo := p_cambios ->> 'tipo'; end if;
  if p_cambios ? 'prioridad' then n.prioridad := p_cambios ->> 'prioridad'; end if;
  if p_cambios ? 'estado' then n.estado := p_cambios ->> 'estado'; end if;
  if p_cambios ? 'area' then n.area := nullif(btrim(coalesce(p_cambios ->> 'area', '')), ''); end if;
  if p_cambios ? 'equipo' then
    n.equipo := nullif(btrim(coalesce(p_cambios ->> 'equipo', '')), '');
    if n.equipo is not null and n.equipo not in ('academica', 'administracion', 'finanzas', 'admisiones', 'soporte', 'tecnologia', 'direccion') then raise exception 'El equipo no es válido'; end if;
    if n.equipo is distinct from v.equipo then n.tomado_por := null; end if;
  end if;
  if p_cambios ? 'tomado_por' then n.tomado_por := nullif(btrim(coalesce(p_cambios ->> 'tomado_por', '')), ''); end if;
  -- Solo se valida cuando cambia: si luego se quita un nombre del equipo, el resto del ticket sigue editable.
  if n.tomado_por is not null and n.tomado_por is distinct from v.tomado_por
     and not exists (select 1 from public.ticket_equipos e where e.area = n.equipo and n.tomado_por = any (e.personas)) then
    raise exception 'Esa persona no pertenece al equipo del ticket';
  end if;
  if p_cambios ? 'motivo_urgencia' then n.motivo_urgencia := nullif(btrim(coalesce(p_cambios ->> 'motivo_urgencia', '')), ''); end if;
  if p_cambios ? 'proximo_paso' then n.proximo_paso := nullif(btrim(coalesce(p_cambios ->> 'proximo_paso', '')), ''); end if;
  -- Urgente: motivo obligatorio y tope por creador (solo al volverse urgente; las consultas de docentes quedan fuera).
  if n.prioridad = 'urgente' and v.prioridad <> 'urgente' and v.origen = 'interno' then
    perform public.ticket_validar_urgencia(v.creado_por, v_uid, p_id, n.motivo_urgencia);
  end if;
  if n.prioridad <> 'urgente' and v.prioridad = 'urgente' and not (p_cambios ? 'motivo_urgencia') then n.motivo_urgencia := null; end if;
  if p_cambios ? 'fecha_limite' then n.fecha_limite := nullif(p_cambios ->> 'fecha_limite', '')::date; end if;

  if p_cambios ? 'responsables' then
    n.responsables := array(select e::uuid from jsonb_array_elements_text(coalesce(nullif(p_cambios -> 'responsables', 'null'::jsonb), '[]'::jsonb)) e);
  elsif p_cambios ? 'responsable_id' then
    n.responsables := case when nullif(p_cambios ->> 'responsable_id', '') is null then '{}'::uuid[] else array[(p_cambios ->> 'responsable_id')::uuid] end;
  end if;
  if p_cambios ? 'responsables' or p_cambios ? 'responsable_id' then
    -- Solo se valida a quien se suma: un responsable que ya estaba y se desactivó después no impide editar el resto.
    n.responsables := array(select x from (select x, min(o) as o from unnest(n.responsables) with ordinality t(x, o) where x is not null group by x) s order by o);
    foreach v_u in array n.responsables loop
      if not (v_u = any (v.responsables)) then perform public.ticket_validar_responsable(v_u); end if;
    end loop;
    n.responsable_id := n.responsables[1];
  end if;

  update public.tickets set titulo = n.titulo, descripcion = n.descripcion, tipo = n.tipo, prioridad = n.prioridad, estado = n.estado, area = n.area,
         fecha_limite = n.fecha_limite, responsable_id = n.responsable_id, responsables = n.responsables, updated_at = now(),
         motivo_urgencia = n.motivo_urgencia, proximo_paso = n.proximo_paso, equipo = n.equipo, tomado_por = n.tomado_por,
         completado_at = case when n.estado = 'realizado' then coalesce(v.completado_at, now()) else null end
   where id = p_id returning * into n;

  insert into public.ticket_historial (ticket_id, usuario_id, accion, campo, valor_anterior, valor_nuevo)
  select p_id, v_uid, 'cambió', c.campo, left(c.antes, 400), left(c.despues, 400)
    from (values
      ('titulo', v.titulo, n.titulo),
      ('descripcion', v.descripcion, n.descripcion),
      ('tipo', v.tipo, n.tipo),
      ('prioridad', v.prioridad, n.prioridad),
      ('estado', v.estado, n.estado),
      ('area', v.area, n.area),
      ('motivo_urgencia', v.motivo_urgencia, n.motivo_urgencia),
      ('proximo_paso', v.proximo_paso, n.proximo_paso),
      ('equipo', v.equipo, n.equipo),
      ('tomado_por', v.tomado_por, n.tomado_por),
      ('responsables', array_to_string(v.responsables, ','), array_to_string(n.responsables, ',')),
      ('fecha_limite', v.fecha_limite::text, n.fecha_limite::text)
    ) as c(campo, antes, despues)
   where c.antes is distinct from c.despues;

  foreach v_u in array n.responsables loop
    if not (v_u = any (v.responsables)) and v_u <> v_uid then
      insert into public.ticket_notificaciones (user_id, ticket_id, tipo, mensaje, creado_por)
      values (v_u, p_id, case when cardinality(v.responsables) = 0 then 'asignado' else 'reasignado' end,
              case when cardinality(v.responsables) = 0 then 'Te asignaron ' else 'Te sumaron a ' end || n.codigo || ': ' || n.titulo, v_uid);
    end if;
  end loop;

  -- Equipo nuevo: avisa a todas las cuentas integrantes (menos a quien lo cambió y a quien ya recibió aviso por sumarse como responsable).
  if n.equipo is not null and n.equipo is distinct from v.equipo then
    insert into public.ticket_notificaciones (user_id, ticket_id, tipo, mensaje, creado_por)
    select m, p_id, 'asignado', 'Nuevo para tu equipo ' || n.codigo || ': ' || n.titulo, v_uid
      from unnest(public.ticket_equipo_miembros_de(n.equipo)) m where m <> v_uid and not (m = any (n.responsables) and not (m = any (v.responsables)));
  end if;

  -- Cambio de estado: avisa al creador y a los responsables (menos a quien lo cambió y a quien acaba de ser asignado, que ya recibió su aviso).
  if v.estado is distinct from n.estado then
    select split_part(u.email::text, '@', 1) into v_quien from auth.users u where u.id = v_uid;
    v_estado := case n.estado when 'pendiente' then 'Pendiente' when 'en_proceso' then 'En proceso' when 'en_espera' then 'En espera' when 'realizado' then 'Realizado' else n.estado end;
    insert into public.ticket_notificaciones (user_id, ticket_id, tipo, mensaje, creado_por)
    select p.user_id, p_id, 'estado', coalesce(v_quien, 'Alguien') || ' pasó ' || n.codigo || ' a ' || v_estado || ': ' || n.titulo, v_uid
      from public.perfiles p
     where p.activo and p.rol in ('admin', 'comercial', 'rrhh') and p.user_id <> v_uid
       and (p.user_id = n.creado_por
            or (p.user_id = any (n.responsables) and p.user_id = any (v.responsables))
            or (v.equipo is not distinct from n.equipo and p.user_id = any (public.ticket_equipo_miembros_de(n.equipo))));
  end if;

  -- Urgencia: al subirla se avisa a los responsables; al bajarla (con nota opcional) se avisa al creador.
  if n.prioridad = 'urgente' and v.prioridad <> 'urgente' then
    select split_part(u.email::text, '@', 1) into v_quien from auth.users u where u.id = v_uid;
    insert into public.ticket_notificaciones (user_id, ticket_id, tipo, mensaje, creado_por)
    select p.user_id, p_id, 'prioridad', coalesce(v_quien, 'Alguien') || ' marcó como URGENTE ' || n.codigo || ': ' || n.titulo, v_uid
      from public.perfiles p where p.activo and p.rol in ('admin', 'comercial', 'rrhh') and p.user_id <> v_uid and (p.user_id = any (n.responsables) or p.user_id = any (public.ticket_equipo_miembros_de(n.equipo)));
  elsif v.prioridad = 'urgente' and n.prioridad <> 'urgente' then
    select split_part(u.email::text, '@', 1) into v_quien from auth.users u where u.id = v_uid;
    if v_nota is not null then
      insert into public.ticket_comentarios (ticket_id, autor_id, texto) values (p_id, v_uid, left('Urgencia bajada: ' || v_nota, 2000));
      update public.tickets set n_comentarios = n_comentarios + 1 where id = p_id;
    end if;
    insert into public.ticket_notificaciones (user_id, ticket_id, tipo, mensaje, creado_por)
    select p.user_id, p_id, 'prioridad', coalesce(v_quien, 'Alguien') || ' bajó la urgencia de ' || n.codigo || ': ' || n.titulo, v_uid
      from public.perfiles p where p.activo and p.rol in ('admin', 'comercial', 'rrhh') and p.user_id <> v_uid and p.user_id = n.creado_por;
  end if;

  insert into public.ticket_vistos (user_id, ticket_id, visto_at) values (v_uid, p_id, now())
  on conflict (user_id, ticket_id) do update set visto_at = now();
  return n;
end $$;

revoke execute on function public.ticket_actualizar(uuid, jsonb) from public, anon;
grant execute on function public.ticket_actualizar(uuid, jsonb) to authenticated;

-- Pedir novedades: avisa a los responsables (máximo una vez al día por ticket y persona).
create or replace function public.ticket_pedir_novedades(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v public.tickets; v_quien text;
begin
  perform public.ticket_exigir_personal();
  select * into v from public.tickets where id = p_id for update;
  if not found then raise exception 'El ticket no existe'; end if;
  if v.archivado then raise exception 'El ticket está archivado'; end if;
  if not exists (select 1 from public.perfiles p where p.activo and (p.user_id = any (v.responsables) or p.user_id = any (public.ticket_equipo_miembros_de(v.equipo))) and p.user_id <> v_uid) then
    raise exception 'Este ticket no tiene a quién pedirle novedades';
  end if;
  if exists (select 1 from public.ticket_notificaciones x where x.ticket_id = p_id and x.tipo = 'pedido' and x.creado_por = v_uid and x.created_at > now() - interval '1 day') then
    raise exception 'Ya pediste novedades de este ticket hoy';
  end if;
  select split_part(u.email::text, '@', 1) into v_quien from auth.users u where u.id = v_uid;
  insert into public.ticket_notificaciones (user_id, ticket_id, tipo, mensaje, creado_por)
  select p.user_id, p_id, 'pedido', coalesce(v_quien, 'Alguien') || ' pide novedades de ' || v.codigo || ': ' || v.titulo, v_uid
    from public.perfiles p where p.activo and p.rol in ('admin', 'comercial', 'rrhh') and p.user_id <> v_uid and (p.user_id = any (v.responsables) or p.user_id = any (public.ticket_equipo_miembros_de(v.equipo)));
  insert into public.ticket_historial (ticket_id, usuario_id, accion) values (p_id, v_uid, 'pidió novedades');
end $$;

revoke execute on function public.ticket_marcar_visto(uuid), public.ticket_novedades(), public.ticket_pedir_novedades(uuid), public.ticket_equipos_listar(), public.ticket_equipo_guardar(text, text[], uuid[]) from public, anon;
grant execute on function public.ticket_marcar_visto(uuid), public.ticket_novedades(), public.ticket_pedir_novedades(uuid), public.ticket_equipos_listar(), public.ticket_equipo_guardar(text, text[], uuid[]) to authenticated;

commit;
