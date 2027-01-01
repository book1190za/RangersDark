-- Keep the exposed PostgREST wrapper SECURITY INVOKER.
-- The actual data access remains inside a non-exposed SECURITY DEFINER routine.
grant usage on schema private to authenticated;
grant execute on function private.player_progress_sync() to authenticated;

create or replace function public.player_progress_sync()
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.player_progress_sync();
$$;

revoke all on function public.player_progress_sync() from public, anon;
grant execute on function public.player_progress_sync() to authenticated;
