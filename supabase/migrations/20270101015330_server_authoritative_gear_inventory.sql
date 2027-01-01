-- Canonical server-owned gear inventory, equipment, summon and enhancement.
create table if not exists public.gear_templates (
  template_id text primary key,
  slot text not null check (slot in ('weapon','armor','acc')),
  rarity text not null check (rarity in ('common','rare','epic','legend','mythic')),
  element text not null check (element in ('fire','water','wood','light','dark')),
  set_id text not null check (set_id in ('blaze','tide','gale','dawn','masque')),
  main_stat text not null,
  main_value numeric not null check (main_value > 0)
);
insert into public.gear_templates(template_id,slot,rarity,element,set_id,main_stat,main_value) values
('katana_blaze','weapon','legend','fire','blaze','atk',24),
('blade_frost','weapon','mythic','water','tide','atk',28),
('katana_breeze','weapon','rare','wood','gale','atk',16),
('sword_dawn','weapon','epic','light','dawn','atk',20),
('katana_shade','weapon','legend','dark','masque','atk',22),
('coat_crimson','armor','epic','fire','blaze','hp',20),
('haori_tide','armor','legend','water','tide','hp',24),
('boots_gale','armor','epic','wood','gale','spd',8),
('plate_dawn','armor','legend','light','dawn','def',22),
('tux_masque','armor','rare','dark','masque','evade',8),
('brush_flame','acc','rare','fire','blaze','crit',8),
('chime_frost','acc','epic','water','tide','skillRes',12),
('bouquet_spring','acc','common','wood','gale','def',10),
('cookie_brown','acc','rare','light','dawn','hit',10),
('bandana_star','acc','common','dark','masque','critDmg',15)
on conflict (template_id) do update set
  slot=excluded.slot, rarity=excluded.rarity, element=excluded.element,
  set_id=excluded.set_id, main_stat=excluded.main_stat, main_value=excluded.main_value;

create table if not exists public.player_gear (
  user_id uuid not null references auth.users(id) on delete cascade,
  uid uuid not null default gen_random_uuid(),
  template_id text not null references public.gear_templates(template_id),
  level integer not null default 0 check (level between 0 and 20),
  subs jsonb not null check (jsonb_typeof(subs)='array' and jsonb_array_length(subs)=3),
  elem jsonb not null check (jsonb_typeof(elem)='object'),
  created_at timestamptz not null default now(),
  primary key (user_id, uid)
);
create table if not exists public.player_equipment (
  user_id uuid not null,
  character_id text not null,
  slot text not null check (slot in ('weapon','armor','acc')),
  gear_uid uuid not null,
  equipped_at timestamptz not null default now(),
  primary key (user_id, character_id, slot),
  unique (user_id, gear_uid),
  foreign key (user_id, character_id) references public.player_characters(user_id, character_id) on delete cascade,
  foreign key (user_id, gear_uid) references public.player_gear(user_id, uid) on delete cascade
);
create table if not exists public.player_gear_summon_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  count integer not null check (count in (1,10)),
  result jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, request_id)
);
create table if not exists public.player_gear_enhance_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  gear_uid uuid not null,
  result jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, request_id)
);
create table if not exists public.player_gear_exp_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  character_id text not null,
  result jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, request_id)
);

alter table public.gear_templates enable row level security;
alter table public.player_gear enable row level security;
alter table public.player_equipment enable row level security;
alter table public.player_gear_summon_requests enable row level security;
alter table public.player_gear_enhance_requests enable row level security;
alter table public.player_gear_exp_requests enable row level security;
revoke all on table public.gear_templates, public.player_gear, public.player_equipment,
  public.player_gear_summon_requests, public.player_gear_enhance_requests, public.player_gear_exp_requests
from public, anon, authenticated;
grant all on table public.gear_templates, public.player_gear, public.player_equipment,
  public.player_gear_summon_requests, public.player_gear_enhance_requests, public.player_gear_exp_requests
to service_role;

