-- Use unbiased cryptographically secure random integers for Ranger and collaboration summons.
-- Odds are intentionally unchanged until the exact live LINE Rangers banner rate table is supplied.
create or replace function private.gacha_random_int(p_bound integer)
returns integer
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_bytes bytea;
  v_value bigint;
  v_limit bigint;
begin
  if p_bound is null or p_bound < 1 then
    raise exception 'invalid random bound';
  end if;

  v_limit := 4294967296 - mod(4294967296::bigint, p_bound::bigint);
  loop
    v_bytes := extensions.gen_random_bytes(4);
    v_value :=
      pg_catalog.get_byte(v_bytes, 0)::bigint * 16777216 +
      pg_catalog.get_byte(v_bytes, 1)::bigint * 65536 +
      pg_catalog.get_byte(v_bytes, 2)::bigint * 256 +
      pg_catalog.get_byte(v_bytes, 3)::bigint;
    if v_value < v_limit then
      return (v_value % p_bound::bigint)::integer;
    end if;
  end loop;
end;
$$;

revoke all on function private.gacha_random_int(integer) from public, anon, authenticated;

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
  v_roll integer;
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
    if private.gacha_random_int(10000) < 6000 then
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
      ])[1 + private.gacha_random_int(11)];

      insert into public.player_characters(user_id, character_id, acquisition_source)
      values (v_uid, v_character_id, 'normal_summon')
      on conflict (user_id, character_id) do nothing
      returning character_id into v_inserted_id;
      v_is_new := found;
      if not v_is_new then v_gold_delta := v_gold_delta + 1000; end if;

      v_roll := private.gacha_random_int(10000);
      v_rarity := case when v_roll < 500 then 5 when v_roll < 2500 then 4 else 3 end;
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
  v_roll integer;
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
    if private.gacha_random_int(10000) < 6000 then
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
      ])[1 + private.gacha_random_int(6)];

      insert into public.player_characters(user_id, character_id, acquisition_source)
      values (v_uid, v_character_id, 'collab_summon')
      on conflict (user_id, character_id) do nothing
      returning character_id into v_inserted_id;
      v_is_new := found;
      if not v_is_new then v_gold_delta := v_gold_delta + 1000; end if;

      v_roll := private.gacha_random_int(10000);
      v_rarity := case when v_roll < 500 then 5 when v_roll < 2500 then 4 else 3 end;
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
