-- Keep starter roster bootstrap ahead of ownership validation while preserving challenge idempotency.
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
