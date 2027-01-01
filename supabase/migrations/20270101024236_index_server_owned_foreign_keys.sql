-- Add covering indexes for server-owned foreign keys flagged by Supabase Database Linter.
-- These indexes support joins and parent-row deletes without changing access policies or data.
create index if not exists player_gear_template_id_idx
  on public.player_gear (template_id);

create index if not exists player_guild_raid_battles_boss_id_idx
  on public.player_guild_raid_battles (boss_id);

create index if not exists player_guild_raid_battles_cycle_id_idx
  on public.player_guild_raid_battles (cycle_id);

create index if not exists player_guild_raid_battles_guild_id_idx
  on public.player_guild_raid_battles (guild_id);
