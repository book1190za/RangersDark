-- Keep the pre-request guard outside exposed API schemas. The guard is
-- callable by PostgREST's request roles, but private schema objects are not
-- exposed as RPC endpoints.
drop function if exists public.enforce_guest_account_expiry();

-- The anon role needs schema usage only to run the configured pre-request
-- function. Revoke the one existing private helper that was otherwise
-- executable by anon; it is not needed by anonymous clients.
revoke execute on function private.keep_guild_raid_boss_hp_unlimited() from anon;

grant usage on schema private to anon, authenticated, authenticator, service_role;
grant execute on function private.enforce_guest_account_expiry() to anon, authenticated, authenticator, service_role;

alter role authenticator set pgrst.db_pre_request = 'private.enforce_guest_account_expiry';
notify pgrst, 'reload config';
