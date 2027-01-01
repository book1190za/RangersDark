-- Server-authoritative, replay-verified, turn-based guild raid battles.
create table if not exists public.player_guild_raid_battles (
  battle_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  cycle_id uuid not null references public.guild_raid_cycles(id) on delete cascade,
  guild_id uuid not null references public.guilds(id) on delete cascade,
  boss_id text not null references public.guild_boss_pool(id),
  team jsonb not null check (jsonb_typeof(team) = 'array'),
  seed bigint not null check (seed between 0 and 4294967295),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  finished_at timestamptz,
  result jsonb,
  unique (user_id, request_id),
  check (result is null or jsonb_typeof(result) = 'object')
);

alter table public.player_guild_raid_battles enable row level security;
revoke all on table public.player_guild_raid_battles from public, anon, authenticated;
grant all on table public.player_guild_raid_battles to service_role;
comment on table public.player_guild_raid_battles is 'One-use server-issued guild raid challenges with deterministic battle replay and idempotent result recording.';
create index if not exists player_guild_raid_battles_expiry_idx on public.player_guild_raid_battles(expires_at);

-- The Edge Function calls guild_raid_sync with its service-role key; that SECURITY INVOKER wrapper needs this private helper grant.
grant execute on function private.ensure_guild_raid_cycle() to service_role;

create or replace function private.player_guild_raid_start(
  p_user_id uuid,
  p_request_id uuid,
  p_boss_id text,
  p_team jsonb,
  p_seed bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member public.guild_members%rowtype;
  v_cycle public.guild_raid_cycles%rowtype;
  v_boss public.guild_boss_pool%rowtype;
  v_contribution public.guild_raid_contributions%rowtype;
  v_score public.guild_raid_scores%rowtype;
  v_existing public.player_guild_raid_battles%rowtype;
  v_battle public.player_guild_raid_battles%rowtype;
  v_cycle_id uuid;
  v_today date := (timezone('Asia/Bangkok', now()) - interval '22 hours')::date;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'server role required';
  end if;
  if p_user_id is null or p_request_id is null or p_boss_id is null or p_team is null
     or p_seed is null or p_seed < 0 or p_seed > 4294967295
     or jsonb_typeof(p_team) <> 'array'
     or jsonb_array_length(p_team) not between 1 and 3 then
    raise exception 'invalid guild raid challenge';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_team) x
    where coalesce(x->>'character_id', '') = ''
       or coalesce(x->>'class_id', '') = ''
       or coalesce(x->>'row', '') not in ('front', 'back')
       or coalesce((x->>'lane')::integer, -1) < 0
       or (x->>'row' = 'front' and (x->>'lane')::integer > 1)
       or (x->>'row' = 'back' and (x->>'lane')::integer > 2)
  ) then
    raise exception 'invalid guild raid team formation';
  end if;
  if (select count(distinct x->>'character_id') from jsonb_array_elements(p_team) x) <> jsonb_array_length(p_team)
     or (select count(distinct (x->>'row') || '-' || (x->>'lane')) from jsonb_array_elements(p_team) x) <> jsonb_array_length(p_team) then
    raise exception 'duplicate guild raid team character or slot';
  end if;

  -- Share-lock the active cycle so starts can proceed concurrently while weekly rollover waits.
  select id into v_cycle_id
  from public.guild_raid_cycles
  where status = 'active' and ends_at > now()
  order by starts_at desc
  limit 1
  for share;
  if v_cycle_id is null then
    v_cycle_id := private.ensure_guild_raid_cycle();
  end if;
  delete from public.player_guild_raid_battles where expires_at < now() - interval '14 days';

  select * into v_member
  from public.guild_members
  where user_id = p_user_id
  for update;
  if not found then raise exception 'เข้าร่วมกิลก่อนจึงจะลงกิลเรดได้'; end if;

  select * into strict v_cycle
  from public.guild_raid_cycles
  where id = v_cycle_id
  for share;
  if v_cycle.status <> 'active' or v_cycle.ends_at <= now() then
    raise exception 'กิลเรดรอบนี้สิ้นสุดแล้ว กรุณาโหลดข้อมูลใหม่';
  end if;
  select * into strict v_boss
  from public.guild_boss_pool
  where id = v_cycle.boss_id and is_active;
  if v_boss.id <> p_boss_id then
    raise exception 'บอสประจำสัปดาห์เปลี่ยนแล้ว กรุณาโหลดข้อมูลใหม่';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_team) x
    where not exists (
      select 1 from public.player_characters c
      where c.user_id = p_user_id and c.character_id = x->>'character_id'
    )
  ) then
    raise exception 'ทีมมีเรนเจอร์ที่บัญชีนี้ไม่ได้ครอบครอง';
  end if;

  select * into v_existing
  from public.player_guild_raid_battles
  where user_id = p_user_id and request_id = p_request_id
  for update;
  if found then
    if v_existing.boss_id <> p_boss_id or v_existing.team <> p_team then
      raise exception 'request id already used for another guild raid team';
    end if;
    if v_existing.finished_at is not null or v_existing.expires_at <= now() then
      raise exception 'guild raid challenge already consumed';
    end if;
    return jsonb_build_object(
      'battle_id', v_existing.battle_id, 'seed', v_existing.seed,
      'cycle_id', v_existing.cycle_id, 'boss_id', v_existing.boss_id,
      'idempotent', true
    );
  end if;

  -- Only completed attacks create a score row, so abandoned challenges cannot win the first-attack tie-break.
  select * into v_score
  from public.guild_raid_scores
  where cycle_id = v_cycle_id and guild_id = v_member.guild_id
  for update;
  if found and v_score.boss_hp_remaining <= 0 then
    raise exception 'กิลของคุณปราบบอสประจำสัปดาห์ได้แล้ว';
  end if;

  insert into public.guild_raid_contributions(cycle_id, guild_id, user_id, daily_date)
  values (v_cycle_id, v_member.guild_id, p_user_id, v_today)
  on conflict (cycle_id, user_id) do nothing;
  select * into strict v_contribution
  from public.guild_raid_contributions
  where cycle_id = v_cycle_id and user_id = p_user_id
  for update;
  if v_contribution.daily_date <> v_today then
    update public.guild_raid_contributions
    set daily_date = v_today, daily_attempts = 0, updated_at = now()
    where cycle_id = v_cycle_id and user_id = p_user_id
    returning * into v_contribution;
  end if;
  if v_contribution.daily_attempts >= 3 then
    raise exception 'ใช้สิทธิ์กิลเรดครบ 3 ครั้งวันนี้แล้ว กลับมาใหม่พรุ่งนี้';
  end if;
  update public.guild_raid_contributions
  set daily_attempts = daily_attempts + 1, daily_date = v_today, updated_at = now()
  where cycle_id = v_cycle_id and user_id = p_user_id;

  insert into public.player_guild_raid_battles(
    user_id, request_id, cycle_id, guild_id, boss_id, team, seed, expires_at
  )
  values (
    p_user_id, p_request_id, v_cycle_id, v_member.guild_id, v_boss.id,
    p_team, p_seed, now() + interval '60 minutes'
  )
  returning * into v_battle;

  return jsonb_build_object(
    'battle_id', v_battle.battle_id, 'seed', v_battle.seed,
    'cycle_id', v_battle.cycle_id, 'boss_id', v_battle.boss_id,
    'daily_attempts', v_contribution.daily_attempts + 1,
    'daily_limit', 3, 'idempotent', false
  );
