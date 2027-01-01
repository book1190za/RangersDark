-- Keep the private trigger helper inaccessible to API roles even after
-- granting schema usage to anon for the private pre-request guard.
revoke execute on function private.keep_guild_raid_boss_hp_unlimited() from public, anon;
