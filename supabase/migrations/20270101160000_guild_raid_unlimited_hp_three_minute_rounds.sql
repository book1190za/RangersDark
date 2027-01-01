-- Guild raid boss HP is non-depleting; each personal attack is time-limited.
create or replace function private.keep_guild_raid_boss_hp_unlimited()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.boss_hp_total := 9223372036854775807::bigint;
  new.boss_hp_remaining := 9223372036854775807::bigint;
  return new;
end;
$$;

drop trigger if exists guild_raid_scores_unlimited_boss_hp on public.guild_raid_scores;
create trigger guild_raid_scores_unlimited_boss_hp
before insert or update of boss_hp_total, boss_hp_remaining
on public.guild_raid_scores
for each row execute function private.keep_guild_raid_boss_hp_unlimited();

update public.guild_raid_scores s
set boss_hp_total = 9223372036854775807::bigint,
    boss_hp_remaining = 9223372036854775807::bigint
where s.cycle_id in (
  select id from public.guild_raid_cycles where status = 'active'
);

comment on function private.keep_guild_raid_boss_hp_unlimited() is
  'Keeps weekly guild raid boss HP non-depleting; rankings use accumulated damage and attempts are time-limited.';
