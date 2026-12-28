-- UNIVERSA · Revisión previa al pago de docentes (solo administración).
--
--  * Una fila por docente y curso del periodo (28 al 27): monto de horas_resumen() y lo que falta: grabaciones, asistencia,
--    notas (evaluaciones por registrar o publicar), marcas de entrada, tardanzas y suplencias.
--  * Se guarda solo lo que administración decide: observaciones, materiales completos o no, fecha límite pedida, nueva fecha y descuento.
--  * Lo pendiente se calcula en vivo: la segunda revisión es volver a abrir la pantalla.
--
-- Repetible (idempotente). Aplicar con `supabase db query --remote --yes --file` (nunca db push).

begin;

create table if not exists public.revision_pago (
  docente_id uuid not null references public.docentes(id) on delete cascade,
  desde date not null,
  solicitado_at timestamptz,
  fecha_limite date,
  fecha_nueva date,
  descuento_pct numeric(5, 2) not null default 0 check (descuento_pct between 0 and 100),
  primary key (docente_id, desde)
);

create table if not exists public.revision_pago_curso (
  docente_id uuid not null references public.docentes(id) on delete cascade,
  desde date not null,
  grupo_id uuid not null, -- salón, paquete o tipo de hora adicional (el salon_id de horas_resumen)
  observaciones text check (length(observaciones) <= 600),
  materiales boolean,     -- materiales del proyecto, revisados a mano; null = sin revisar
  primary key (docente_id, desde, grupo_id)
);

-- Notas revisadas a mano, para los salones donde no se pueden calcular (sin temario o sin evaluaciones); null = sin revisar.
alter table public.revision_pago_curso add column if not exists notas boolean;
drop function if exists public.guardar_revision_curso(uuid, date, uuid, text, boolean);

alter table public.revision_pago enable row level security;
alter table public.revision_pago_curso enable row level security;
revoke all on public.revision_pago, public.revision_pago_curso from anon, authenticated;
-- Sin políticas: todo pasa por las funciones (security definer).

