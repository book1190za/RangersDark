-- Server-authoritative campaign challenges, clear rewards and inventory.
create table if not exists public.player_stage_battles (
  battle_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  stage_id text not null,
  chapter integer not null check (chapter > 0),
  stage_order integer not null check (stage_order > 0),
  previous_stage_id text,
  team jsonb not null check (jsonb_typeof(team) = 'array'),
  seed bigint not null check (seed between 0 and 4294967295),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  finished_at timestamptz,
  result jsonb,
  unique (user_id, request_id),
  check (result is null or jsonb_typeof(result) = 'object')
);

create table if not exists public.player_stage_clears (
  user_id uuid not null references auth.users(id) on delete cascade,
  stage_id text not null,
  chapter integer not null check (chapter > 0),
  stage_order integer not null check (stage_order > 0),
  cleared_at timestamptz not null default now(),
  primary key (user_id, stage_id)
);

create table if not exists public.player_inventory (
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null check (item_id in ('exp_tome', 'basic_stone', 'advanced_stone')),
  quantity integer not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

alter table public.player_stage_battles enable row level security;
alter table public.player_stage_clears enable row level security;
alter table public.player_inventory enable row level security;
revoke all on table public.player_stage_battles from public, anon, authenticated;
revoke all on table public.player_stage_clears from public, anon, authenticated;
revoke all on table public.player_inventory from public, anon, authenticated;
grant all on table public.player_stage_battles to service_role;
grant all on table public.player_stage_clears to service_role;
grant all on table public.player_inventory to service_role;

comment on table public.player_stage_battles is 'Single-use server-issued campaign battle challenges and idempotent reward results.';
comment on table public.player_stage_clears is 'Canonical server-owned campaign unlock and first-clear state.';
comment on table public.player_inventory is 'Canonical server-owned campaign consumable and enhancement material inventory.';

create or replace function private.player_stage_start(
  p_user_id uuid,
  p_request_id uuid,
  p_stage_id text,
  p_chapter integer,
  p_stage_order integer,
  p_previous_stage_id text,
  p_team jsonb,
  p_seed bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.player_stage_battles%rowtype;
  v_profile public.player_profiles%rowtype;
  v_now timestamptz := now();
  v_recovered integer;
  v_gained integer;
  v_energy_time timestamptz;
  v_cost integer;
  v_battle public.player_stage_battles%rowtype;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'server role required';
  end if;
  if p_user_id is null or p_request_id is null
     or p_stage_id is null or length(p_stage_id) not between 1 and 100
     or p_chapter is null or p_chapter < 1
     or p_stage_order is null or p_stage_order < 1
     or p_seed is null or p_seed < 0 or p_seed > 4294967295
     or jsonb_typeof(p_team) <> 'array'
     or jsonb_array_length(p_team) not between 1 and 3 then
    raise exception 'invalid stage challenge';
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
    raise exception 'invalid team formation';
  end if;
  if (select count(distinct x->>'character_id') from jsonb_array_elements(p_team) x) <> jsonb_array_length(p_team)
     or (select count(distinct (x->>'row') || '-' || (x->>'lane')) from jsonb_array_elements(p_team) x) <> jsonb_array_length(p_team) then
    raise exception 'duplicate team character or slot';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_team) x
    where not exists (
      select 1 from public.player_characters c
      where c.user_id = p_user_id and c.character_id = x->>'character_id'
    )
  ) then
    raise exception 'team contains an unowned character';
  end if;

  select * into v_existing
  from public.player_stage_battles
  where user_id = p_user_id and request_id = p_request_id
  for update;
  if found then
    if v_existing.stage_id <> p_stage_id or v_existing.team <> p_team then
      raise exception 'request id already used for another stage team';
    end if;
    if v_existing.finished_at is not null then
      raise exception 'stage challenge already finished';
    end if;
    return jsonb_build_object(
      'battle_id', v_existing.battle_id,
      'seed', v_existing.seed,
      'expires_at', v_existing.expires_at,
      'stage_id', v_existing.stage_id,
      'idempotent', true
    );
  end if;

  if p_previous_stage_id is not null and not exists (
    select 1 from public.player_stage_clears c
    where c.user_id = p_user_id and c.stage_id = p_previous_stage_id
  ) then
    raise exception 'previous stage has not been cleared';
  end if;

  insert into public.player_profiles(user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;
  insert into public.player_characters(user_id, character_id, acquisition_source)
  values (p_user_id, 'brown', 'starter'), (p_user_id, 'cony', 'starter'), (p_user_id, 'james', 'starter')
  on conflict (user_id, character_id) do nothing;

  select * into strict v_profile
  from public.player_profiles
  where user_id = p_user_id
  for update;

  v_gained := greatest(0, floor(extract(epoch from (v_now - least(v_profile.energy_updated_at, v_now))) / 600)::integer);
  v_recovered := least(v_profile.energy_max, v_profile.energy + v_gained);
  v_energy_time := case
    when v_recovered >= v_profile.energy_max then v_now
    else least(v_profile.energy_updated_at, v_now) + make_interval(secs => v_gained * 600)
  end;
  v_cost := 1 + floor((p_chapter - 1)::numeric / 3)::integer;
  if v_recovered < v_cost then
    raise exception 'ขนนกไม่เพียงพอ ต้องใช้ % ขนนก', v_cost;
  end if;

  update public.player_profiles
  set energy = v_recovered - v_cost,
      energy_updated_at = v_energy_time,
      updated_at = v_now
  where user_id = p_user_id;

  insert into public.player_stage_battles(
    user_id, request_id, stage_id, chapter, stage_order, previous_stage_id,
    team, seed, expires_at
  )
  values (
    p_user_id, p_request_id, p_stage_id, p_chapter, p_stage_order, p_previous_stage_id,
    p_team, p_seed, v_now + interval '60 minutes'
  )
  returning * into v_battle;

  return jsonb_build_object(
    'battle_id', v_battle.battle_id,
    'seed', v_battle.seed,
    'expires_at', v_battle.expires_at,
    'stage_id', v_battle.stage_id,
    'idempotent', false,
    'energy', v_recovered - v_cost,
    'energy_max', v_profile.energy_max,
    'energy_updated_at', v_energy_time
  );
end;
$$;

create or replace function private.player_stage_finish(
  p_user_id uuid,
  p_battle_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_battle public.player_stage_battles%rowtype;
  v_profile public.player_profiles%rowtype;
  v_first_clear boolean;
  v_gold bigint;
  v_gems bigint;
  v_account_exp bigint;
  v_level integer;
  v_tier integer;
  v_exp bigint;
  v_energy_max integer;
  v_energy integer;
  v_bonus_feathers integer := 0;
  v_next integer;
  v_drop_pool text[];
  v_drop_id text;
  v_drop_chance numeric;
  v_stage_index integer;
  v_inventory jsonb;
  v_characters jsonb;
  v_clears jsonb;
  v_result jsonb;
  v_character_id text;
  v_character public.player_characters%rowtype;
  v_hero_exp bigint;
  v_hero_level integer;
  v_threshold bigint;
  v_amount integer;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'server role required';
  end if;
  if p_user_id is null or p_battle_id is null then
    raise exception 'invalid stage completion';
  end if;

  select * into v_battle
  from public.player_stage_battles
  where battle_id = p_battle_id and user_id = p_user_id
  for update;
  if not found then raise exception 'stage challenge not found'; end if;
  if v_battle.result is not null then return v_battle.result; end if;
  if v_battle.finished_at is not null then raise exception 'stage challenge already consumed'; end if;
  if v_battle.expires_at <= now() then raise exception 'stage challenge expired'; end if;

  insert into public.player_profiles(user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;
  select * into strict v_profile
  from public.player_profiles
  where user_id = p_user_id
  for update;

  v_first_clear := not exists (
    select 1 from public.player_stage_clears
    where user_id = p_user_id and stage_id = v_battle.stage_id
  );
  v_gold := 400 + v_battle.chapter * 100 + v_battle.stage_order * 50;
  v_gems := case when v_first_clear then 5 + v_battle.chapter + case when v_battle.stage_order % 5 = 0 then 5 else 0 end else 0 end;
  v_account_exp := 80 + v_battle.chapter * 20 + v_battle.stage_order * 5;

  if (v_battle.chapter - 1) % 2 = 0 then
    v_drop_pool := array['exp_tome', 'basic_stone'];
  else
    v_drop_pool := array['basic_stone', 'exp_tome'];
  end if;
  if v_battle.stage_order % 5 = 0 then
    v_drop_pool := array_append(v_drop_pool, 'advanced_stone');
  end if;
  v_stage_index := (v_battle.chapter - 1) * 10 + (v_battle.stage_order - 1);
  v_drop_chance := least(0.58, round((0.06 + v_stage_index * 0.005)::numeric, 3));
  if v_first_clear or random() < v_drop_chance then
    v_drop_id := v_drop_pool[1 + floor(random() * array_length(v_drop_pool, 1))::integer];
  end if;

  -- Every successful clear grants one EXP tome and one basic stone; boss stages also grant one advanced stone.
  insert into public.player_inventory(user_id, item_id, quantity)
  values (p_user_id, 'exp_tome', 1), (p_user_id, 'basic_stone', 1)
  on conflict (user_id, item_id) do update
  set quantity = public.player_inventory.quantity + excluded.quantity, updated_at = now();
  if v_battle.stage_order % 5 = 0 then
    insert into public.player_inventory(user_id, item_id, quantity)
    values (p_user_id, 'advanced_stone', 1)
    on conflict (user_id, item_id) do update
    set quantity = public.player_inventory.quantity + excluded.quantity, updated_at = now();
  end if;
  if v_drop_id is not null then
    v_amount := case v_drop_id when 'basic_stone' then 2 else 1 end;
    insert into public.player_inventory(user_id, item_id, quantity)
    values (p_user_id, v_drop_id, v_amount)
    on conflict (user_id, item_id) do update
    set quantity = public.player_inventory.quantity + excluded.quantity, updated_at = now();
  end if;

  -- Award hero EXP only to the characters included in the server-stored challenge team.
  for v_character_id in
    select distinct x->>'character_id' from jsonb_array_elements(v_battle.team) x
  loop
    select * into v_character from public.player_characters
    where user_id = p_user_id and character_id = v_character_id
    for update;
    if found then
      v_hero_level := v_character.level;
      v_hero_exp := v_character.exp + 120;
      while v_hero_level < 60 loop
        v_threshold := 100 + v_hero_level * 50;
        exit when v_hero_exp < v_threshold;
        v_hero_exp := v_hero_exp - v_threshold;
        v_hero_level := v_hero_level + 1;
      end loop;
      if v_hero_level >= 60 then v_hero_exp := 0; end if;
      update public.player_characters
      set level = v_hero_level, exp = v_hero_exp
      where user_id = p_user_id and character_id = v_character_id;
    end if;
  end loop;

  -- Match the account EXP / feather milestone progression used by the game profile.
  v_level := v_profile.level;
  v_tier := v_profile.account_tier;
  v_exp := v_profile.exp + v_account_exp;
  while v_exp >= 100 + greatest(0, v_level - 1) * 80 loop
    v_exp := v_exp - (100 + greatest(0, v_level - 1) * 80);
    v_level := v_level + 1;
    if v_level > 100 then
      v_tier := v_tier + 1;
      v_level := 1;
      v_bonus_feathers := v_bonus_feathers + 20;
    elsif v_level % 10 = 0 then
      v_bonus_feathers := v_bonus_feathers + 5;
    end if;
  end loop;
  v_energy_max := 64 + ((v_level + v_tier * 100) - 1) * 2;
  v_energy := least(v_energy_max, v_profile.energy + greatest(0, v_energy_max - v_profile.energy_max) + v_bonus_feathers);

  update public.player_profiles
  set gold = gold + v_gold,
      gems = gems + v_gems,
      exp = v_exp,
      level = v_level,
      account_tier = v_tier,
      energy = v_energy,
      energy_max = v_energy_max,
      updated_at = now()
  where user_id = p_user_id
  returning * into v_profile;

  insert into public.player_stage_clears(user_id, stage_id, chapter, stage_order)
  values (p_user_id, v_battle.stage_id, v_battle.chapter, v_battle.stage_order)
  on conflict (user_id, stage_id) do nothing;

  select coalesce(jsonb_agg(jsonb_build_object(
    'character_id', c.character_id, 'level', c.level, 'exp', c.exp,
    'acquired_at', c.acquired_at, 'acquisition_source', c.acquisition_source
  ) order by c.acquired_at, c.character_id), '[]'::jsonb)
  into v_characters
  from public.player_characters c where c.user_id = p_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'item_id', i.item_id, 'quantity', i.quantity
  ) order by i.item_id), '[]'::jsonb)
  into v_inventory
  from public.player_inventory i where i.user_id = p_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'stage_id', c.stage_id, 'chapter', c.chapter, 'stage_order', c.stage_order, 'cleared_at', c.cleared_at
  ) order by c.chapter, c.stage_order), '[]'::jsonb)
  into v_clears
  from public.player_stage_clears c where c.user_id = p_user_id;

  v_result := jsonb_build_object(
    'battle_id', v_battle.battle_id,
    'stage_id', v_battle.stage_id,
    'first_clear', v_first_clear,
    'rewards', jsonb_build_object(
      'gold', v_gold, 'gems', v_gems, 'account_exp', v_account_exp,
      'hero_exp_each', 120, 'drop_id', v_drop_id,
      'drop_amount', case when v_drop_id is null then 0 else v_amount end
    ),
    'profile', jsonb_build_object(
      'user_id', v_profile.user_id, 'display_name', v_profile.display_name,
      'level', v_profile.level, 'account_tier', v_profile.account_tier,
      'exp', v_profile.exp, 'gold', v_profile.gold, 'gems', v_profile.gems,
      'energy', v_profile.energy, 'energy_max', v_profile.energy_max,
      'energy_updated_at', v_profile.energy_updated_at
    ),
    'characters', v_characters,
    'inventory', v_inventory,
    'stage_clears', v_clears
  );

  update public.player_stage_battles
  set finished_at = now(), result = v_result
  where battle_id = p_battle_id and user_id = p_user_id;
  return v_result;
