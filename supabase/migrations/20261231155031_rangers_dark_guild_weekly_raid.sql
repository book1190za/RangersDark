-- RANGERS DARK: guilds and weekly co-op raid
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table if not exists public.guilds (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  leader_id uuid not null references auth.users(id) on delete restrict,
  member_count integer not null default 1 check(member_count between 1 and 50),
  raid_points bigint not null default 0 check(raid_points >= 0),
  created_at timestamptz not null default now()
);
create unique index if not exists guilds_name_lower_uq on public.guilds(lower(name));
create index if not exists guilds_raid_points_idx on public.guilds(raid_points desc,created_at asc);

create table if not exists public.guild_members (
  guild_id uuid not null references public.guilds(id) on delete cascade,
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Ranger',
  role text not null default 'member' check(role in ('leader','officer','member')),
  joined_at timestamptz not null default now(),
  last_active_at timestamptz not null default now()
);
create index if not exists guild_members_guild_idx on public.guild_members(guild_id,joined_at);

create table if not exists public.guild_boss_pool (
  id text primary key,name text not null,asset_variant_id text not null,
  description text not null default '',base_hp bigint not null default 5000000 check(base_hp>0),
  is_active boolean not null default true
);
insert into public.guild_boss_pool(id,name,asset_variant_id,description,base_hp) values
('ch01_boss_final','Whispering Woods Guardian','u91011-della','ผู้พิทักษ์แห่งพงไพร',5000000),
('ch02_boss_final','Ember Canyon Guardian','u1136h-moon','ผู้พิทักษ์หุบเขาเพลิง',5000000),
('ch03_boss_final','Sunken Kingdom Guardian','u91017-jane','ผู้พิทักษ์อาณาจักรใต้น้ำ',5000000),
('ch04_boss_final','Frostbound Peaks Guardian','u91022-thor','ผู้พิทักษ์ยอดเขาน้ำแข็ง',5000000),
('ch05_boss_final','Cursed Wastes Guardian','u1137h-cony','ผู้พิทักษ์ดินแดนต้องสาป',5000000),
('ch06_boss_final','Skyforge Citadel Guardian','u91030-baal','ผู้พิทักษ์ป้อมปราการฟากฟ้า',5000000),
('ch07_boss_final','Verdant Abyss Guardian','u91028-paul','ผู้พิทักษ์หุบเหวสีมรกต',5000000),
('ch08_boss_final','Crimson Moon Guardian','u1138h-james','ผู้พิทักษ์จันทราสีชาด',5000000),
('ch09_boss_final','Astral Rift Guardian','u91003-bomby','ผู้พิทักษ์รอยแยกดารา',5000000),
('ch10_boss_final','Eclipse Throne Guardian','u1090h-boss','ผู้พิทักษ์บัลลังก์สุริยุปราคา',5000000)
on conflict(id) do update set name=excluded.name,asset_variant_id=excluded.asset_variant_id,description=excluded.description,base_hp=excluded.base_hp,is_active=true;

create table if not exists public.guild_raid_cycles (
  id uuid primary key default gen_random_uuid(),
  boss_id text not null references public.guild_boss_pool(id),
  starts_at timestamptz not null,ends_at timestamptz not null,
  status text not null default 'active' check(status in ('active','completed')),
  previous_boss_id text,closed_at timestamptz,created_at timestamptz not null default now(),
  check(ends_at>starts_at)
);
create unique index if not exists guild_raid_one_active_cycle_uq on public.guild_raid_cycles((status)) where status='active';

create table if not exists public.guild_raid_scores (
  cycle_id uuid not null references public.guild_raid_cycles(id) on delete cascade,
  guild_id uuid not null references public.guilds(id) on delete cascade,
  damage bigint not null default 0 check(damage>=0),
  boss_hp_remaining bigint not null default 5000000 check(boss_hp_remaining>=0),
  attacks integer not null default 0,first_attack_at timestamptz not null default now(),updated_at timestamptz not null default now(),
  primary key(cycle_id,guild_id)
);
create index if not exists guild_raid_scores_rank_idx on public.guild_raid_scores(cycle_id,damage desc,first_attack_at asc);

