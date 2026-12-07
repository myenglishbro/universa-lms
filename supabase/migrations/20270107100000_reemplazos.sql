-- UNIVERSA · Reemplazos: un docente suplente dicta una clase concreta de un salón.
--
--  * Administración asigna el suplente por clase. La clase se paga al suplente (salon_sesiones.docente_pago_id) y no al titular.
--  * Solo quien dicta la clase puede marcar su entrada.
--  * El suplente tiene acceso de docente al salón desde el día de la clase hasta «acceso_hasta» (por defecto, ese mismo día).
--  * El salón sigue a nombre del titular, que no pierde acceso.
--
-- Repetible. Requiere 20270106120000. Aplicar con `supabase db query --remote --yes --file` (nunca db push).
-- Si se repite 20261113100000, 20261228100000 o 20270103100000, volver a aplicar este después.

begin;

create table if not exists public.reemplazos (
  sesion_id uuid primary key references public.salon_sesiones(id) on delete cascade,
  docente_id uuid not null references public.docentes(id),
  titular_id uuid not null references public.docentes(id),
  acceso_hasta date not null,
  nota text check (length(nota) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists reemplazos_docente_idx on public.reemplazos (docente_id);
alter table public.reemplazos enable row level security;
revoke all on public.reemplazos from anon, authenticated;
-- Sin políticas: todo pasa por las funciones (security definer).

-- ¿El docente tiene hoy acceso a este salón como suplente? Interna.
create or replace function public.suplente_vigente(p_salon uuid, p_docente uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.reemplazos r join public.salon_sesiones s on s.id = r.sesion_id
     where s.salon_id = p_salon and r.docente_id = p_docente and s.estado <> 'cancelada'
       and public.hoy_lima() between s.fecha and greatest(r.acceso_hasta, s.fecha))
$$;

create or replace function public.es_docente_de(p_salon uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.cuenta_roles cr
     where cr.user_id = (select auth.uid()) and cr.rol = 'docente'
       and (exists (select 1 from public.salones s where s.id = p_salon and s.docente_id = cr.docente_id)
            or public.suplente_vigente(p_salon, cr.docente_id)))
$$;

create or replace function public.asignar_reemplazo(p_sesion uuid, p_docente uuid, p_hasta date default null, p_nota text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_s public.salon_sesiones;
  v_r public.reemplazos;
  v_titular uuid;
  v_hasta date;
begin
  if not (select public.es_admin()) then raise exception 'Solo administración puede asignar reemplazos' using errcode = '42501'; end if;
  select * into v_s from public.salon_sesiones where id = p_sesion for update;
  if not found or v_s.estado = 'cancelada' then raise exception 'This class does not exist or is cancelled'; end if;
  if exists (select 1 from public.docente_marcas where sesion_id = p_sesion) then raise exception 'This class already has an entry mark: remove it first'; end if;
  if not exists (select 1 from public.docentes where id = p_docente and activo) then raise exception 'Choose an active teacher'; end if;
  select * into v_r from public.reemplazos where sesion_id = p_sesion;
  v_titular := coalesce(v_r.titular_id, v_s.docente_pago_id, (select docente_id from public.salones where id = v_s.salon_id));
  if v_titular is null then raise exception 'The classroom has no teacher assigned'; end if;
  if p_docente = v_titular then raise exception 'The substitute must be a different teacher'; end if;
  v_hasta := coalesce(p_hasta, v_s.fecha);
  if v_hasta < v_s.fecha or v_hasta > v_s.fecha + 60 then raise exception 'Access can last from the class day up to 60 days after it'; end if;
  if public.periodo_pagado(v_titular, v_s.fecha) or public.periodo_pagado(p_docente, v_s.fecha)
     or (v_r.docente_id is not null and public.periodo_pagado(v_r.docente_id, v_s.fecha)) then
    raise exception 'That period is already paid: reopen it first';
  end if;
  if exists (select 1 from public.salon_sesiones s join public.salones sa on sa.id = s.salon_id
              where s.id <> p_sesion and s.fecha = v_s.fecha and s.estado <> 'cancelada' and coalesce(s.docente_pago_id, sa.docente_id) = p_docente
                and s.hora_inicio < v_s.hora_fin and s.hora_fin > v_s.hora_inicio)
     or exists (select 1 from public.paquete_clases pc join public.paquetes_horas p on p.id = pc.paquete_id
              where p.salon_id is null and not p.anulado and pc.estado <> 'cancelada' and pc.fecha = v_s.fecha and coalesce(pc.docente_id, p.docente_id) = p_docente
                and pc.hora_inicio < v_s.hora_fin and pc.hora_fin > v_s.hora_inicio) then
    raise exception 'The substitute already has a class at that time';
  end if;
  insert into public.reemplazos (sesion_id, docente_id, titular_id, acceso_hasta, nota)
  values (p_sesion, p_docente, v_titular, v_hasta, nullif(btrim(coalesce(p_nota, '')), ''))
  on conflict (sesion_id) do update set docente_id = excluded.docente_id, acceso_hasta = excluded.acceso_hasta, nota = excluded.nota;
  update public.salon_sesiones set docente_pago_id = p_docente where id = p_sesion;
end $$;

create or replace function public.quitar_reemplazo(p_sesion uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_s public.salon_sesiones;
  v_r public.reemplazos;
begin
  if not (select public.es_admin()) then raise exception 'Solo administración puede quitar reemplazos' using errcode = '42501'; end if;
  select * into v_s from public.salon_sesiones where id = p_sesion for update;
  select * into v_r from public.reemplazos where sesion_id = p_sesion;
  if v_r.sesion_id is null then raise exception 'This class has no substitute'; end if;
  if exists (select 1 from public.docente_marcas where sesion_id = p_sesion) then raise exception 'This class already has an entry mark: remove it first'; end if;
  if public.periodo_pagado(v_r.titular_id, v_s.fecha) or public.periodo_pagado(v_r.docente_id, v_s.fecha) then
    raise exception 'That period is already paid: reopen it first';
  end if;
  -- Vacío = el docente actual del salón. Una clase pasada sigue siendo de quien era titular, aunque el salón haya cambiado de docente.
  update public.salon_sesiones set docente_pago_id =
    case when v_s.fecha >= public.hoy_lima() and v_s.estado = 'programada' then null
         when v_r.titular_id = (select docente_id from public.salones where id = v_s.salon_id) then null
         else v_r.titular_id end
   where id = p_sesion;
  delete from public.reemplazos where sesion_id = p_sesion;
end $$;

-- Reemplazos de un salón. «titular» y «yo» sirven para saber qué clases puede marcar quien entra; la lista de docentes solo la recibe administración.
create or replace function public.reemplazos_salon(p_salon uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_yo uuid := public.docente_actual();
begin
  if not public.puede_gestionar_curso(p_salon) then raise exception 'No tienes acceso a este salón' using errcode = '42501'; end if;
  return jsonb_build_object(
    'yo', v_yo,
    'titular', exists (select 1 from public.salones where id = p_salon and docente_id = v_yo),
    'docentes', case when (select public.es_admin())
                  then (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'nombre', d.nombre) order by d.nombre), '[]'::jsonb) from public.docentes d where d.activo)
                  else '[]'::jsonb end,
    'filas', (select coalesce(jsonb_agg(jsonb_build_object('sesion_id', r.sesion_id, 'docente_id', r.docente_id, 'docente', d.nombre, 'acceso_hasta', r.acceso_hasta, 'nota', r.nota)), '[]'::jsonb)
                from public.reemplazos r join public.salon_sesiones s on s.id = r.sesion_id join public.docentes d on d.id = r.docente_id
               where s.salon_id = p_salon));
end $$;

-- La entrada la marca quien dicta la clase: el suplente si lo hay, si no el docente del salón.
create or replace function public.marcar_entrada(p_sesion uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_s public.salon_sesiones;
  v_doc uuid := public.docente_actual();
  v_sal public.salones;
  v_m public.docente_marcas;
  v_ahora timestamp := now() at time zone 'America/Lima';
begin
  select * into v_s from public.salon_sesiones where id = p_sesion;
  if not found then raise exception 'La clase no existe'; end if;
  select * into v_sal from public.salones where id = v_s.salon_id;
  if v_doc is null or coalesce(v_s.docente_pago_id, v_sal.docente_id) is distinct from v_doc then raise exception 'Solo el docente de esta clase puede marcar su entrada' using errcode = '42501'; end if;
  if v_s.estado = 'cancelada' then raise exception 'Esta clase está cancelada'; end if;
  if v_s.fecha <> v_ahora::date then raise exception 'Solo puedes marcar la entrada el día de la clase'; end if;
  if v_ahora::time < v_s.hora_inicio - interval '60 minutes' then raise exception 'Todavía es muy temprano: puedes marcar entrada desde 1 hora antes de la clase'; end if;

  insert into public.docente_marcas (sesion_id, docente_id, entrada) values (p_sesion, v_doc, now())
  on conflict (sesion_id) do nothing;
  select * into v_m from public.docente_marcas where sesion_id = p_sesion;
  return jsonb_build_object('entrada', v_m.entrada, 'salida', v_m.salida, 'zoom', (select valor from public.config_app where clave = 'zoom_docentes'));
end $$;

-- «Change who taught» no pisa las clases con suplente.
create or replace function public.asignar_docente_clases(p_salon uuid, p_docente uuid, p_hasta date) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  if not (select public.es_admin()) then raise exception 'Solo administración puede reasignar clases' using errcode = '42501'; end if;
  if not exists (select 1 from public.docentes where id = p_docente) then raise exception 'Elige un docente'; end if;
  if p_hasta is null or p_hasta > public.hoy_lima() then raise exception 'La fecha límite no puede ser futura'; end if;
  update public.salon_sesiones s set docente_pago_id = p_docente
    from public.salones sa
   where sa.id = s.salon_id and s.salon_id = p_salon and s.fecha <= p_hasta and s.estado <> 'cancelada'
     and coalesce(s.docente_pago_id, sa.docente_id) is distinct from p_docente
     and not exists (select 1 from public.reemplazos r where r.sesion_id = s.id)
     and not exists (select 1 from public.docente_marcas m where m.sesion_id = s.id)
     and not public.periodo_pagado(p_docente, s.fecha)
     and not public.periodo_pagado(coalesce(s.docente_pago_id, sa.docente_id), s.fecha);
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function public.portal_mis_salones()
returns table (salon_id uuid, codigo text, nombre text, nivel text, estado text, fecha_inicio date, capacidad integer, estudiantes integer, horarios jsonb, lecciones integer)
language sql stable security definer set search_path = '' as $$
  select s.id, s.codigo, s.nombre, n.nombre, s.estado, s.fecha_inicio, s.capacidad,
         (select count(*)::integer from public.matriculas m where m.salon_id = s.id and m.estado = 'activa'),
         coalesce((select jsonb_agg(jsonb_build_object('dia', h.dia, 'hora_inicio', h.hora_inicio, 'hora_fin', h.hora_fin) order by h.dia, h.hora_inicio)
                     from public.salon_horarios h where h.salon_id = s.id), '[]'::jsonb),
         (select count(*)::integer from public.curso_lecciones l where l.salon_id = s.id and not l.oculta)
    from public.cuenta_roles cr
    join public.salones s on s.archivado_at is null and (s.docente_id = cr.docente_id or public.suplente_vigente(s.id, cr.docente_id))
    left join public.niveles n on n.id = s.nivel_id
   where cr.user_id = (select auth.uid()) and cr.rol = 'docente'
   order by s.estado = 'finalizado', s.nombre
$$;

create or replace function public.portal_proximas_clases()
returns table (rol text, origen text, id uuid, salon_id uuid, titulo text, fecha date, hora_inicio time, hora_fin time, docente text)
language sql stable security definer set search_path = '' as $$
  select t.* from (
    select 'estudiante'::text as rol, 'grupal'::text as origen, s.id, s.salon_id, sa.nombre as titulo, s.fecha, s.hora_inicio, s.hora_fin, d.nombre as docente
      from public.cuenta_roles cr
      join public.matriculas m on m.alumno_id = cr.alumno_id and m.estado = 'activa'
      join public.salon_sesiones s on s.salon_id = m.salon_id and s.estado = 'programada' and s.fecha >= public.hoy_lima()
      join public.salones sa on sa.id = s.salon_id
      left join public.docentes d on d.id = sa.docente_id
     where cr.user_id = (select auth.uid()) and cr.rol = 'estudiante'
    union all
    select 'estudiante', 'particular', c.id, null::uuid, 'Clase particular', c.fecha, c.hora_inicio, c.hora_fin, d.nombre
      from public.cuenta_roles cr
      join public.paquetes_horas p on p.alumno_id = cr.alumno_id and not p.anulado
      join public.paquete_clases c on c.paquete_id = p.id and c.estado = 'programada' and c.fecha >= public.hoy_lima()
      left join public.docentes d on d.id = coalesce(c.docente_id, p.docente_id)
     where cr.user_id = (select auth.uid()) and cr.rol = 'estudiante'
    union all
    -- Las clases que le toca dictar: las de sus salones sin suplente y las que cubre.
    select 'docente', 'grupal', s.id, s.salon_id, sa.nombre, s.fecha, s.hora_inicio, s.hora_fin, null::text
      from public.cuenta_roles cr
      join public.salon_sesiones s on s.estado = 'programada' and s.fecha >= public.hoy_lima()
      join public.salones sa on sa.id = s.salon_id and coalesce(s.docente_pago_id, sa.docente_id) = cr.docente_id
     where cr.user_id = (select auth.uid()) and cr.rol = 'docente'
    union all
    select 'docente', 'particular', c.id, null::uuid, a.nombre, c.fecha, c.hora_inicio, c.hora_fin, null::text
      from public.cuenta_roles cr
      join public.paquetes_horas p on not p.anulado
      join public.paquete_clases c on c.paquete_id = p.id and c.estado = 'programada' and c.fecha >= public.hoy_lima()
                                  and coalesce(c.docente_id, p.docente_id) = cr.docente_id
      join public.alumnos a on a.id = p.alumno_id
     where cr.user_id = (select auth.uid()) and cr.rol = 'docente'
  ) t
  order by t.fecha, t.hora_inicio
  limit 40
$$;

revoke execute on function public.suplente_vigente(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.asignar_reemplazo(uuid, uuid, date, text), public.quitar_reemplazo(uuid), public.reemplazos_salon(uuid) from public, anon;
grant execute on function public.asignar_reemplazo(uuid, uuid, date, text), public.quitar_reemplazo(uuid), public.reemplazos_salon(uuid) to authenticated;

commit;
