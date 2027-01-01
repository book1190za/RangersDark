-- Complete the normal summon roster and add a separate server-authoritative MHA collaboration banner.
-- Currency debit, random outcomes, ownership and duplicate compensation commit atomically.

-- Normal banner: Hero Duncan is now eligible because speedDown is implemented in Gameplay V1.
create or replace function private.player_summon(p_count integer, p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.player_profiles%rowtype;
  v_claimed boolean;
  v_cached jsonb;
  v_draws jsonb := '[]'::jsonb;
  v_character_id text;
  v_inserted_id text;
  v_is_new boolean;
  v_gold_delta bigint := 0;
  v_gem_cost bigint;
  v_amount integer;
  v_rarity integer;
  v_roll double precision;
  v_i integer;
  v_result jsonb;
begin
  if v_uid is null then raise exception 'กรุณาเข้าสู่ระบบก่อนสุ่มตัวละคร'; end if;
  if p_count not in (1, 10) or p_request_id is null then raise exception 'คำขอสุ่มไม่ถูกต้อง'; end if;

  insert into public.player_summon_requests(user_id, request_id)
  values (v_uid, p_request_id)
  on conflict (user_id, request_id) do nothing
  returning true into v_claimed;

  if not coalesce(v_claimed, false) then
    select result into v_cached from public.player_summon_requests
    where user_id = v_uid and request_id = p_request_id;
    if v_cached is null then raise exception 'คำขอสุ่มนี้กำลังประมวลผล กรุณาลองอีกครั้ง'; end if;
    return v_cached;
  end if;

  insert into public.player_profiles(user_id) values (v_uid) on conflict (user_id) do nothing;
  insert into public.player_characters(user_id, character_id, acquisition_source)
  values (v_uid, 'brown', 'starter'), (v_uid, 'cony', 'starter'), (v_uid, 'james', 'starter')
  on conflict (user_id, character_id) do nothing;

  select * into strict v_profile from public.player_profiles where user_id = v_uid for update;
  v_gem_cost := case when p_count = 1 then 50 else 450 end;
  if v_profile.gems < v_gem_cost then raise exception 'เพชรไม่เพียงพอ'; end if;
  update public.player_profiles set gems = gems - v_gem_cost, updated_at = now() where user_id = v_uid;

  for v_i in 1..p_count loop
    if random() < 0.60 then
      v_amount := 500;
      v_gold_delta := v_gold_delta + v_amount;
      v_draws := v_draws || jsonb_build_array(jsonb_build_object('kind','gold','amount',v_amount,'rarity',1));
    else
      v_character_id := (array[
        'jessica',
        'moon',
        'sally',
        'regular_hero_duncan',
        'regular_biker_gang_xan',
        'regular_karate_chichi',
        'regular_ice_cherina',
        'regular_freelancer_dwight',
        'regular_rocker_alice',
        'regular_archangel_luke',
        'regular_lifeguard_bernard'
      ])[1 + floor(random() * 11)::integer];

      insert into public.player_characters(user_id, character_id, acquisition_source)
      values (v_uid, v_character_id, 'normal_summon')
      on conflict (user_id, character_id) do nothing
      returning character_id into v_inserted_id;
      v_is_new := found;
      if not v_is_new then v_gold_delta := v_gold_delta + 1000; end if;

      v_roll := random();
      v_rarity := case when v_roll < 0.05 then 5 when v_roll < 0.25 then 4 else 3 end;
      v_draws := v_draws || jsonb_build_array(jsonb_build_object(
        'kind','ranger','character_id',v_character_id,'is_new',v_is_new,'rarity',v_rarity
      ));
    end if;
  end loop;

  update public.player_profiles set gold = gold + v_gold_delta, updated_at = now()
  where user_id = v_uid returning * into v_profile;

  v_result := jsonb_build_object(
    'request_id',p_request_id,'results',v_draws,
    'profile',jsonb_build_object(
      'user_id',v_profile.user_id,'display_name',v_profile.display_name,'level',v_profile.level,
      'account_tier',v_profile.account_tier,'exp',v_profile.exp,'gold',v_profile.gold,
      'gems',v_profile.gems,'energy',v_profile.energy,'energy_max',v_profile.energy_max,
      'energy_updated_at',v_profile.energy_updated_at
    )
  );
  update public.player_summon_requests set result = v_result
  where user_id = v_uid and request_id = p_request_id;
  return v_result;
end;
$$;

revoke all on function private.player_summon(integer, uuid) from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.player_summon(integer, uuid) to authenticated;

create table if not exists public.player_collab_summon_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  result jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, request_id),
  check (result is null or jsonb_typeof(result) = 'object')
);
alter table public.player_collab_summon_requests enable row level security;
revoke all on table public.player_collab_summon_requests from public, anon, authenticated;