create or replace function private.player_gear_sync(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_profile public.player_profiles%rowtype;
  v_gear jsonb;
  v_equipment jsonb;
  v_inventory jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'server role required'; end if;
  if p_user_id is null then raise exception 'invalid user'; end if;
  insert into public.player_profiles(user_id) values(p_user_id) on conflict(user_id) do nothing;
  select * into strict v_profile from public.player_profiles where user_id=p_user_id;
  select coalesce(jsonb_agg(jsonb_build_object(
    'uid',g.uid,'tpl',g.template_id,'level',g.level,'subs',g.subs,'elem',g.elem
  ) order by g.created_at,g.uid),'[]'::jsonb) into v_gear
  from public.player_gear g where g.user_id=p_user_id;
  select coalesce(jsonb_agg(jsonb_build_object(
    'character_id',e.character_id,'slot',e.slot,'gear_uid',e.gear_uid
  ) order by e.character_id,e.slot),'[]'::jsonb) into v_equipment
  from public.player_equipment e where e.user_id=p_user_id;
  select coalesce(jsonb_agg(jsonb_build_object('item_id',i.item_id,'quantity',i.quantity) order by i.item_id),'[]'::jsonb)
  into v_inventory from public.player_inventory i where i.user_id=p_user_id;
  return jsonb_build_object(
    'gear',v_gear,'equipment',v_equipment,'inventory',v_inventory,
    'profile',jsonb_build_object('user_id',v_profile.user_id,'display_name',v_profile.display_name,
      'level',v_profile.level,'account_tier',v_profile.account_tier,'exp',v_profile.exp,
      'gold',v_profile.gold,'gems',v_profile.gems,'energy',v_profile.energy,
      'energy_max',v_profile.energy_max,'energy_updated_at',v_profile.energy_updated_at)
  );
end;
$$;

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
  v_cost := case when p_count=1 then 40 else 200 end;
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

create or replace function private.player_gear_equip(p_user_id uuid,p_character_id text,p_gear_uid uuid)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare v_tpl public.gear_templates%rowtype;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'server role required'; end if;
  if not exists(select 1 from public.player_characters where user_id=p_user_id and character_id=p_character_id) then
    raise exception 'ตัวละครนี้ไม่ได้อยู่ในบัญชี';
  end if;
  select t.* into strict v_tpl
  from public.player_gear g join public.gear_templates t on t.template_id=g.template_id
  where g.user_id=p_user_id and g.uid=p_gear_uid;
  delete from public.player_equipment where user_id=p_user_id and gear_uid=p_gear_uid;
  insert into public.player_equipment(user_id,character_id,slot,gear_uid)
  values(p_user_id,p_character_id,v_tpl.slot,p_gear_uid)
  on conflict(user_id,character_id,slot) do update set gear_uid=excluded.gear_uid,equipped_at=now();
  return private.player_gear_sync(p_user_id);
end;
$$;

create or replace function private.player_gear_unequip(p_user_id uuid,p_character_id text,p_slot text)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'server role required'; end if;
  if p_slot not in ('weapon','armor','acc') then raise exception 'invalid gear slot'; end if;
  if not exists(select 1 from public.player_characters where user_id=p_user_id and character_id=p_character_id) then
    raise exception 'ตัวละครนี้ไม่ได้อยู่ในบัญชี';
  end if;
  delete from public.player_equipment where user_id=p_user_id and character_id=p_character_id and slot=p_slot;
  return private.player_gear_sync(p_user_id);
end;
$$;

create or replace function private.player_gear_enhance(p_user_id uuid,p_request_id uuid,p_gear_uid uuid)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_existing public.player_gear_enhance_requests%rowtype;
  v_gear public.player_gear%rowtype;
  v_profile public.player_profiles%rowtype;
  v_level integer;
  v_gold integer;
  v_basic integer;
  v_advanced integer;
  v_rate numeric;
  v_success boolean;
  v_sync jsonb;
  v_result jsonb;
  v_basic_have integer;
  v_advanced_have integer;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'server role required'; end if;
  if p_user_id is null or p_request_id is null or p_gear_uid is null then raise exception 'invalid enhancement request'; end if;
  insert into public.player_gear_enhance_requests(user_id,request_id,gear_uid,result)
  values(p_user_id,p_request_id,p_gear_uid,null)
  on conflict(user_id,request_id) do nothing;
  select * into strict v_existing from public.player_gear_enhance_requests
  where user_id=p_user_id and request_id=p_request_id for update;
  if v_existing.gear_uid<>p_gear_uid then raise exception 'enhancement request id already used for another item'; end if;
  if v_existing.result is not null then return v_existing.result; end if;
  select * into strict v_gear from public.player_gear where user_id=p_user_id and uid=p_gear_uid for update;
  v_level := v_gear.level + 1;
  if v_level>20 then raise exception 'อุปกรณ์ถึงระดับสูงสุดแล้ว'; end if;
  v_gold := 250 + v_level*v_level*100;
  v_basic := case when v_level<=10 then 1 else 0 end;
  v_advanced := case when v_level>=11 then 1 else 0 end;
  v_rate := case when v_level<=5 then 1 when v_level<=10 then 0.85 when v_level<=15 then 0.65 else 0.45 end;
  select * into strict v_profile from public.player_profiles where user_id=p_user_id for update;
  select coalesce((select quantity from public.player_inventory where user_id=p_user_id and item_id='basic_stone'),0),
         coalesce((select quantity from public.player_inventory where user_id=p_user_id and item_id='advanced_stone'),0)
  into v_basic_have,v_advanced_have;
  if v_profile.gold<v_gold then raise exception 'ทองไม่เพียงพอ'; end if;
  if v_basic_have<v_basic or v_advanced_have<v_advanced then raise exception 'หินตีบวกไม่เพียงพอ'; end if;
  v_success := random() < v_rate;
  update public.player_profiles set gold=gold-v_gold,updated_at=now() where user_id=p_user_id;
  if v_basic>0 then update public.player_inventory set quantity=quantity-v_basic,updated_at=now() where user_id=p_user_id and item_id='basic_stone'; end if;
  if v_advanced>0 then update public.player_inventory set quantity=quantity-v_advanced,updated_at=now() where user_id=p_user_id and item_id='advanced_stone'; end if;
  if v_success then update public.player_gear set level=v_level where user_id=p_user_id and uid=p_gear_uid; end if;
  v_sync := private.player_gear_sync(p_user_id);
  v_result := v_sync || jsonb_build_object('success',v_success,'level',case when v_success then v_level else v_gear.level end,
    'quote',jsonb_build_object('currentLevel',v_gear.level,'targetLevel',v_level,'gold',v_gold,'basicStones',v_basic,'advancedStones',v_advanced,'successRate',v_rate));
  update public.player_gear_enhance_requests set result=v_result
  where user_id=p_user_id and request_id=p_request_id;
  return v_result;
end;
$$;

create or replace function private.player_gear_use_exp(p_user_id uuid,p_request_id uuid,p_character_id text)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_existing public.player_gear_exp_requests%rowtype;
  v_character public.player_characters%rowtype;
  v_qty integer;
  v_level integer;
  v_exp bigint;
  v_threshold bigint;
  v_inventory jsonb;
  v_result jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'server role required'; end if;
  if p_user_id is null or p_request_id is null or p_character_id is null then raise exception 'invalid hero exp request'; end if;
  insert into public.player_gear_exp_requests(user_id,request_id,character_id,result)
  values(p_user_id,p_request_id,p_character_id,null)
  on conflict(user_id,request_id) do nothing;
  select * into strict v_existing from public.player_gear_exp_requests
  where user_id=p_user_id and request_id=p_request_id for update;
  if v_existing.character_id<>p_character_id then raise exception 'EXP request id already used for another character'; end if;
  if v_existing.result is not null then return v_existing.result; end if;
  select * into strict v_character from public.player_characters
  where user_id=p_user_id and character_id=p_character_id for update;
  select coalesce(quantity,0) into v_qty from public.player_inventory
  where user_id=p_user_id and item_id='exp_tome' for update;
  if coalesce(v_qty,0)<1 then raise exception 'ไม่มีตำรา EXP'; end if;
  if v_character.level>=60 then raise exception 'ตัวละครถึงเลเวลสูงสุดแล้ว'; end if;
  v_level:=v_character.level;
  v_exp:=v_character.exp+250;
  while v_level<60 loop
    v_threshold:=100+v_level*50;
    exit when v_exp<v_threshold;
    v_exp:=v_exp-v_threshold;
    v_level:=v_level+1;
  end loop;
  if v_level>=60 then v_exp:=0; end if;
  update public.player_characters set level=v_level,exp=v_exp
  where user_id=p_user_id and character_id=p_character_id;
  update public.player_inventory set quantity=quantity-1,updated_at=now()
  where user_id=p_user_id and item_id='exp_tome';
  select coalesce(jsonb_agg(jsonb_build_object('item_id',item_id,'quantity',quantity) order by item_id),'[]'::jsonb)
  into v_inventory from public.player_inventory where user_id=p_user_id;
  v_result:=jsonb_build_object('character',jsonb_build_object('character_id',p_character_id,'level',v_level,'exp',v_exp),'inventory',v_inventory);
  update public.player_gear_exp_requests set result=v_result
  where user_id=p_user_id and request_id=p_request_id;
  return v_result;
end;
$$;

create or replace function public.player_gear_sync(p_user_id uuid) returns jsonb
language sql security invoker set search_path='' as $$ select private.player_gear_sync(p_user_id); $$;
create or replace function public.player_gear_summon(p_user_id uuid,p_request_id uuid,p_count integer,p_items jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select private.player_gear_summon(p_user_id,p_request_id,p_count,p_items); $$;
create or replace function public.player_gear_equip(p_user_id uuid,p_character_id text,p_gear_uid uuid) returns jsonb
language sql security invoker set search_path='' as $$ select private.player_gear_equip(p_user_id,p_character_id,p_gear_uid); $$;
create or replace function public.player_gear_unequip(p_user_id uuid,p_character_id text,p_slot text) returns jsonb
language sql security invoker set search_path='' as $$ select private.player_gear_unequip(p_user_id,p_character_id,p_slot); $$;
create or replace function public.player_gear_enhance(p_user_id uuid,p_request_id uuid,p_gear_uid uuid) returns jsonb
language sql security invoker set search_path='' as $$ select private.player_gear_enhance(p_user_id,p_request_id,p_gear_uid); $$;
create or replace function public.player_gear_use_exp(p_user_id uuid,p_request_id uuid,p_character_id text) returns jsonb
language sql security invoker set search_path='' as $$ select private.player_gear_use_exp(p_user_id,p_request_id,p_character_id); $$;

revoke all on function private.player_gear_sync(uuid) from public,anon,authenticated;
revoke all on function private.player_gear_summon(uuid,uuid,integer,jsonb) from public,anon,authenticated;
revoke all on function private.player_gear_equip(uuid,text,uuid) from public,anon,authenticated;
revoke all on function private.player_gear_unequip(uuid,text,text) from public,anon,authenticated;
revoke all on function private.player_gear_enhance(uuid,uuid,uuid) from public,anon,authenticated;
revoke all on function private.player_gear_use_exp(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.player_gear_sync(uuid) from public,anon,authenticated;
revoke all on function public.player_gear_summon(uuid,uuid,integer,jsonb) from public,anon,authenticated;
revoke all on function public.player_gear_equip(uuid,text,uuid) from public,anon,authenticated;
revoke all on function public.player_gear_unequip(uuid,text,text) from public,anon,authenticated;
revoke all on function public.player_gear_enhance(uuid,uuid,uuid) from public,anon,authenticated;
revoke all on function public.player_gear_use_exp(uuid,uuid,text) from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function private.player_gear_sync(uuid) to service_role;
grant execute on function private.player_gear_summon(uuid,uuid,integer,jsonb) to service_role;
grant execute on function private.player_gear_equip(uuid,text,uuid) to service_role;
grant execute on function private.player_gear_unequip(uuid,text,text) to service_role;
grant execute on function private.player_gear_enhance(uuid,uuid,uuid) to service_role;
grant execute on function private.player_gear_use_exp(uuid,uuid,text) to service_role;
grant execute on function public.player_gear_sync(uuid) to service_role;
grant execute on function public.player_gear_summon(uuid,uuid,integer,jsonb) to service_role;
grant execute on function public.player_gear_equip(uuid,text,uuid) to service_role;
grant execute on function public.player_gear_unequip(uuid,text,text) to service_role;
grant execute on function public.player_gear_enhance(uuid,uuid,uuid) to service_role;
grant execute on function public.player_gear_use_exp(uuid,uuid,text) to service_role;