create or replace function public.revision_pagos(p_desde date, p_hasta date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_hoy date := public.hoy_lima();
  v_corte date := coalesce((select c.valor::date from public.config_app c where c.clave = 'marcas_desde'), date '2026-11-28');
begin
  if not (select public.es_admin()) then raise exception 'Solo administración revisa los pagos' using errcode = '42501'; end if;
  return jsonb_build_object(
    'cursos', (
      with clases as (
        -- Clases de salón ya pasadas del periodo, con el docente al que se le pagan.
        select coalesce(m.docente_id, s.docente_pago_id, sa.docente_id) as docente_id, s.salon_id, s.fecha,
               exists (select 1 from public.curso_lecciones l where l.sesion_id = s.id and l.tipo = 'grabacion') as video,
               (s.estado = 'realizada' and exists (select 1 from public.clase_registros c where c.sesion_id = s.id)) as registro,
               (m.sesion_id is not null or (s.estado = 'realizada' and s.fecha < v_corte)) as marca,
               greatest(0, extract(epoch from (((m.entrada at time zone 'America/Lima')::time) - s.hora_inicio)) / 60)::integer as tarde
          from public.salon_sesiones s
          join public.salones sa on sa.id = s.salon_id
          left join public.docente_marcas m on m.sesion_id = s.id
         where s.fecha between p_desde and p_hasta and s.fecha < v_hoy and s.estado <> 'cancelada'
      ), evidencia as (
        select docente_id, salon_id,
               count(*) as clases,
               coalesce(jsonb_agg(fecha order by fecha) filter (where not video), '[]'::jsonb) as sin_video,
               coalesce(jsonb_agg(fecha order by fecha) filter (where not registro), '[]'::jsonb) as sin_asistencia,
               coalesce(jsonb_agg(fecha order by fecha) filter (where not marca), '[]'::jsonb) as sin_marca,
               count(*) filter (where tarde > 0) as tardanzas,
               coalesce(sum(tarde), 0) as minutos_tarde
          from clases group by docente_id, salon_id
      )
      select coalesce(jsonb_agg(jsonb_build_object(
               'docente_id', h.docente_id, 'docente', h.docente, 'correo', d.correo, 'grupo_id', h.salon_id, 'curso', h.salon,
               'tipo', case when h.servicio_codigo = 'adicional' then 'adicional' when h.es_paquete then 'paquete' else 'salon' end,
               'monto', h.monto, 'minutos', h.minutos_pagables, 'dictadas', h.dictadas, 'programadas', h.programadas,
               'sin_marca_paquete', case when h.es_paquete then h.sin_marca else 0 end,
               'clases', coalesce(e.clases, 0),
               'sin_video', coalesce(e.sin_video, '[]'::jsonb),
               'sin_asistencia', coalesce(e.sin_asistencia, '[]'::jsonb),
               'sin_marca', coalesce(e.sin_marca, '[]'::jsonb),
               'tardanzas', coalesce(e.tardanzas, 0), 'minutos_tarde', coalesce(e.minutos_tarde, 0),
               'reemplazado', coalesce((select jsonb_agg(jsonb_build_object('fecha', s.fecha, 'docente', o.nombre, 'motivo', r.nota) order by s.fecha)
                                         from public.reemplazos r join public.salon_sesiones s on s.id = r.sesion_id join public.docentes o on o.id = r.docente_id
                                        where r.titular_id = h.docente_id and s.salon_id = h.salon_id and s.fecha between p_desde and p_hasta), '[]'::jsonb),
               'cubrio', coalesce((select jsonb_agg(jsonb_build_object('fecha', s.fecha, 'docente', o.nombre, 'motivo', r.nota) order by s.fecha)
                                         from public.reemplazos r join public.salon_sesiones s on s.id = r.sesion_id join public.docentes o on o.id = r.titular_id
                                        where r.docente_id = h.docente_id and s.salon_id = h.salon_id and s.fecha between p_desde and p_hasta), '[]'::jsonb),
               -- Notas publicadas y en borrador por evaluación y unidad. Qué ya debería estar lo decide la pantalla con el Course Advance.
               'notas', case when z.docente_id = h.docente_id then jsonb_build_object(
                 'alumnos', (select count(*) from public.matriculas x where x.salon_id = h.salon_id and x.estado = 'activa'),
                 'evaluaciones', coalesce((
                   select jsonb_agg(jsonb_build_object(
                            'modulo', m.orden, 'modulo_nombre', m.nombre, 'nombre', ev.nombre, 'tipo', cp.tipo, 'unidades', to_jsonb(ev.unidades),
                            'participacion', cp.tipo = 'formative' and coalesce(cp.peso_participacion, 0) > 0,
                            -- Clases del módulo ya pasadas donde falta registrar la participación de algún estudiante.
                            'sin_participacion', case when cp.tipo = 'participacion' or (cp.tipo = 'formative' and coalesce(cp.peso_participacion, 0) > 0) then coalesce((
                              select jsonb_agg(sm.fecha order by sm.fecha) from public.eval_sesiones_modulo(m.id) sm
                               where sm.fecha < v_hoy and exists (
                                 select 1 from public.matriculas x where x.salon_id = h.salon_id and x.estado = 'activa'
                                    and not exists (select 1 from public.eval_participaciones p where p.evaluacion_id = ev.id and p.sesion_id = sm.sesion_id and p.alumno_id = x.alumno_id)
                                    and not exists (select 1 from public.eval_part_excluidas(m.id, x.alumno_id) q where q.sesion_id = sm.sesion_id))), '[]'::jsonb) end,
                            'fin_modulo', (select max(sm.fecha) from public.eval_sesiones_modulo(m.id) sm),
                            'registradas', coalesce((
                              select jsonb_object_agg(u.unidad, jsonb_build_object('publicadas', u.pub, 'borradores', u.bor))
                                from (select k.unidad, count(*) filter (where k.estado = 'publicada') as pub, count(*) filter (where k.estado = 'borrador') as bor
                                        from public.eval_calificaciones k
                                        join public.matriculas x on x.alumno_id = k.alumno_id and x.salon_id = h.salon_id and x.estado = 'activa'
                                       where k.evaluacion_id = ev.id and (k.puntaje is not null or cp.tipo = 'participacion')
                                       group by k.unidad) u), '{}'::jsonb))
                          order by m.orden, cp.orden)
                     from public.eval_modulos m
                     join public.eval_evaluaciones ev on ev.modulo_id = m.id
                     join public.eval_componentes cp on cp.id = ev.componente_id
                    where m.salon_id = h.salon_id), '[]'::jsonb)) end, -- las notas son del titular
               'materiales_manual', c.materiales, 'notas_manual', c.notas, 'observaciones', c.observaciones)
             order by h.docente, h.salon), '[]'::jsonb)
        from public.horas_resumen(p_desde, p_hasta) h
        join public.docentes d on d.id = h.docente_id
        left join public.salones z on z.id = h.salon_id
        left join evidencia e on e.docente_id = h.docente_id and e.salon_id = h.salon_id
        left join public.revision_pago_curso c on c.docente_id = h.docente_id and c.desde = p_desde and c.grupo_id = h.salon_id),
    'revisiones', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from public.revision_pago r where r.desde = p_desde),
    -- Faltas registradas en Bonuses & Deductions (inasistencias y cancelaciones sin justificar).
    'faltas', (select coalesce(jsonb_agg(jsonb_build_object('docente_id', i.docente_id, 'fecha', i.fecha, 'nombre', t.nombre) order by i.fecha), '[]'::jsonb)
                 from public.apb_incidencias i join public.apb_tipos t on t.id = i.tipo_id
                where i.fecha between p_desde and p_hasta and i.estado in ('pendiente', 'aprobada')
                  and (t.categoria = 'inasistencia' or t.id like 'cancela%')));
