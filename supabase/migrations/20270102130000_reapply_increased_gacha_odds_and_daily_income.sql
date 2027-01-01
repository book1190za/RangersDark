-- Re-assert the requested increased character odds and balanced daily Gem rewards.
-- This supersedes an out-of-band database migration that restored the previous low odds.
-- Align the displayed Gem banner cost with the server and make daily Gems
-- sufficient for one single summon per day, or one ten-pull every nine days.
-- Normal/collab banners keep the increased 60% character pool / 40% Gold rate.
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
  v_gem_cost := case when p_count = 1 then 100 else 900 end;
  if v_profile.gems < v_gem_cost then raise exception 'เพชรไม่เพียงพอ'; end if;
  update public.player_profiles set gems = gems - v_gem_cost, updated_at = now() where user_id = v_uid;

  for v_i in 1..p_count loop
    if private.gacha_random_int(10000) < 4000 then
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
  v_gem_cost := case when p_count = 1 then 100 else 900 end;
  if v_profile.gems < v_gem_cost then raise exception 'เพชรไม่เพียงพอ'; end if;
  update public.player_profiles set gems = gems - v_gem_cost, updated_at = now() where user_id = v_uid;

  for v_i in 1..p_count loop
    if private.gacha_random_int(10000) < 4000 then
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

create or replace function private.player_daily_quests(p_user_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_reset timestamptz := (((now() at time zone 'Asia/Bangkok')::date + 1)::timestamp at time zone 'Asia/Bangkok');
  v_quests jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'server role required'; end if;
  if p_user_id is null then raise exception 'invalid user'; end if;

  select jsonb_agg(q.payload order by q.sort_order) into v_quests
  from (
    select 1 as sort_order, jsonb_build_object(
      'id','stage_clear','title','ผ่านด่าน 3 ครั้ง','description','ชนะการต่อสู้ในด่านผจญภัยให้ครบ 3 รอบ',
      'progress',coalesce(p.progress,0),'target',3,'reward',jsonb_build_object('gems',40,'gold',10000),
      'claimed',p.claimed_at is not null
    ) as payload
    from (select 1) seed left join public.player_daily_quest_progress p
      on p.user_id=p_user_id and p.quest_date=v_today and p.quest_id='stage_clear'
    union all
    select 2, jsonb_build_object(
      'id','character_summon','title','อัญเชิญเรนเจอร์ 1 ครั้ง','description','สุ่มตัวละครจากตู้ปกติหรือตู้คอลแลป 1 ครั้ง',
      'progress',coalesce(p.progress,0),'target',1,'reward',jsonb_build_object('gems',20,'gold',5000),
      'claimed',p.claimed_at is not null
    )
    from (select 1) seed left join public.player_daily_quest_progress p
      on p.user_id=p_user_id and p.quest_date=v_today and p.quest_id='character_summon'
    union all
    select 3, jsonb_build_object(
      'id','gear_summon','title','สุ่มเกียร์ 1 ครั้ง','description','สุ่มเกียร์จากตู้เกียร์อย่างน้อย 1 ครั้ง',
      'progress',coalesce(p.progress,0),'target',1,'reward',jsonb_build_object('gems',20,'gold',5000),
      'claimed',p.claimed_at is not null
    )
    from (select 1) seed left join public.player_daily_quest_progress p
      on p.user_id=p_user_id and p.quest_date=v_today and p.quest_id='gear_summon'
    union all
    select 4, jsonb_build_object(
      'id','gear_enhance','title','ตีบวกเกียร์ 1 ครั้ง','description','ดำเนินการตีบวกเกียร์ให้สำเร็จ 1 รายการ',
      'progress',coalesce(p.progress,0),'target',1,'reward',jsonb_build_object('gems',20,'gold',5000),
      'claimed',p.claimed_at is not null
    )
    from (select 1) seed left join public.player_daily_quest_progress p
      on p.user_id=p_user_id and p.quest_date=v_today and p.quest_id='gear_enhance'
  ) q;

  return jsonb_build_object(
    'quest_date',v_today,
    'resets_at',v_reset,
    'quests',coalesce(v_quests,'[]'::jsonb)
  );
end;
$$;

create or replace function private.player_daily_quest_claim(p_user_id uuid, p_quest_id text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_target integer;
  v_gems integer;
  v_gold integer;
  v_progress public.player_daily_quest_progress%rowtype;
  v_profile public.player_profiles%rowtype;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'server role required'; end if;
  if p_user_id is null then raise exception 'invalid user'; end if;
  select target,gems,gold into v_target,v_gems,v_gold from (values
    ('stage_clear',3,40,10000),
    ('character_summon',1,20,5000),
    ('gear_summon',1,20,5000),
    ('gear_enhance',1,20,5000)
  ) as q(id,target,gems,gold) where id=p_quest_id;
  if v_target is null then raise exception 'ไม่พบภารกิจรายวันนี้'; end if;

  insert into public.player_daily_quest_progress(user_id,quest_date,quest_id,progress)
  values(p_user_id,v_today,p_quest_id,0) on conflict(user_id,quest_date,quest_id) do nothing;
  select * into strict v_progress from public.player_daily_quest_progress
  where user_id=p_user_id and quest_date=v_today and quest_id=p_quest_id for update;
  if v_progress.claimed_at is not null then
    select * into strict v_profile from public.player_profiles where user_id=p_user_id;
    return jsonb_build_object('claimed',true,'already_claimed',true,'quest_id',p_quest_id,
      'profile',jsonb_build_object('gold',v_profile.gold,'gems',v_profile.gems));
  end if;
  if v_progress.progress < v_target then raise exception 'ภารกิจยังไม่สำเร็จ'; end if;

  insert into public.player_profiles(user_id) values(p_user_id) on conflict(user_id) do nothing;
  select * into strict v_profile from public.player_profiles where user_id=p_user_id for update;
  update public.player_profiles set gold=gold+v_gold,gems=gems+v_gems,updated_at=now()
  where user_id=p_user_id returning * into v_profile;
  update public.player_daily_quest_progress set claimed_at=now(),updated_at=now()
  where user_id=p_user_id and quest_date=v_today and quest_id=p_quest_id;

  return jsonb_build_object('claimed',true,'already_claimed',false,'quest_id',p_quest_id,
    'reward',jsonb_build_object('gems',v_gems,'gold',v_gold),
    'profile',jsonb_build_object('gold',v_profile.gold,'gems',v_profile.gems));
end;
$$;
