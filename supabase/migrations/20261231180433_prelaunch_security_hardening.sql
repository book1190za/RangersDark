-- Pre-launch hardening: remove anonymous table grants and block client-forged raid damage.
-- Player saves remain readable/writable only by their authenticated owner until
-- server-authoritative progression replaces the legacy client-sync format.
revoke all privileges on table public.player_saves from anon;
grant select, insert, update on table public.player_saves to authenticated;
revoke delete, truncate, references, trigger on table public.player_saves from authenticated;

revoke all privileges on table
  public.guilds,
  public.guild_members,
  public.guild_boss_pool,
  public.guild_raid_cycles,
  public.guild_raid_scores,
  public.guild_raid_contributions,
  public.guild_raid_rewards
from anon;

grant select on table
  public.guilds,
  public.guild_members,
  public.guild_boss_pool,
  public.guild_raid_cycles,
  public.guild_raid_scores,
  public.guild_raid_contributions,
  public.guild_raid_rewards
to authenticated;

-- Guild raid combat currently runs in the browser. Until the same battle is
-- replayed and verified server-side, no client may submit a damage number.
revoke all on function public.guild_raid_attack(bigint) from public, anon, authenticated;
revoke all on function private.guild_raid_attack(bigint) from public, anon, authenticated;

-- Keep the function definitions for controlled migration/rollback, but make
-- them non-callable from the public Data API. A future server-owned combat
-- endpoint will be granted separately after deterministic replay validation.
