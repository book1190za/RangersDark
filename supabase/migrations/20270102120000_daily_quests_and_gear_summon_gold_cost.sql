-- Daily quests are keyed by the Bangkok calendar date. No client clock or cron job
-- can extend a cycle: the next local date automatically starts a fresh set.
create table if not exists public.player_daily_quest_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  quest_date date not null,
  quest_id text not null check (quest_id in ('stage_clear','character_summon','gear_summon','gear_enhance')),
  progress integer not null default 0 check (progress >= 0),
  claimed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, quest_date, quest_id)
);

alter table public.player_daily_quest_progress enable row level security;
revoke all on table public.player_daily_quest_progress from public, anon, authenticated;
grant all on table public.player_daily_quest_progress to service_role;

create or replace function private.player_daily_quest_add_progress(
  p_user_id uuid, p_quest_id text, p_amount integer default 1
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_target integer;
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
begin
  if p_user_id is null or p_amount is null or p_amount < 1 then return; end if;
  v_target := case p_quest_id
    when 'stage_clear' then 3
    when 'character_summon' then 1
    when 'gear_summon' then 1
    when 'gear_enhance' then 1
    else null
  end;
  if v_target is null then raise exception 'unknown daily quest event'; end if;

  insert into public.player_daily_quest_progress(user_id, quest_date, quest_id, progress)
  values (p_user_id, v_today, p_quest_id, least(v_target, p_amount))
  on conflict (user_id, quest_date, quest_id) do update
    set progress = least(v_target, public.player_daily_quest_progress.progress + excluded.progress),
        updated_at = now();
end;
$$;

create or replace function private.player_daily_quest_record_event()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_quest_id text;
begin
  if old.result is not null or new.result is null then return new; end if;
  if tg_table_name = 'player_gear_enhance_requests'
     and coalesce((new.result->>'success')::boolean, false) is not true then
    return new;
  end if;
  v_quest_id := case tg_table_name
    when 'player_stage_battles' then 'stage_clear'
    when 'player_summon_requests' then 'character_summon'
    when 'player_collab_summon_requests' then 'character_summon'
    when 'player_gear_summon_requests' then 'gear_summon'
    when 'player_gear_enhance_requests' then 'gear_enhance'
    else null
  end;
  if v_quest_id is not null then
    perform private.player_daily_quest_add_progress(new.user_id, v_quest_id, 1);
  end if;
  return new;
end;
$$;

drop trigger if exists player_daily_quest_stage_clear on public.player_stage_battles;
create trigger player_daily_quest_stage_clear
after update of result on public.player_stage_battles
for each row execute function private.player_daily_quest_record_event();

drop trigger if exists player_daily_quest_character_summon on public.player_summon_requests;
create trigger player_daily_quest_character_summon
after update of result on public.player_summon_requests
for each row execute function private.player_daily_quest_record_event();

drop trigger if exists player_daily_quest_collab_summon on public.player_collab_summon_requests;
create trigger player_daily_quest_collab_summon
after update of result on public.player_collab_summon_requests
for each row execute function private.player_daily_quest_record_event();

drop trigger if exists player_daily_quest_gear_summon on public.player_gear_summon_requests;
create trigger player_daily_quest_gear_summon
after update of result on public.player_gear_summon_requests
for each row execute function private.player_daily_quest_record_event();

drop trigger if exists player_daily_quest_gear_enhance on public.player_gear_enhance_requests;
create trigger player_daily_quest_gear_enhance
after update of result on public.player_gear_enhance_requests
for each row execute function private.player_daily_quest_record_event();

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
      'progress',coalesce(p.progress,0),'target',3,'reward',jsonb_build_object('gems',25,'gold',10000),
      'claimed',p.claimed_at is not null
    ) as payload
    from (select 1) seed left join public.player_daily_quest_progress p
      on p.user_id=p_user_id and p.quest_date=v_today and p.quest_id='stage_clear'
    union all
    select 2, jsonb_build_object(
      'id','character_summon','title','อัญเชิญเรนเจอร์ 1 ครั้ง','description','สุ่มตัวละครจากตู้ปกติหรือตู้คอลแลป 1 ครั้ง',
      'progress',coalesce(p.progress,0),'target',1,'reward',jsonb_build_object('gems',10,'gold',5000),
      'claimed',p.claimed_at is not null
    )
    from (select 1) seed left join public.player_daily_quest_progress p
      on p.user_id=p_user_id and p.quest_date=v_today and p.quest_id='character_summon'
    union all
    select 3, jsonb_build_object(
      'id','gear_summon','title','สุ่มเกียร์ 1 ครั้ง','description','สุ่มเกียร์จากตู้เกียร์อย่างน้อย 1 ครั้ง',
      'progress',coalesce(p.progress,0),'target',1,'reward',jsonb_build_object('gems',10,'gold',5000),
      'claimed',p.claimed_at is not null
    )
    from (select 1) seed left join public.player_daily_quest_progress p
      on p.user_id=p_user_id and p.quest_date=v_today and p.quest_id='gear_summon'
    union all
    select 4, jsonb_build_object(
      'id','gear_enhance','title','ตีบวกเกียร์ 1 ครั้ง','description','ดำเนินการตีบวกเกียร์ให้สำเร็จ 1 รายการ',
      'progress',coalesce(p.progress,0),'target',1,'reward',jsonb_build_object('gems',10,'gold',5000),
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
    ('stage_clear',3,25,10000),
    ('character_summon',1,10,5000),
    ('gear_summon',1,10,5000),
    ('gear_enhance',1,10,5000)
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

create or replace function public.player_daily_quests(p_user_id uuid)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.player_daily_quests(p_user_id); $$;

create or replace function public.player_daily_quest_claim(p_user_id uuid,p_quest_id text)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.player_daily_quest_claim(p_user_id,p_quest_id); $$;

revoke all on function private.player_daily_quest_add_progress(uuid,text,integer) from public,anon,authenticated;
revoke all on function private.player_daily_quest_record_event() from public,anon,authenticated;
revoke all on function private.player_daily_quests(uuid) from public,anon,authenticated;
revoke all on function private.player_daily_quest_claim(uuid,text) from public,anon,authenticated;
revoke all on function public.player_daily_quests(uuid) from public,anon,authenticated;
revoke all on function public.player_daily_quest_claim(uuid,text) from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function private.player_daily_quest_add_progress(uuid,text,integer) to service_role;
grant execute on function private.player_daily_quests(uuid) to service_role;
grant execute on function private.player_daily_quest_claim(uuid,text) to service_role;
grant execute on function public.player_daily_quests(uuid) to service_role;
grant execute on function public.player_daily_quest_claim(uuid,text) to service_role;

-- The cost is enforced transactionally in Postgres; the UI is not authoritative.
create or replace function private.player_gear_summon(p_user_id uuid,p_request_id uuid,p_count integer,p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_profile public.player_profiles%rowtype;
  v_existing public.player_gear_summon_requests%rowtype;
  v_item jsonb;
  v_tpl public.gear_templates%rowtype;
  v_uid uuid;
  v_cost integer;
  v_bonus integer := 0;
  v_results jsonb := '[]'::jsonb;
  v_sync jsonb;
  v_stat text;
  v_line jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'server role required'; end if;
  if p_user_id is null or p_request_id is null or p_count not in (1,10)
     or p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)<>p_count then
    raise exception 'invalid gear summon request';
  end if;
  insert into public.player_gear_summon_requests(user_id,request_id,count,result)
  values(p_user_id,p_request_id,p_count,null)
  on conflict(user_id,request_id) do nothing;
  select * into strict v_existing from public.player_gear_summon_requests
  where user_id=p_user_id and request_id=p_request_id for update;
  if v_existing.count<>p_count then raise exception 'gear summon request id already used with another count'; end if;
  if v_existing.result is not null then return v_existing.result; end if;
  insert into public.player_profiles(user_id) values(p_user_id) on conflict(user_id) do nothing;
  select * into strict v_profile from public.player_profiles where user_id=p_user_id for update;
  v_cost := case when p_count=1 then 10000 else 100000 end;
  if v_profile.gold < v_cost then raise exception 'ทองไม่เพียงพอสำหรับการสุ่มเกียร์'; end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    if v_item->>'kind'='gold' then
      if coalesce((v_item->>'amount')::integer,0)<>20 then raise exception 'invalid gold consolation result'; end if;
      v_bonus := v_bonus + 20;
      v_results := v_results || jsonb_build_array(jsonb_build_object('kind','gold','amount',20));
    elsif v_item->>'kind'='gear' then
      v_uid := (v_item->>'uid')::uuid;
      select * into strict v_tpl from public.gear_templates where template_id=v_item->>'tpl';
      if coalesce(v_item->>'slot','') <> v_tpl.slot or coalesce((v_item->>'level')::integer,-1)<>0 then raise exception 'invalid gear template data'; end if;
      if jsonb_typeof(v_item->'subs')<>'array' or jsonb_array_length(v_item->'subs')<>3
         or jsonb_typeof(v_item->'elem')<>'object' then raise exception 'invalid gear stat lines'; end if;
      for v_line in select value from jsonb_array_elements(v_item->'subs') union all select v_item->'elem'
      loop
        v_stat := v_line->>'stat';
        if coalesce(v_stat,'') not in ('hp','atk','def','spd','crit','critDmg','evade','hit','skillEvade','skillHit','skillRes','skillDmgRes')
           or coalesce((v_line->>'value')::numeric,0)<=0 then raise exception 'invalid gear stat line'; end if;
      end loop;
      insert into public.player_gear(user_id,uid,template_id,level,subs,elem)
      values(p_user_id,v_uid,v_tpl.template_id,0,v_item->'subs',v_item->'elem');
      v_results := v_results || jsonb_build_array(jsonb_build_object(
        'kind','gear','uid',v_uid,'tpl',v_tpl.template_id,'level',0,'subs',v_item->'subs','elem',v_item->'elem'
      ));
    else
      raise exception 'invalid gear summon result kind';
    end if;
  end loop;

  update public.player_profiles set gold=gold-v_cost+v_bonus,updated_at=now()
  where user_id=p_user_id;
  v_sync := private.player_gear_sync(p_user_id);
  v_sync := v_sync || jsonb_build_object('results',v_results,'cost',v_cost);
  update public.player_gear_summon_requests set result=v_sync
  where user_id=p_user_id and request_id=p_request_id;
  return v_sync;
end;
$$;

create or replace function public.player_gear_summon(p_user_id uuid,p_request_id uuid,p_count integer,p_items jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select private.player_gear_summon(p_user_id,p_request_id,p_count,p_items);
$$;

revoke all on function private.player_gear_summon(uuid,uuid,integer,jsonb) from public,anon,authenticated;
revoke all on function public.player_gear_summon(uuid,uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function private.player_gear_summon(uuid,uuid,integer,jsonb) to service_role;
grant execute on function public.player_gear_summon(uuid,uuid,integer,jsonb) to service_role;
