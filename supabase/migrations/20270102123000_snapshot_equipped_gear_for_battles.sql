-- Freeze equipped gear when a campaign or guild raid challenge is issued.
-- The authoritative replay uses the exact loadout that was active at battle start.
alter table public.player_stage_battles
  add column if not exists gear_snapshot jsonb;

alter table public.player_guild_raid_battles
  add column if not exists gear_snapshot jsonb;

alter table public.player_stage_battles
  drop constraint if exists player_stage_battles_gear_snapshot_check;
alter table public.player_stage_battles
  add constraint player_stage_battles_gear_snapshot_check
  check (gear_snapshot is null or jsonb_typeof(gear_snapshot) = 'object');

alter table public.player_guild_raid_battles
  drop constraint if exists player_guild_raid_battles_gear_snapshot_check;
alter table public.player_guild_raid_battles
  add constraint player_guild_raid_battles_gear_snapshot_check
  check (gear_snapshot is null or jsonb_typeof(gear_snapshot) = 'object');
