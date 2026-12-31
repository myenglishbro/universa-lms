-- Grabaciones subidas a Google Drive desde «New lesson». Un video subido así va ligado a una clase del calendario;
-- los enlaces pegados a mano funcionan como siempre.
-- Se puede repetir: también actualiza una base que ya tenga la primera versión de estas tablas.

-- Carpetas creadas en Drive por la plataforma: 'raiz' (Grabaciones) y una por salón (clave = id del salón).
create table if not exists public.drive_carpetas (
  clave text primary key,
  carpeta_id text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.grabacion_subidas (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid references public.salones (id) on delete set null, -- el registro del video sobrevive al salón
  sesion_id uuid references public.salon_sesiones (id) on delete set null,
  carpeta_id text not null,
  nombre text not null,
  bytes bigint not null check (bytes > 0),
  archivo_id text,
  estado text not null default 'subiendo' check (estado in ('subiendo', 'completa')),
  creado_por uuid not null,
  created_at timestamptz not null default now(),
  completada_at timestamptz,
  reemplazada_at timestamptz, -- la lección pasó a usar otro enlace; el video sigue en Drive
  reemplazada_por uuid,
  borrada_at timestamptz, -- solo la administración, desde la función
  borrada_por uuid
);

-- Puesta al día si las tablas ya existían con la primera versión. No borra filas.
alter table public.grabacion_subidas
  alter column salon_id drop not null,
  drop constraint if exists grabacion_subidas_salon_id_fkey,
  add constraint grabacion_subidas_salon_id_fkey foreign key (salon_id) references public.salones (id) on delete set null,
  add column if not exists reemplazada_at timestamptz,
  add column if not exists reemplazada_por uuid,
  add column if not exists borrada_at timestamptz,
  add column if not exists borrada_por uuid;

-- Solo la función `grabaciones` (llave de servicio) lee y escribe aquí.
alter table public.drive_carpetas enable row level security;
alter table public.grabacion_subidas enable row level security;
revoke all on public.drive_carpetas, public.grabacion_subidas from anon, authenticated;
grant all on public.drive_carpetas, public.grabacion_subidas to service_role;

create or replace function public.guardar_leccion(p_id uuid, p_seccion uuid, p_datos jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_l public.curso_lecciones;
  v_sec public.curso_secciones;
  v_titulo text := btrim(coalesce(p_datos->>'titulo', ''));
  v_desc text := nullif(btrim(coalesce(p_datos->>'descripcion', '')), '');
  v_tipo text := coalesce(nullif(p_datos->>'tipo', ''), 'video');
  v_url text := btrim(coalesce(p_datos->>'url', ''));
  v_sesion uuid := nullif(p_datos->>'sesion_id', '')::uuid;
  v_prov text;
  v_id uuid;
begin
  if p_id is not null then
    select * into v_l from public.curso_lecciones where id = p_id;
    if not found then raise exception 'La lección no existe'; end if;
    p_seccion := coalesce(p_seccion, v_l.seccion_id);
    if not (p_datos ? 'sesion_id') then v_sesion := v_l.sesion_id; end if; -- si no se envía, se conserva la sesión vinculada
  end if;
  select * into v_sec from public.curso_secciones where id = p_seccion for update;
  if not found then raise exception 'La sección no existe'; end if;
  if not public.puede_gestionar_curso(v_sec.salon_id) then raise exception 'No tienes permisos para administrar este curso' using errcode = '42501'; end if;
  if p_id is not null and v_l.salon_id <> v_sec.salon_id then raise exception 'No se puede mover una lección a otro salón'; end if;
  if v_titulo = '' then raise exception 'El título es obligatorio'; end if;
  if length(v_titulo) > 200 then raise exception 'El título es demasiado largo (máximo 200 caracteres)'; end if;
  if length(coalesce(v_desc, '')) > 2000 then raise exception 'La descripción es demasiado larga (máximo 2000 caracteres)'; end if;
  v_prov := public.curso_proveedor(v_url, v_tipo);
  if v_sesion is not null and not exists (select 1 from public.salon_sesiones where id = v_sesion and salon_id = v_sec.salon_id) then
    raise exception 'La sesión elegida no pertenece a este salón';
  end if;
  -- Solo los videos subidos desde la plataforma exigen clase (cuentan en pendientes, supervisión y revisión de pagos).
  if v_sesion is null and exists (select 1 from public.grabacion_subidas g where v_url = 'https://drive.google.com/file/d/' || g.archivo_id || '/view') then
    raise exception 'Elige la clase del calendario a la que pertenece la grabación';
  end if;

  if p_id is null then
    insert into public.curso_lecciones (seccion_id, salon_id, titulo, descripcion, tipo, proveedor, url, orden, sesion_id, creado_por)
    values (p_seccion, v_sec.salon_id, v_titulo, v_desc, v_tipo, v_prov, v_url,
            coalesce((select max(orden) from public.curso_lecciones where seccion_id = p_seccion), 0) + 1, v_sesion, (select auth.uid()))
    returning id into v_id;
  else
    update public.curso_lecciones set seccion_id = p_seccion, titulo = v_titulo, descripcion = v_desc, tipo = v_tipo, proveedor = v_prov, url = v_url,
           sesion_id = v_sesion,
           orden = case when seccion_id = p_seccion then orden
                        else coalesce((select max(orden) from public.curso_lecciones where seccion_id = p_seccion), 0) + 1 end
     where id = p_id returning id into v_id;
  end if;

  -- El video que deja de usarse queda marcado como reemplazado; no se borra. Si vuelve a usarse, se quita la marca.
  if p_id is not null and v_l.url <> v_url then
    update public.grabacion_subidas g set reemplazada_at = now(), reemplazada_por = (select auth.uid())
     where v_l.url = 'https://drive.google.com/file/d/' || g.archivo_id || '/view'
       and not exists (select 1 from public.curso_lecciones l where l.url = v_l.url);
  end if;
  update public.grabacion_subidas g set reemplazada_at = null, reemplazada_por = null
   where g.reemplazada_at is not null and v_url = 'https://drive.google.com/file/d/' || g.archivo_id || '/view';
  return v_id;
end $$;