create or replace function private.player_collab_summon(p_count integer, p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.player_profiles%rowtype;
  v_claimed boolean;
  v_cached jsonb;
  v_draws jsonb := '[]'::jsonb;
  v_character_id text;
  v_inserted_id text;
  v_is_new boolean;
  v_gold_delta bigint := 0;
  v_gem_cost bigint;
  v_amount integer;
  v_rarity integer;
  v_roll double precision;
  v_i integer;
  v_result jsonb;
begin
  if v_uid is null then raise exception 'กรุณาเข้าสู่ระบบก่อนสุ่มคอลแลป'; end if;
  if p_count not in (1, 10) or p_request_id is null then raise exception 'คำขอสุ่มคอลแลปไม่ถูกต้อง'; end if;

  insert into public.player_collab_summon_requests(user_id, request_id)
  values (v_uid, p_request_id)
  on conflict (user_id, request_id) do nothing
  returning true into v_claimed;

  if not coalesce(v_claimed, false) then
    select result into v_cached from public.player_collab_summon_requests
    where user_id = v_uid and request_id = p_request_id;
    if v_cached is null then raise exception 'คำขอสุ่มคอลแลปนี้กำลังประมวลผล กรุณาลองอีกครั้ง'; end if;
    return v_cached;
  end if;

  insert into public.player_profiles(user_id) values (v_uid) on conflict (user_id) do nothing;
  insert into public.player_characters(user_id, character_id, acquisition_source)
  values (v_uid, 'brown', 'starter'), (v_uid, 'cony', 'starter'), (v_uid, 'james', 'starter')
  on conflict (user_id, character_id) do nothing;

  select * into strict v_profile from public.player_profiles where user_id = v_uid for update;
  v_gem_cost := case when p_count = 1 then 50 else 450 end;
  if v_profile.gems < v_gem_cost then raise exception 'เพชรไม่เพียงพอ'; end if;
  update public.player_profiles set gems = gems - v_gem_cost, updated_at = now() where user_id = v_uid;

  for v_i in 1..p_count loop
    if random() < 0.60 then
      v_amount := 500;
      v_gold_delta := v_gold_delta + v_amount;
      v_draws := v_draws || jsonb_build_array(jsonb_build_object('kind','gold','amount',v_amount,'rarity',1));
    else
      v_character_id := (array[
        'mha_deku',
        'mha_bakugo',
        'mha_todoroki',
        'mha_ochaco',
        'mha_shigaraki',
        'mha_all-might'
      ])[1 + floor(random() * 6)::integer];

      insert into public.player_characters(user_id, character_id, acquisition_source)
      values (v_uid, v_character_id, 'collab_summon')
      on conflict (user_id, character_id) do nothing
      returning character_id into v_inserted_id;
      v_is_new := found;
      if not v_is_new then v_gold_delta := v_gold_delta + 1000; end if;

      v_roll := random();
      v_rarity := case when v_roll < 0.05 then 5 when v_roll < 0.25 then 4 else 3 end;
      v_draws := v_draws || jsonb_build_array(jsonb_build_object(
        'kind','ranger','character_id',v_character_id,'is_new',v_is_new,'rarity',v_rarity
      ));
    end if;
  end loop;

  update public.player_profiles set gold = gold + v_gold_delta, updated_at = now()
  where user_id = v_uid returning * into v_profile;

  v_result := jsonb_build_object(
    'request_id',p_request_id,'results',v_draws,
    'profile',jsonb_build_object(
      'user_id',v_profile.user_id,'display_name',v_profile.display_name,'level',v_profile.level,
      'account_tier',v_profile.account_tier,'exp',v_profile.exp,'gold',v_profile.gold,
      'gems',v_profile.gems,'energy',v_profile.energy,'energy_max',v_profile.energy_max,
      'energy_updated_at',v_profile.energy_updated_at
    )
  );
  update public.player_collab_summon_requests set result = v_result
  where user_id = v_uid and request_id = p_request_id;
  return v_result;
end;
$$;

revoke all on function private.player_collab_summon(integer, uuid) from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.player_collab_summon(integer, uuid) to authenticated;

create or replace function public.player_collab_summon(p_count integer, p_request_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.player_collab_summon(p_count, p_request_id);
$$;
revoke all on function public.player_collab_summon(integer, uuid) from public, anon;
grant execute on function public.player_collab_summon(integer, uuid) to authenticated;