end;
$$;

-- Keep the user-facing progress sync SECURITY INVOKER; private lookup remains authenticated-user scoped.
create or replace function private.player_progress_sync()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.player_profiles%rowtype;
  v_characters jsonb;
  v_inventory jsonb;
  v_clears jsonb;
begin
  if v_uid is null then raise exception 'กรุณาเข้าสู่ระบบก่อนโหลดข้อมูลผู้เล่น'; end if;

  insert into public.player_profiles(user_id)
  values (v_uid) on conflict (user_id) do nothing;
  insert into public.player_characters(user_id, character_id, acquisition_source)
  values (v_uid, 'brown', 'starter'), (v_uid, 'cony', 'starter'), (v_uid, 'james', 'starter')
  on conflict (user_id, character_id) do nothing;

  select * into strict v_profile from public.player_profiles where user_id = v_uid;
  select coalesce(jsonb_agg(jsonb_build_object(
    'character_id', c.character_id, 'level', c.level, 'exp', c.exp,
    'acquired_at', c.acquired_at, 'acquisition_source', c.acquisition_source
  ) order by c.acquired_at, c.character_id), '[]'::jsonb)
  into v_characters from public.player_characters c where c.user_id = v_uid;
  select coalesce(jsonb_agg(jsonb_build_object('item_id', i.item_id, 'quantity', i.quantity) order by i.item_id), '[]'::jsonb)
  into v_inventory from public.player_inventory i where i.user_id = v_uid;
  select coalesce(jsonb_agg(jsonb_build_object(
    'stage_id', c.stage_id, 'chapter', c.chapter, 'stage_order', c.stage_order, 'cleared_at', c.cleared_at
  ) order by c.chapter, c.stage_order), '[]'::jsonb)
  into v_clears from public.player_stage_clears c where c.user_id = v_uid;

  return jsonb_build_object(
    'profile', jsonb_build_object(
      'user_id', v_profile.user_id, 'display_name', v_profile.display_name,
      'level', v_profile.level, 'account_tier', v_profile.account_tier,
      'exp', v_profile.exp, 'gold', v_profile.gold, 'gems', v_profile.gems,
      'energy', v_profile.energy, 'energy_max', v_profile.energy_max,
      'energy_updated_at', v_profile.energy_updated_at
    ),
    'characters', v_characters, 'inventory', v_inventory, 'stage_clears', v_clears
  );