end;
$$;

create or replace function private.player_guild_raid_finish(
  p_user_id uuid,
  p_battle_id uuid,
  p_damage bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_battle public.player_guild_raid_battles%rowtype;
  v_member public.guild_members%rowtype;
  v_guild public.guilds%rowtype;
  v_cycle public.guild_raid_cycles%rowtype;
  v_cycle_id uuid;
  v_hp_total bigint;
  v_score public.guild_raid_scores%rowtype;
  v_contribution public.guild_raid_contributions%rowtype;
  v_damage bigint;
  v_remaining bigint;
  v_result jsonb;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'server role required';
  end if;
  if p_user_id is null or p_battle_id is null or p_damage is null or p_damage < 0 or p_damage > 1000000000 then
    raise exception 'invalid guild raid result';
  end if;

  -- Read the challenge cycle, then take a compatible shared cycle lock before row locks.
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
  v_hp_total := least(150000::bigint, greatest(3000::bigint, v_guild.member_count::bigint * 3000));
  insert into public.guild_raid_scores(cycle_id, guild_id, damage, boss_hp_remaining, boss_hp_total)
  values (v_battle.cycle_id, v_battle.guild_id, 0, v_hp_total, v_hp_total)
  on conflict (cycle_id, guild_id) do nothing;
  select * into strict v_score
  from public.guild_raid_scores
  where cycle_id = v_battle.cycle_id and guild_id = v_battle.guild_id
  for update;
  select * into strict v_contribution
  from public.guild_raid_contributions
  where cycle_id = v_battle.cycle_id and user_id = p_user_id
  for update;

  -- Preserve the existing raid balance cap: at most 20,000 server-calculated damage per attempt.
  v_damage := least(p_damage, 20000::bigint, v_score.boss_hp_remaining);
  v_remaining := greatest(0, v_score.boss_hp_remaining - v_damage);

  update public.guild_raid_contributions
  set damage = damage + v_damage,
      attacks = attacks + 1,
      updated_at = now()
  where cycle_id = v_battle.cycle_id and user_id = p_user_id
  returning * into v_contribution;

  update public.guild_raid_scores
  set damage = damage + v_damage,
      boss_hp_remaining = v_remaining,
      attacks = attacks + 1,
      updated_at = now()
  where cycle_id = v_battle.cycle_id and guild_id = v_battle.guild_id;

  update public.guilds set raid_points = raid_points + v_damage where id = v_battle.guild_id;
  update public.guild_members set last_active_at = now() where user_id = p_user_id;

  v_result := jsonb_build_object(
    'battle_id', v_battle.battle_id, 'won', true, 'damage', v_damage,
    'remaining_hp', v_remaining, 'boss_hp', v_score.boss_hp_total,
    'cycle_id', v_battle.cycle_id,
    'daily_attempts', v_contribution.daily_attempts, 'daily_limit', 3
  );
  update public.player_guild_raid_battles
  set finished_at = now(), result = v_result
  where battle_id = p_battle_id and user_id = p_user_id;
  return v_result;
end;
$$;

create or replace function private.player_guild_raid_fail(
  p_user_id uuid,
  p_battle_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_battle public.player_guild_raid_battles%rowtype;
  v_result jsonb;
  v_attempts integer;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'server role required';
  end if;
  select * into v_battle
  from public.player_guild_raid_battles
  where battle_id = p_battle_id and user_id = p_user_id
  for update;
  if not found then raise exception 'guild raid challenge not found'; end if;
  if v_battle.result is not null then return v_battle.result; end if;
  if v_battle.finished_at is not null then raise exception 'guild raid challenge already consumed'; end if;
  select daily_attempts into v_attempts
  from public.guild_raid_contributions
  where cycle_id = v_battle.cycle_id and user_id = p_user_id;
  v_result := jsonb_build_object(
    'battle_id', v_battle.battle_id, 'won', false, 'damage', 0,
    'remaining_hp', null, 'boss_hp', null, 'cycle_id', v_battle.cycle_id,
    'daily_attempts', coalesce(v_attempts, 0), 'daily_limit', 3
  );
  update public.player_guild_raid_battles
  set finished_at = now(), result = v_result
  where battle_id = p_battle_id and user_id = p_user_id;
  return v_result;
end;
$$;

create or replace function public.player_guild_raid_start(
  p_user_id uuid, p_request_id uuid, p_boss_id text, p_team jsonb, p_seed bigint
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.player_guild_raid_start(p_user_id, p_request_id, p_boss_id, p_team, p_seed);
$$;

create or replace function public.player_guild_raid_finish(p_user_id uuid, p_battle_id uuid, p_damage bigint)
returns jsonb
language sql
security invoker
set search_path = ''
as $$ select private.player_guild_raid_finish(p_user_id, p_battle_id, p_damage); $$;

create or replace function public.player_guild_raid_fail(p_user_id uuid, p_battle_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $$ select private.player_guild_raid_fail(p_user_id, p_battle_id); $$;

revoke all on function private.player_guild_raid_start(uuid, uuid, text, jsonb, bigint) from public, anon, authenticated;
revoke all on function private.player_guild_raid_finish(uuid, uuid, bigint) from public, anon, authenticated;
revoke all on function private.player_guild_raid_fail(uuid, uuid) from public, anon, authenticated;
grant usage on schema private to service_role;
grant execute on function private.player_guild_raid_start(uuid, uuid, text, jsonb, bigint) to service_role;
grant execute on function private.player_guild_raid_finish(uuid, uuid, bigint) to service_role;
grant execute on function private.player_guild_raid_fail(uuid, uuid) to service_role;

revoke all on function public.player_guild_raid_start(uuid, uuid, text, jsonb, bigint) from public, anon, authenticated;
revoke all on function public.player_guild_raid_finish(uuid, uuid, bigint) from public, anon, authenticated;
revoke all on function public.player_guild_raid_fail(uuid, uuid) from public, anon, authenticated;
grant execute on function public.player_guild_raid_start(uuid, uuid, text, jsonb, bigint) to service_role;
grant execute on function public.player_guild_raid_finish(uuid, uuid, bigint) to service_role;
grant execute on function public.player_guild_raid_fail(uuid, uuid) to service_role;