end $$;

create or replace function public.guardar_revision_curso(p_docente uuid, p_desde date, p_grupo uuid, p_observaciones text, p_materiales boolean, p_notas boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (select public.es_admin()) then raise exception 'Solo administración revisa los pagos' using errcode = '42501'; end if;
  insert into public.revision_pago_curso (docente_id, desde, grupo_id, observaciones, materiales, notas)
  values (p_docente, p_desde, p_grupo, nullif(btrim(coalesce(p_observaciones, '')), ''), p_materiales, p_notas)
  on conflict (docente_id, desde, grupo_id) do update set observaciones = excluded.observaciones, materiales = excluded.materiales, notas = excluded.notas;
end $$;

-- p_solicitado true = se pidió al docente (conserva la primera fecha de envío).
create or replace function public.guardar_revision_pago(p_docente uuid, p_desde date, p_solicitado boolean, p_limite date, p_nueva date, p_descuento numeric) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (select public.es_admin()) then raise exception 'Solo administración revisa los pagos' using errcode = '42501'; end if;
  if p_nueva is not null and p_limite is not null and p_nueva < p_limite then raise exception 'La nueva fecha no puede ser anterior a la primera'; end if;
  insert into public.revision_pago (docente_id, desde, solicitado_at, fecha_limite, fecha_nueva, descuento_pct)
  values (p_docente, p_desde, case when p_solicitado then now() end, p_limite, p_nueva, coalesce(p_descuento, 0))
  on conflict (docente_id, desde) do update
     set solicitado_at = case when p_solicitado then coalesce(public.revision_pago.solicitado_at, now()) end,
         fecha_limite = excluded.fecha_limite, fecha_nueva = excluded.fecha_nueva, descuento_pct = excluded.descuento_pct;
end $$;

revoke execute on function public.revision_pagos(date, date), public.guardar_revision_curso(uuid, date, uuid, text, boolean, boolean),
  public.guardar_revision_pago(uuid, date, boolean, date, date, numeric) from public, anon;
grant execute on function public.revision_pagos(date, date), public.guardar_revision_curso(uuid, date, uuid, text, boolean, boolean),
  public.guardar_revision_pago(uuid, date, boolean, date, date, numeric) to authenticated;

commit;
