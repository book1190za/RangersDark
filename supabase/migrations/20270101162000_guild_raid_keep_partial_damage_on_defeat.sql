-- Preserve the damage a player dealt even if the guild raid party is defeated.
-- The battle outcome is stored separately from whether the contribution was recorded.
create or replace function private.player_guild_raid_finish(
  p_user_id uuid,
  p_battle_id uuid,
  p_damage bigint,
  p_battle_won boolean
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_battle public.player_guild_raid_battles%rowtype;
  v_member public.guild_members%rowtype;
  v_guild public.guilds%rowtype;
  v_cycle public.guild_raid_cycles%rowtype;
  v_cycle_id uuid;
  v_score public.guild_raid_scores%rowtype;
  v_contribution public.guild_raid_contributions%rowtype;
  v_damage bigint;
  v_unlimited_hp constant bigint := 9223372036854775807;
  v_result jsonb;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'server role required';
  end if;
  if p_user_id is null or p_battle_id is null or p_damage is null
     or p_damage < 0 or p_damage > 1000000000 or p_battle_won is null then
    raise exception 'invalid guild raid result';
  end if;

  select cycle_id into v_cycle_id
  from public.player_guild_raid_battles
  where battle_id = p_battle_id and user_id = p_user_id;
  if not found then raise exception 'guild raid challenge not found'; end if;

  select * into strict v_cycle
  from public.guild_raid_cycles
  where id = v_cycle_id
  for share;

  select * into v_battle
  from public.player_guild_raid_battles
  where battle_id = p_battle_id and user_id = p_user_id
  for update;
  if not found then raise exception 'guild raid challenge not found'; end if;
  if v_battle.result is not null then return v_battle.result; end if;
  if v_battle.finished_at is not null or v_battle.expires_at <= now() then
    raise exception 'guild raid challenge expired or consumed';
  end if;

  select * into v_member
  from public.guild_members
  where user_id = p_user_id and guild_id = v_battle.guild_id
  for update;
  if not found then raise exception 'คุณไม่ได้เป็นสมาชิกกิลนี้แล้ว'; end if;
  if v_cycle.status <> 'active' or v_cycle.ends_at <= now() or v_cycle.boss_id <> v_battle.boss_id then
    raise exception 'กิลเรดรอบนี้สิ้นสุดหรือเปลี่ยนบอสแล้ว';
  end if;

  select * into strict v_guild
  from public.guilds
  where id = v_battle.guild_id
  for update;

  insert into public.guild_raid_scores(cycle_id, guild_id, damage, boss_hp_remaining, boss_hp_total)
  values (v_battle.cycle_id, v_battle.guild_id, 0, v_unlimited_hp, v_unlimited_hp)
  on conflict (cycle_id, guild_id) do nothing;

  select * into strict v_score
  from public.guild_raid_scores
  where cycle_id = v_battle.cycle_id and guild_id = v_battle.guild_id
  for update;

  select * into strict v_contribution
  from public.guild_raid_contributions
  where cycle_id = v_battle.cycle_id and user_id = p_user_id
  for update;

  -- Cap damage per attempt, but never cap it by a shared/depleting boss HP pool.
  v_damage := least(p_damage, 20000::bigint);

  update public.guild_raid_contributions
  set damage = damage + v_damage,
      attacks = attacks + 1,
      updated_at = now()
  where cycle_id = v_battle.cycle_id and user_id = p_user_id
  returning * into v_contribution;

  update public.guild_raid_scores
  set damage = damage + v_damage,
      boss_hp_remaining = v_unlimited_hp,
      boss_hp_total = v_unlimited_hp,
      attacks = attacks + 1,
      updated_at = now()
  where cycle_id = v_battle.cycle_id and guild_id = v_battle.guild_id;

  update public.guilds set raid_points = raid_points + v_damage where id = v_battle.guild_id;
  update public.guild_members set last_active_at = now() where user_id = p_user_id;

  v_result := jsonb_build_object(
    'battle_id', v_battle.battle_id,
    'won', p_battle_won,
    'recorded', true,
    'damage', v_damage,
    'remaining_hp', v_unlimited_hp,
    'boss_hp', v_unlimited_hp,
    'cycle_id', v_battle.cycle_id,
    'daily_attempts', v_contribution.daily_attempts,
    'daily_limit', 3
  );

  update public.player_guild_raid_battles
  set finished_at = now(), result = v_result
  where battle_id = p_battle_id and user_id = p_user_id;

  return v_result;
end;
$function$;

create or replace function public.player_guild_raid_finish(
  p_user_id uuid,
  p_battle_id uuid,
  p_damage bigint,
  p_battle_won boolean
)
returns jsonb
language sql
set search_path to ''
as $function$
  select private.player_guild_raid_finish(p_user_id, p_battle_id, p_damage, p_battle_won);
$function$;

revoke all on function public.player_guild_raid_finish(uuid, uuid, bigint, boolean) from public, anon, authenticated;
grant execute on function public.player_guild_raid_finish(uuid, uuid, bigint, boolean) to service_role;
revoke all on function private.player_guild_raid_finish(uuid, uuid, bigint, boolean) from public, anon, authenticated;
grant execute on function private.player_guild_raid_finish(uuid, uuid, bigint, boolean) to service_role;
