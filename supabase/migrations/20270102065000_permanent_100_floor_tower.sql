-- Permanent, server-authoritative 100-floor tower progression.
create table if not exists public.player_tower_battles (
  battle_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  floor_no integer not null check (floor_no between 1 and 100),
  team jsonb not null check (jsonb_typeof(team) = 'array'),
  seed bigint not null check (seed between 0 and 4294967295),
  gear_snapshot jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  finished_at timestamptz,
  result jsonb,
  unique (user_id, request_id),
  check (result is null or jsonb_typeof(result) = 'object')
);

create table if not exists public.player_tower_clears (
  user_id uuid not null references auth.users(id) on delete cascade,
  floor_no integer not null check (floor_no between 1 and 100),
  battle_id uuid not null unique references public.player_tower_battles(battle_id),
  cleared_at timestamptz not null default now(),
  primary key (user_id, floor_no)
);

create index if not exists player_tower_battles_user_created_idx
  on public.player_tower_battles(user_id, created_at desc);
create unique index if not exists player_tower_one_active_battle_per_user
  on public.player_tower_battles(user_id)
  where finished_at is null;

alter table public.player_tower_battles enable row level security;
alter table public.player_tower_clears enable row level security;
revoke all on table public.player_tower_battles, public.player_tower_clears from public, anon, authenticated;
grant all on table public.player_tower_battles, public.player_tower_clears to service_role;

comment on table public.player_tower_battles is 'Server-issued, single-use challenges for permanent 100-floor tower battles.';
comment on table public.player_tower_clears is 'Permanent first-clear record for each tower floor; never reset by daily or weekly schedules.';

create or replace function public.player_tower_sync(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_highest integer;
  v_clears jsonb;
  v_active jsonb;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'server role required';
  end if;
  update public.player_tower_battles
  set finished_at = now(), result = jsonb_build_object('won', false, 'expired', true, 'floor', floor_no)
  where user_id = p_user_id and finished_at is null and expires_at <= now();

  select coalesce(max(floor_no), 0) into v_highest
  from public.player_tower_clears where user_id = p_user_id;
  select coalesce(jsonb_agg(jsonb_build_object(
    'floor', floor_no, 'cleared_at', cleared_at
  ) order by floor_no), '[]'::jsonb) into v_clears
  from public.player_tower_clears where user_id = p_user_id;
  select case when b.battle_id is null then null else jsonb_build_object(
    'battle_id', b.battle_id, 'floor', b.floor_no, 'expires_at', b.expires_at
  ) end into v_active
  from (select 1) seed
  left join lateral (
    select battle_id, floor_no, expires_at
    from public.player_tower_battles
    where user_id = p_user_id and finished_at is null and expires_at > now()
    order by created_at desc limit 1
  ) b on true;
  return jsonb_build_object('highest_floor', v_highest, 'clears', v_clears, 'active_battle', v_active);
end;
$$;

create or replace function public.player_tower_start(
  p_user_id uuid,
  p_request_id uuid,
  p_floor_no integer,
  p_team jsonb,
  p_seed bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.player_tower_battles%rowtype;
  v_active public.player_tower_battles%rowtype;
  v_highest integer;
  v_battle public.player_tower_battles%rowtype;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'server role required';
  end if;
  if p_user_id is null or p_request_id is null
    or p_floor_no is null or p_floor_no not between 1 and 100
    or p_seed is null or p_seed < 0 or p_seed > 4294967295
    or jsonb_typeof(p_team) <> 'array'
    or jsonb_array_length(p_team) not between 1 and 4 then
    raise exception 'invalid tower challenge';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_team) x
    where coalesce(x->>'character_id', '') = ''
      or coalesce(x->>'class_id', '') = ''
      or coalesce(x->>'row', '') not in ('front', 'back')
      or coalesce((x->>'lane')::integer, -1) < 0
      or (x->>'row' = 'front' and (x->>'lane')::integer > 1)
      or (x->>'row' = 'back' and (x->>'lane')::integer > 1)
  ) then raise exception 'invalid team formation'; end if;
  if (select count(distinct x->>'character_id') from jsonb_array_elements(p_team) x) <> jsonb_array_length(p_team)
    or (select count(distinct (x->>'row') || '-' || (x->>'lane')) from jsonb_array_elements(p_team) x) <> jsonb_array_length(p_team) then
    raise exception 'duplicate team character or slot';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_team) x
    where not exists (select 1 from public.player_characters c
      where c.user_id = p_user_id and c.character_id = x->>'character_id')
  ) then raise exception 'team contains an unowned character'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
  select * into v_existing from public.player_tower_battles
  where user_id = p_user_id and request_id = p_request_id for update;
  if found then
    if v_existing.floor_no <> p_floor_no or v_existing.team <> p_team then
      raise exception 'request id already used for another tower floor or team';
    end if;
    if v_existing.finished_at is not null or v_existing.expires_at <= now() then
      raise exception 'tower challenge already consumed or expired';
    end if;
    return jsonb_build_object('battle_id', v_existing.battle_id, 'seed', v_existing.seed,
      'floor', v_existing.floor_no, 'expires_at', v_existing.expires_at, 'idempotent', true);
  end if;

  select coalesce(max(floor_no), 0) into v_highest
  from public.player_tower_clears where user_id = p_user_id;
  if exists (select 1 from public.player_tower_clears where user_id = p_user_id and floor_no = p_floor_no) then
    raise exception 'ชั้นนี้ผ่านแล้ว ไม่สามารถเล่นซ้ำได้';
  end if;
  if p_floor_no <> v_highest + 1 then
    raise exception 'ต้องผ่านชั้นก่อนหน้าตามลำดับก่อน';
  end if;
  select * into v_active from public.player_tower_battles
  where user_id = p_user_id and finished_at is null and expires_at > now()
  order by created_at desc limit 1 for update;
  if found then raise exception 'มีการต่อสู้หอคอยค้างอยู่ กรุณากลับไปเล่นรายการเดิมก่อน'; end if;

  insert into public.player_tower_battles(user_id, request_id, floor_no, team, seed, expires_at)
  values (p_user_id, p_request_id, p_floor_no, p_team, p_seed, now() + interval '60 minutes')
  returning * into v_battle;
  return jsonb_build_object('battle_id', v_battle.battle_id, 'seed', v_battle.seed,
    'floor', v_battle.floor_no, 'expires_at', v_battle.expires_at, 'idempotent', false);
