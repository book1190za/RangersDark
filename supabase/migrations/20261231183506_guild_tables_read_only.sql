-- Guild records are read-only through PostgREST. All mutations must go through
-- vetted SECURITY DEFINER RPCs; browser clients cannot insert scores/contributions.
revoke all privileges on table
  public.guilds,
  public.guild_members,
  public.guild_boss_pool,
  public.guild_raid_cycles,
  public.guild_raid_scores,
  public.guild_raid_contributions,
  public.guild_raid_rewards
from anon, authenticated;

grant select on table
  public.guilds,
  public.guild_members,
  public.guild_boss_pool,
  public.guild_raid_cycles,
  public.guild_raid_scores,
  public.guild_raid_contributions,
  public.guild_raid_rewards
to authenticated;
