-- Expose a tightly permissioned PostgREST RPC wrapper for code redemption.
-- The implementation stays in the private schema; only service_role can execute
-- this public wrapper, and the implementation independently checks the JWT role.
create or replace function public.player_redeem_code(p_user_id uuid, p_code text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'server role required';
  end if;
  return private.player_redeem_code(p_user_id, p_code);
end;
$$;

revoke all on function public.player_redeem_code(uuid, text) from public, anon, authenticated;
grant execute on function public.player_redeem_code(uuid, text) to service_role;

notify pgrst, 'reload schema';