end;
$$;

create or replace function public.player_tower_finish(p_user_id uuid, p_battle_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_battle public.player_tower_battles%rowtype;
  v_profile public.player_profiles%rowtype;
  v_floor integer;
  v_gold bigint;
  v_gems bigint;
  v_exp bigint;
  v_item text;
  v_item_qty integer;
  v_level integer;
  v_tier integer;
  v_profile_exp bigint;
  v_energy integer;
  v_energy_max integer;
  v_next_exp bigint;
  v_bonus integer := 0;
  v_rewards jsonb;
  v_result jsonb;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then raise exception 'server role required'; end if;
  select * into v_battle from public.player_tower_battles
  where battle_id = p_battle_id and user_id = p_user_id for update;
  if not found then raise exception 'tower challenge not found'; end if;
  if v_battle.result is not null then return v_battle.result; end if;
  if v_battle.finished_at is not null or v_battle.expires_at <= now() then
    raise exception 'tower challenge expired or already consumed';
  end if;
  if exists (select 1 from public.player_tower_clears where user_id = p_user_id and floor_no = v_battle.floor_no) then
    raise exception 'ชั้นนี้ได้รับรางวัลไปแล้ว ไม่สามารถรับซ้ำได้';
  end if;
  if v_battle.floor_no <> (select coalesce(max(floor_no), 0) + 1 from public.player_tower_clears where user_id = p_user_id) then
    raise exception 'tower progression changed; refresh tower data';
  end if;

  v_floor := v_battle.floor_no;
  v_gold := 150 + v_floor * 35;
  v_exp := 80 + v_floor * 15;
  v_gems := case when v_floor = 100 then 300
    when v_floor % 10 = 0 then 20 + (v_floor / 10) * 8
    when v_floor % 5 = 0 then 5 + (v_floor / 5) * 2 else 0 end;
  v_item := case when v_floor % 10 = 0 then 'advanced_stone'
    when v_floor % 5 = 0 then 'basic_stone' else 'exp_tome' end;
  v_item_qty := case when v_floor % 10 = 0 then 2 + (v_floor / 20)
    when v_floor % 5 = 0 then 1 + (v_floor / 25) else 1 end;

  insert into public.player_profiles(user_id) values (p_user_id) on conflict (user_id) do nothing;
  select * into strict v_profile from public.player_profiles where user_id = p_user_id for update;
  v_level := v_profile.level;
  v_tier := v_profile.account_tier;
  v_profile_exp := v_profile.exp + v_exp;
  v_energy := v_profile.energy;
  while v_profile_exp >= (100 + greatest(0, v_level - 1) * 80) loop
    v_next_exp := 100 + greatest(0, v_level - 1) * 80;
    v_profile_exp := v_profile_exp - v_next_exp;
    v_level := v_level + 1;
    if v_level > 100 then
      v_tier := v_tier + 1;
      v_level := 1;
      v_bonus := v_bonus + 20;
    elsif v_level % 5 = 0 then
      v_bonus := v_bonus + 5;
    end if;
  end loop;
  v_energy_max := 64 + ((v_level - 1) + v_tier * 100) * 2;
  v_energy := least(v_energy_max, v_energy + greatest(0, v_energy_max - v_profile.energy_max) + v_bonus);
  update public.player_profiles set
    level = v_level, account_tier = v_tier, exp = v_profile_exp,
    gold = gold + v_gold, gems = gems + v_gems,
    energy = v_energy, energy_max = v_energy_max, updated_at = now()
  where user_id = p_user_id;

  insert into public.player_inventory(user_id, item_id, quantity)
  values (p_user_id, v_item, v_item_qty)
  on conflict (user_id, item_id) do update
    set quantity = public.player_inventory.quantity + excluded.quantity, updated_at = now();

  insert into public.player_tower_clears(user_id, floor_no, battle_id)
  values (p_user_id, v_floor, v_battle.battle_id);

  update public.player_tower_battles set finished_at = now() where battle_id = v_battle.battle_id;
  v_rewards := jsonb_build_object('gold', v_gold, 'gems', v_gems, 'account_exp', v_exp,
    'item_id', v_item, 'item_quantity', v_item_qty, 'floor', v_floor,
    'boss_floor', v_floor % 10 = 0, 'final_floor', v_floor = 100);
  select to_jsonb(p) into v_result from public.player_profiles p where p.user_id = p_user_id;
  v_result := jsonb_build_object('won', true, 'first_clear', true, 'rewards', v_rewards,
    'profile', v_result, 'highest_floor', v_floor);
  update public.player_tower_battles set result = v_result where battle_id = v_battle.battle_id;
  return v_result;
end;
$$;

create or replace function public.player_tower_fail(p_user_id uuid, p_battle_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_battle public.player_tower_battles%rowtype;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then raise exception 'server role required'; end if;
  select * into v_battle from public.player_tower_battles
  where battle_id = p_battle_id and user_id = p_user_id for update;
  if not found then raise exception 'tower challenge not found'; end if;
  if v_battle.result is not null then return v_battle.result; end if;
  if v_battle.finished_at is null then
    update public.player_tower_battles set finished_at = now(),
      result = jsonb_build_object('won', false, 'floor', v_battle.floor_no, 'rewards', null)
    where battle_id = p_battle_id;
  end if;
  return jsonb_build_object('won', false, 'floor', v_battle.floor_no, 'rewards', null);
end;
$$;

revoke all on function public.player_tower_sync(uuid), public.player_tower_start(uuid, uuid, integer, jsonb, bigint),
  public.player_tower_finish(uuid, uuid), public.player_tower_fail(uuid, uuid) from public, anon, authenticated;
grant execute on function public.player_tower_sync(uuid), public.player_tower_start(uuid, uuid, integer, jsonb, bigint),
  public.player_tower_finish(uuid, uuid), public.player_tower_fail(uuid, uuid) to service_role;
