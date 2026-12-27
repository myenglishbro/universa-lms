-- UNIVERSA · Seguimiento de postulantes: feedback que ve el postulante y checklist interno de la revisión. Repetible; se aplica a mano.
-- Requiere 20270120100000_postulacion_con_cuenta.sql.

alter table public.postulantes add column if not exists feedback text check (length(feedback) <= 1500); -- lo ve el postulante
alter table public.postulantes add column if not exists revision jsonb not null default '{}'::jsonb;    -- checklist interno

create or replace function public.admin_mover_postulante(p_id uuid, p_cambios jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.postulantes;
  n public.postulantes;
begin
  if not public.ve_personas() then raise exception 'No autorizado' using errcode = '42501'; end if;
  select * into a from public.postulantes where id = p_id for update;
  if not found then raise exception 'Ese postulante ya no existe'; end if;
  n := jsonb_populate_record(a, (
    select coalesce(jsonb_object_agg(key, case when value = '""'::jsonb then 'null'::jsonb else value end), '{}'::jsonb)
      from jsonb_each(p_cambios)
     where key in ('etapa', 'situacion', 'motivo', 'no_recontactar', 'entrevista_at', 'contrato_recibido',
                   'capacitacion_at', 'capacitacion_responsable', 'capacitacion_completada', 'feedback', 'revision')));
  if n.situacion = 'no_continua' and btrim(coalesce(n.motivo, '')) = '' then raise exception 'Escribe el motivo'; end if;
  if n.situacion <> 'no_continua' then n.no_recontactar := false; end if;
  if n.situacion = 'en_proceso' then n.motivo := null; end if;

  update public.postulantes set etapa = n.etapa, situacion = n.situacion, motivo = n.motivo,
    no_recontactar = coalesce(n.no_recontactar, false), entrevista_at = n.entrevista_at, contrato_recibido = n.contrato_recibido,
    capacitacion_at = n.capacitacion_at, capacitacion_responsable = n.capacitacion_responsable,
    capacitacion_completada = n.capacitacion_completada, feedback = n.feedback, revision = coalesce(n.revision, '{}'::jsonb),
    desde = case when (n.etapa, n.situacion) is distinct from (a.etapa, a.situacion) then now() else desde end,
    updated_at = now()
   where id = p_id;

  if (n.etapa, n.situacion) is distinct from (a.etapa, a.situacion) then
    insert into public.postulante_eventos (postulante_id, etapa, situacion, detalle, autor)
    values (p_id, n.etapa, n.situacion, n.motivo, (select u.email from auth.users u where u.id = (select auth.uid())));
  elsif n.feedback is distinct from a.feedback then
    insert into public.postulante_eventos (postulante_id, etapa, situacion, detalle, autor)
    values (p_id, n.etapa, n.situacion, 'Feedback actualizado', (select u.email from auth.users u where u.id = (select auth.uid())));
  end if;
end $$;

create or replace function public.seguimiento_postulacion(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'nombre', split_part(btrim(p.nombre), ' ', 1),
    'etapa', case when p.situacion = 'no_continua' then null else p.etapa end,
    'situacion', p.situacion,
    'feedback', case when not p.no_recontactar then p.feedback end,
    'incompleto', p.situacion <> 'no_continua' and (p.foto_path is null or p.disponibilidad = '[]'::jsonb),
    'entrevista_at', case when p.situacion = 'en_proceso' and p.etapa = 'entrevista' then p.entrevista_at end,
    'capacitacion_at', case when p.situacion = 'en_proceso' and p.etapa = 'capacitacion' then p.capacitacion_at end)
  from public.postulantes p where p.token = p_token
$$;
