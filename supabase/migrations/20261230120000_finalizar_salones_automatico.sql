-- UNIVERSA · Los salones terminados pasan solos a «Finalizado» (y con eso el docente queda libre para otro curso).
--
--  * Un salón «En curso» se finaliza solo cuando YA se dictó todo: tiene total de sesiones definido, las sesiones realizadas alcanzan
--    ese total y no queda ninguna clase programada (ni regular, ni de recuperación, ni extra). Es la misma condición con la que la pantalla
--    ya avisaba «All sessions have been held».
--  * NO se finaliza por fecha vencida sola: si faltan clases por dictar o registrar, el salón sigue activo y se revisa a mano.
--  * Finalizado = libera al docente en el buscador y en la asignación, y el salón deja de admitir matrículas nuevas (no borra las existentes).
--  * Sigue sin pg_cron: la corre la pantalla de Salones al cargar (cada pocos minutos) y solo con un usuario administrador. Repetible.
--
-- Aplicar con `supabase db query --remote --yes --file` (nunca db push).

begin;

create or replace function public.sincronizar_estados_salones() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer; v_f integer;
begin
  if not (select public.es_admin()) then return 0; end if;
  update public.salones set estado = 'en_curso'
   where estado = 'pendiente' and archivado_at is null and fecha_inicio <= public.hoy_lima();
  get diagnostics v_n = row_count;

  update public.salones s set estado = 'finalizado'
   where s.estado = 'en_curso' and s.archivado_at is null
     and exists (
       select 1 from public.salon_progreso p
        where p.salon_id = s.id and p.total_sesiones > 0 and p.realizadas >= p.total_sesiones and p.programadas = 0
     )
     and not exists (select 1 from public.salon_sesiones q where q.salon_id = s.id and q.estado = 'programada');
  get diagnostics v_f = row_count;
  return v_n + v_f;
end $$;

revoke execute on function public.sincronizar_estados_salones() from public, anon;
grant execute on function public.sincronizar_estados_salones() to authenticated;

commit;