end;
$$;

create or replace function public.player_progress_sync()
returns jsonb
language sql
security invoker
set search_path = ''
as $$ select private.player_progress_sync(); $$;

revoke all on function private.player_progress_sync() from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.player_progress_sync() to authenticated;
revoke all on function public.player_progress_sync() from public, anon;
grant execute on function public.player_progress_sync() to authenticated;

create or replace function public.player_stage_start(
  p_user_id uuid, p_request_id uuid, p_stage_id text, p_chapter integer,
  p_stage_order integer, p_previous_stage_id text, p_team jsonb, p_seed bigint
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.player_stage_start(
    p_user_id, p_request_id, p_stage_id, p_chapter, p_stage_order,
    p_previous_stage_id, p_team, p_seed
  );
$$;

create or replace function public.player_stage_finish(p_user_id uuid, p_battle_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $$ select private.player_stage_finish(p_user_id, p_battle_id); $$;

revoke all on function private.player_stage_start(uuid, uuid, text, integer, integer, text, jsonb, bigint) from public, anon, authenticated;
revoke all on function private.player_stage_finish(uuid, uuid) from public, anon, authenticated;
grant usage on schema private to service_role;
grant execute on function private.player_stage_start(uuid, uuid, text, integer, integer, text, jsonb, bigint) to service_role;
grant execute on function private.player_stage_finish(uuid, uuid) to service_role;
revoke all on function public.player_stage_start(uuid, uuid, text, integer, integer, text, jsonb, bigint) from public, anon, authenticated;
revoke all on function public.player_stage_finish(uuid, uuid) from public, anon, authenticated;
grant execute on function public.player_stage_start(uuid, uuid, text, integer, integer, text, jsonb, bigint) to service_role;
grant execute on function public.player_stage_finish(uuid, uuid) to service_role;


create or replace function private.player_stage_fail(p_user_id uuid, p_battle_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_battle public.player_stage_battles%rowtype;
  v_result jsonb;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'server role required';
  end if;
  select * into v_battle
  from public.player_stage_battles
  where battle_id = p_battle_id and user_id = p_user_id
  for update;
  if not found then raise exception 'stage challenge not found'; end if;
  if v_battle.result is not null then return v_battle.result; end if;
  if v_battle.finished_at is not null then raise exception 'stage challenge already consumed'; end if;
  v_result := jsonb_build_object(
    'battle_id', v_battle.battle_id,
    'stage_id', v_battle.stage_id,
    'won', false,
    'rewards', null
  );
  update public.player_stage_battles
  set finished_at = now(), result = v_result
  where battle_id = p_battle_id and user_id = p_user_id;
  return v_result;
end;
$$;

create or replace function public.player_stage_fail(p_user_id uuid, p_battle_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $$ select private.player_stage_fail(p_user_id, p_battle_id); $$;

revoke all on function private.player_stage_fail(uuid, uuid) from public, anon, authenticated;
grant execute on function private.player_stage_fail(uuid, uuid) to service_role;
revoke all on function public.player_stage_fail(uuid, uuid) from public, anon, authenticated;
grant execute on function public.player_stage_fail(uuid, uuid) to service_role;