create table if not exists public.guild_raid_contributions (
  cycle_id uuid not null references public.guild_raid_cycles(id) on delete cascade,
  guild_id uuid not null references public.guilds(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  damage bigint not null default 0 check(damage>=0),attacks integer not null default 0,
  daily_attempts integer not null default 0 check(daily_attempts between 0 and 3),
  daily_date date not null default((timezone('Asia/Bangkok',now())-interval '22 hours')::date),
  updated_at timestamptz not null default now(),primary key(cycle_id,user_id)
);
create index if not exists guild_raid_contributions_guild_idx on public.guild_raid_contributions(cycle_id,guild_id,damage desc);

create table if not exists public.guild_raid_rewards (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.guild_raid_cycles(id) on delete cascade,
  guild_id uuid not null references public.guilds(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  guild_rank integer not null check(guild_rank between 1 and 10),
  diamonds integer not null check(diamonds>0),
  created_at timestamptz not null default now(),unique(cycle_id,user_id)
);
create index if not exists guild_raid_rewards_user_idx on public.guild_raid_rewards(user_id,created_at desc);

alter table public.guilds enable row level security;
alter table public.guild_members enable row level security;
alter table public.guild_boss_pool enable row level security;
alter table public.guild_raid_cycles enable row level security;
alter table public.guild_raid_scores enable row level security;
alter table public.guild_raid_contributions enable row level security;
alter table public.guild_raid_rewards enable row level security;

create or replace function private.is_guild_member(p_guild_id uuid)
returns boolean language sql stable security definer set search_path=''
as $$ select auth.uid() is not null and exists(select 1 from public.guild_members m where m.guild_id=p_guild_id and m.user_id=auth.uid()); $$;
revoke all on function private.is_guild_member(uuid) from public,anon;
grant execute on function private.is_guild_member(uuid) to authenticated;

drop policy if exists guilds_public_read on public.guilds;
create policy guilds_public_read on public.guilds for select to authenticated using(true);
drop policy if exists guild_members_same_guild_read on public.guild_members;
create policy guild_members_same_guild_read on public.guild_members for select to authenticated using(user_id=(select auth.uid()) or private.is_guild_member(guild_id));
drop policy if exists guild_boss_pool_read on public.guild_boss_pool;
create policy guild_boss_pool_read on public.guild_boss_pool for select to authenticated using(true);
drop policy if exists guild_raid_cycles_read on public.guild_raid_cycles;
create policy guild_raid_cycles_read on public.guild_raid_cycles for select to authenticated using(true);
drop policy if exists guild_raid_scores_read on public.guild_raid_scores;
create policy guild_raid_scores_read on public.guild_raid_scores for select to authenticated using(true);
drop policy if exists guild_raid_contributions_read on public.guild_raid_contributions;
create policy guild_raid_contributions_read on public.guild_raid_contributions for select to authenticated using(user_id=(select auth.uid()) or private.is_guild_member(guild_id));
drop policy if exists guild_raid_rewards_read_own on public.guild_raid_rewards;
create policy guild_raid_rewards_read_own on public.guild_raid_rewards for select to authenticated using(user_id=(select auth.uid()));

grant select on public.guilds,public.guild_members,public.guild_boss_pool,public.guild_raid_cycles,public.guild_raid_scores,public.guild_raid_contributions,public.guild_raid_rewards to authenticated;
revoke insert,update,delete,truncate,references,trigger on public.guilds,public.guild_members,public.guild_boss_pool,public.guild_raid_cycles,public.guild_raid_scores,public.guild_raid_contributions,public.guild_raid_rewards from anon,authenticated;

create or replace function private.ensure_guild_raid_cycle()
returns uuid language plpgsql security definer set search_path=''
as $$
declare
  v_cycle public.guild_raid_cycles%rowtype;v_boss public.guild_boss_pool%rowtype;
  v_previous text;v_cycle_id uuid;v_start timestamptz;v_end timestamptz;
  v_payout_count bigint:=0;v_had_cycle boolean:=false;
begin
  perform pg_advisory_xact_lock(hashtext('rangers-dark-weekly-guild-raid'));
  select * into v_cycle from public.guild_raid_cycles where status='active' order by starts_at desc limit 1 for update;
  if v_cycle.id is not null then
    v_had_cycle:=true;
    if v_cycle.ends_at>now() then return v_cycle.id; end if;
    v_cycle_id:=v_cycle.id;v_previous:=v_cycle.boss_id;
    with ranked as (
      select s.guild_id,row_number() over(order by s.damage desc,s.first_attack_at asc,s.guild_id asc)::integer as guild_rank
      from public.guild_raid_scores s where s.cycle_id=v_cycle_id and s.damage>0
    ), reward_rows as (
      insert into public.guild_raid_rewards(cycle_id,guild_id,user_id,guild_rank,diamonds)
      select v_cycle_id,c.guild_id,c.user_id,r.guild_rank,
        case r.guild_rank when 1 then 1500 when 2 then 1200 when 3 then 1000 when 4 then 800 when 5 then 700 else 500 end
      from ranked r join public.guild_raid_contributions c on c.cycle_id=v_cycle_id and c.guild_id=r.guild_id and c.damage>0
      where r.guild_rank<=10 on conflict(cycle_id,user_id) do nothing returning user_id,diamonds
    ), save_updates as (
      update public.player_saves ps set save_data=jsonb_set(ps.save_data,'{lr:profile}',to_jsonb((
        jsonb_set(
          case when jsonb_typeof(ps.save_data->'lr:profile')='string' then coalesce((ps.save_data->>'lr:profile')::jsonb,'{}'::jsonb)
          else coalesce(ps.save_data->'lr:profile','{}'::jsonb) end,
          '{gem}',to_jsonb(coalesce(nullif((case when jsonb_typeof(ps.save_data->'lr:profile')='string'
          then (ps.save_data->>'lr:profile')::jsonb else ps.save_data->'lr:profile' end)->>'gem','')::integer,0)+rr.diamonds),true
        )::text
      )),true)
      from reward_rows rr where ps.user_id=rr.user_id returning ps.user_id
    ) select count(*) into v_payout_count from save_updates;
    update public.guild_raid_cycles set status='completed',closed_at=now() where id=v_cycle.id;
    update public.guilds set raid_points=0;
    v_start:=v_cycle.ends_at;if v_start+interval '7 days'<=now() then v_start:=now();end if;
    v_end:=v_start+interval '7 days';
  else
    v_start:=now();v_end:=v_start+interval '7 days';
  end if;
  select * into v_boss from public.guild_boss_pool where is_active and (v_previous is null or id<>v_previous) order by random() limit 1;
  if v_boss.id is null then select * into v_boss from public.guild_boss_pool where is_active order by random() limit 1; end if;
  if v_boss.id is null then raise exception 'ไม่พบข้อมูลบอสกิลเรด';end if;
  insert into public.guild_raid_cycles(boss_id,starts_at,ends_at,previous_boss_id) values(v_boss.id,v_start,v_end,v_previous) returning id into v_cycle_id;
  return v_cycle_id;
end;
$$;
revoke all on function private.ensure_guild_raid_cycle() from public,anon;
grant execute on function private.ensure_guild_raid_cycle() to authenticated;

create or replace function private.guild_create(p_name text,p_description text,p_display_name text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid();v_guild uuid;v_name text:=btrim(coalesce(p_name,''));
begin
  if v_uid is null then raise exception 'กรุณาเข้าสู่ระบบ';end if;
  if exists(select 1 from public.guild_members where user_id=v_uid) then raise exception 'คุณอยู่ในกิลแล้ว';end if;
  if length(v_name)<3 or length(v_name)>24 then raise exception 'ชื่อกิลต้องมี 3-24 ตัวอักษร';end if;
  insert into public.guilds(name,description,leader_id) values(v_name,left(btrim(coalesce(p_description,'')),160),v_uid) returning id into v_guild;
  insert into public.guild_members(guild_id,user_id,display_name,role) values(v_guild,v_uid,left(coalesce(nullif(btrim(p_display_name),''),'Ranger'),24),'leader');
  return v_guild;
exception when unique_violation then raise exception 'ชื่อกิลนี้ถูกใช้แล้ว';
end;
$$;

create or replace function private.guild_join(p_guild_id uuid,p_display_name text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid();v_count integer;
begin
  if v_uid is null then raise exception 'กรุณาเข้าสู่ระบบ';end if;
  if exists(select 1 from public.guild_members where user_id=v_uid) then raise exception 'คุณอยู่ในกิลแล้ว';end if;
  select member_count into v_count from public.guilds where id=p_guild_id for update;
  if not found then raise exception 'ไม่พบกิลนี้';end if;
  if v_count>=50 then raise exception 'กิลเต็มแล้ว (สูงสุด 50 คน)';end if;
  insert into public.guild_members(guild_id,user_id,display_name,role) values(p_guild_id,v_uid,left(coalesce(nullif(btrim(p_display_name),''),'Ranger'),24),'member');
  update public.guilds set member_count=member_count+1 where id=p_guild_id;
  return p_guild_id;
end;
$$;

create or replace function private.guild_leave()
returns void language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid();v_member public.guild_members%rowtype;v_damage bigint;
begin
  if v_uid is null then raise exception 'กรุณาเข้าสู่ระบบ';end if;
  select * into v_member from public.guild_members where user_id=v_uid for update;
  if not found then raise exception 'คุณยังไม่ได้อยู่ในกิล';end if;
  if v_member.role='leader' then raise exception 'หัวหน้ากิลต้องโอนตำแหน่งหัวหน้าก่อนออกจากกิล';end if;
  select damage into v_damage from public.guild_raid_contributions c join public.guild_raid_cycles r on r.id=c.cycle_id and r.status='active' where c.user_id=v_uid and c.guild_id=v_member.guild_id;
  if coalesce(v_damage,0)>0 then
    update public.guild_raid_scores s set damage=greatest(0,s.damage-v_damage),boss_hp_remaining=least(boss_hp_remaining+v_damage,5000000),updated_at=now()
    from public.guild_raid_cycles r where s.cycle_id=r.id and r.status='active' and s.guild_id=v_member.guild_id;
    update public.guilds set raid_points=greatest(0,raid_points-v_damage) where id=v_member.guild_id;
  end if;
  delete from public.guild_raid_contributions where user_id=v_uid and guild_id=v_member.guild_id and cycle_id in(select id from public.guild_raid_cycles where status='active');
  delete from public.guild_members where user_id=v_uid;
  update public.guilds set member_count=greatest(1,member_count-1) where id=v_member.guild_id;
end;
$$;

create or replace function private.guild_manage_member(p_target uuid,p_action text)
returns void language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid();v_actor public.guild_members%rowtype;v_target public.guild_members%rowtype;
begin
  if v_uid is null then raise exception 'กรุณาเข้าสู่ระบบ';end if;
  select * into v_actor from public.guild_members where user_id=v_uid;
  if not found or v_actor.role not in('leader','officer') then raise exception 'ไม่มีสิทธิ์จัดการสมาชิก';end if;
  select * into v_target from public.guild_members where user_id=p_target and guild_id=v_actor.guild_id for update;
  if not found or v_target.role='leader' then raise exception 'ไม่พบสมาชิกหรือไม่สามารถจัดการหัวหน้ากิลได้';end if;
  if p_action='promote' then
    if v_actor.role<>'leader' or v_target.role<>'member' then raise exception 'เฉพาะหัวหน้ากิลสามารถแต่งตั้งรองหัวหน้า';end if;
    update public.guild_members set role='officer' where user_id=p_target;
  elsif p_action='demote' then
    if v_actor.role<>'leader' or v_target.role<>'officer' then raise exception 'เฉพาะหัวหน้ากิลสามารถปลดรองหัวหน้า';end if;
    update public.guild_members set role='member' where user_id=p_target;
  elsif p_action='kick' then
    if v_actor.role<>'leader' and v_target.role='officer' then raise exception 'รองหัวหน้าไม่สามารถเตะรองหัวหน้าด้วยกันได้';end if;
    delete from public.guild_raid_contributions where user_id=p_target and guild_id=v_actor.guild_id and cycle_id in(select id from public.guild_raid_cycles where status='active');
    delete from public.guild_members where user_id=p_target;
    update public.guilds set member_count=greatest(1,member_count-1) where id=v_actor.guild_id;
  else raise exception 'คำสั่งไม่ถูกต้อง';end if;
end;
$$;

create or replace function private.guild_raid_attack()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  v_uid uuid:=auth.uid();v_member public.guild_members%rowtype;v_cycle_id uuid;
  v_boss public.guild_boss_pool%rowtype;v_save public.player_saves%rowtype;
  v_profile jsonb;v_collection jsonb;v_level integer;v_owned integer;v_levels integer;
  v_damage bigint;v_remaining bigint;v_daily integer;v_today date:=(timezone('Asia/Bangkok',now())-interval '22 hours')::date;
  v_score public.guild_raid_scores%rowtype;
begin
  if v_uid is null then raise exception 'กรุณาเข้าสู่ระบบ';end if;
  select * into v_member from public.guild_members where user_id=v_uid for update;
  if not found then raise exception 'เข้าร่วมกิลก่อนจึงจะลงกิลเรดได้';end if;
  v_cycle_id:=private.ensure_guild_raid_cycle();
  select b.* into v_boss from public.guild_raid_cycles c join public.guild_boss_pool b on b.id=c.boss_id where c.id=v_cycle_id;
  select * into v_save from public.player_saves where user_id=v_uid;
  v_profile:=case when jsonb_typeof(v_save.save_data->'lr:profile')='string' then (v_save.save_data->>'lr:profile')::jsonb else coalesce(v_save.save_data->'lr:profile','{}'::jsonb) end;
  v_collection:=case when jsonb_typeof(v_save.save_data->'lr:collection')='string' then (v_save.save_data->>'lr:collection')::jsonb else coalesce(v_save.save_data->'lr:collection','{}'::jsonb) end;
  v_level:=greatest(1,least(100,coalesce(nullif(v_profile->>'level','')::integer,1)));
  v_owned:=least(100,coalesce(jsonb_array_length(v_collection->'ownedCharacters'),0));
  select coalesce(sum(value::integer),0) into v_levels from jsonb_each_text(coalesce(v_collection->'levels','{}'::jsonb));
  v_damage:=least(20000,1000+v_level*75+v_owned*250+least(v_levels,500)*10);
  insert into public.guild_raid_contributions(cycle_id,guild_id,user_id,daily_date) values(v_cycle_id,v_member.guild_id,v_uid,v_today) on conflict(cycle_id,user_id) do nothing;
  select * into v_score from public.guild_raid_scores where cycle_id=v_cycle_id and guild_id=v_member.guild_id for update;
  if not found then
    insert into public.guild_raid_scores(cycle_id,guild_id,boss_hp_remaining) values(v_cycle_id,v_member.guild_id,v_boss.base_hp);
    select * into v_score from public.guild_raid_scores where cycle_id=v_cycle_id and guild_id=v_member.guild_id for update;
  end if;
  select daily_attempts into v_daily from public.guild_raid_contributions where cycle_id=v_cycle_id and user_id=v_uid for update;
  if (select daily_date from public.guild_raid_contributions where cycle_id=v_cycle_id and user_id=v_uid)<>(timezone('Asia/Bangkok',now())-interval '22 hours')::date then
    update public.guild_raid_contributions set daily_date=(timezone('Asia/Bangkok',now())-interval '22 hours')::date,daily_attempts=0 where cycle_id=v_cycle_id and user_id=v_uid;
    v_daily:=0;
  end if;
  if coalesce(v_daily,0)>=3 then raise exception 'ใช้สิทธิ์กิลเรดครบ 3 ครั้งวันนี้แล้ว กลับมาใหม่พรุ่งนี้';end if;
  if v_score.boss_hp_remaining<=0 then raise exception 'กิลของคุณปราบบอสประจำสัปดาห์ได้แล้ว';end if;
  v_damage:=least(v_damage,v_score.boss_hp_remaining);v_remaining:=v_score.boss_hp_remaining-v_damage;
  update public.guild_raid_contributions set damage=damage+v_damage,attacks=attacks+1,daily_attempts=daily_attempts+1,daily_date=(timezone('Asia/Bangkok',now())-interval '22 hours')::date,updated_at=now() where cycle_id=v_cycle_id and user_id=v_uid;
  update public.guild_raid_scores set damage=damage+v_damage,boss_hp_remaining=v_remaining,attacks=attacks+1,updated_at=now() where cycle_id=v_cycle_id and guild_id=v_member.guild_id;
  update public.guilds set raid_points=raid_points+v_damage where id=v_member.guild_id;
  update public.guild_members set last_active_at=now() where user_id=v_uid;
  return jsonb_build_object('damage',v_damage,'remaining_hp',v_remaining,'boss_hp',v_boss.base_hp,'cycle_id',v_cycle_id,'daily_attempts',coalesce(v_daily,0)+1,'daily_limit',3);
end;
$$;

create or replace function public.guild_create(p_name text,p_description text default '',p_display_name text default 'Ranger')
returns uuid language sql security invoker set search_path='' as $$ select private.guild_create(p_name,p_description,p_display_name); $$;
create or replace function public.guild_join(p_guild_id uuid,p_display_name text default 'Ranger')
returns uuid language sql security invoker set search_path='' as $$ select private.guild_join(p_guild_id,p_display_name); $$;
create or replace function public.guild_leave()
returns void language sql security invoker set search_path='' as $$ select private.guild_leave(); $$;
create or replace function public.guild_manage_member(p_target uuid,p_action text)
returns void language sql security invoker set search_path='' as $$ select private.guild_manage_member(p_target,p_action); $$;
create or replace function public.guild_raid_sync()
returns jsonb language plpgsql security invoker set search_path=''
as $$
declare v_id uuid;v_result jsonb;
begin
  v_id:=private.ensure_guild_raid_cycle();
  select jsonb_build_object('cycle',to_jsonb(c),'boss',to_jsonb(b)) into v_result
  from public.guild_raid_cycles c join public.guild_boss_pool b on b.id=c.boss_id where c.id=v_id;
  return v_result;
end;
$$;
create or replace function public.guild_raid_attack()
returns jsonb language sql security invoker set search_path='' as $$ select private.guild_raid_attack(); $$;

revoke all on function public.guild_create(text,text,text),public.guild_join(uuid,text),public.guild_leave(),public.guild_manage_member(uuid,text),public.guild_raid_sync(),public.guild_raid_attack() from public,anon;
grant execute on function public.guild_create(text,text,text),public.guild_join(uuid,text),public.guild_leave(),public.guild_manage_member(uuid,text),public.guild_raid_sync(),public.guild_raid_attack() to authenticated;
revoke all on function private.guild_create(text,text,text),private.guild_join(uuid,text),private.guild_leave(),private.guild_manage_member(uuid,text),private.guild_raid_attack(),private.ensure_guild_raid_cycle() from public,anon;
grant execute on function private.guild_create(text,text,text),private.guild_join(uuid,text),private.guild_leave(),private.guild_manage_member(uuid,text),private.guild_raid_attack(),private.ensure_guild_raid_cycle() to authenticated;
