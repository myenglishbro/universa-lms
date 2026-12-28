-- UNIVERSA · Comentario general por docente en la revisión previa al pago (sale en el reporte para el área de pagos).
-- Repetible. Requiere 20270122100000. Aplicar con `supabase db query --remote --yes --file` (nunca db push).

begin;

alter table public.revision_pago add column if not exists comentario text check (length(comentario) <= 1000);

create or replace function public.guardar_revision_comentario(p_docente uuid, p_desde date, p_comentario text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (select public.es_admin()) then raise exception 'Solo administración revisa los pagos' using errcode = '42501'; end if;
  insert into public.revision_pago (docente_id, desde, comentario)
  values (p_docente, p_desde, nullif(btrim(coalesce(p_comentario, '')), ''))
  on conflict (docente_id, desde) do update set comentario = excluded.comentario;
end $$;

revoke execute on function public.guardar_revision_comentario(uuid, date, text) from public, anon;
grant execute on function public.guardar_revision_comentario(uuid, date, text) to authenticated;

commit;
