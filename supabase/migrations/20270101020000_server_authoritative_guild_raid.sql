-- Server-authoritative, turn-based weekly Guild Raid.
create table if not exists public.guild_raid_battles (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  guild_id uuid not null references public.guilds(id) on delete cascade,
  cycle_id uuid not null references public.guild_raid_cycles(id) on delete cascade,
  boss_id text not null references public.guild_boss_pool(id),
  seed bigint not null,
  team jsonb not null,
  boss_hp_remaining bigint not null check (boss_hp_remaining >= 0),
  boss_hp_total bigint not null check (boss_hp_total > 0),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 minutes'),
  result jsonb,
  unique(user_id, request_id)
);
create index if not exists guild_raid_battles_user_active_idx
  on public.guild_raid_battles(user_id, expires_at) where result is null;
create unique index if not exists guild_raid_one_open_battle_per_user
  on public.guild_raid_battles(user_id) where result is null;
alter table public.guild_raid_battles enable row level security;
revoke all on table public.guild_raid_battles from public, anon, authenticated;
grant all on table public.guild_raid_battles to service_role;
grant usage on schema private to service_role;

-- The old damage RPC is no longer callable from browser roles.
revoke all on function public.guild_raid_attack(bigint) from public, anon, authenticated, service_role;
revoke all on function private.guild_raid_attack(bigint) from public, anon, authenticated, service_role;
grant execute on function private.ensure_guild_raid_cycle() to service_role;

create or replace function private.guild_raid_start(
  p_user_id uuid, p_request_id uuid, p_boss_id text, p_team jsonb, p_seed bigint
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_member public.guild_members%rowtype;
  v_cycle public.guild_raid_cycles%rowtype;
  v_boss public.guild_boss_pool%rowtype;
  v_score public.guild_raid_scores%rowtype;
  v_battle public.guild_raid_battles%rowtype;
  v_today date := (timezone('Asia/Bangkok', now()) - interval '22 hours')::date;
  v_daily integer;
  v_member_count integer;
  v_hp_total bigint;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'server role required'; end if;
  if p_user_id is null or p_request_id is null or p_seed is null or p_seed < 0 then raise exception 'invalid raid request'; end if;
  if jsonb_typeof(p_team) <> 'array' or jsonb_array_length(p_team) not between 1 and 3 then raise exception 'invalid raid team'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_team) x
    where coalesce(x->>'classId','') = '' or coalesce(x->>'characterId','') = ''
      or coalesce(x->>'row','') not in ('front','back')
      or coalesce((x->>'lane')::integer,-1) < 0
      or (x->>'row' = 'front' and (x->>'lane')::integer > 1)
      or (x->>'row' = 'back' and (x->>'lane')::integer > 2)
  ) then raise exception 'invalid raid formation'; end if;
  if (select count(distinct x->>'characterId') from jsonb_array_elements(p_team) x) <> jsonb_array_length(p_team)
    or (select count(distinct (x->>'row') || '-' || (x->>'lane')) from jsonb_array_elements(p_team) x) <> jsonb_array_length(p_team)
  then raise exception 'duplicate raid team slot'; end if;

  select * into v_battle from public.guild_raid_battles
  where user_id = p_user_id and request_id = p_request_id for update;
  if found then
    if v_battle.team <> p_team or v_battle.boss_id <> p_boss_id then raise exception 'raid request id reused'; end if;
    return jsonb_build_object('battle_id',v_battle.id,'seed',v_battle.seed,'boss_id',v_battle.boss_id,
      'guild_id',v_battle.guild_id,'cycle_id',v_battle.cycle_id,'boss_hp_remaining',v_battle.boss_hp_remaining,
      'boss_hp_total',v_battle.boss_hp_total,'expires_at',v_battle.expires_at,'result',v_battle.result);
  end if;

  update public.guild_raid_battles set result=jsonb_build_object('status','expired')
  where user_id=p_user_id and result is null and expires_at<=now();
  if exists(select 1 from public.guild_raid_battles where user_id=p_user_id and result is null and expires_at>now()) then
    raise exception 'คุณมีการต่อสู้กิลเรดที่ยังไม่จบ';
  end if;

  select * into v_member from public.guild_members where user_id=p_user_id for update;
  if not found then raise exception 'เข้าร่วมกิลก่อนจึงจะลงกิลเรดได้'; end if;
  insert into public.player_profiles(user_id) values(p_user_id) on conflict(user_id) do nothing;
  insert into public.player_characters(user_id,character_id,level,exp,acquisition_source)
  values (p_user_id,'brown',1,0,'starter'),(p_user_id,'cony',1,0,'starter'),(p_user_id,'james',1,0,'starter')
  on conflict(user_id,character_id) do nothing;
  if exists (
    select 1 from jsonb_array_elements(p_team) x
    where not exists(select 1 from public.player_characters pc where pc.user_id=p_user_id and pc.character_id=x->>'characterId')
  ) then raise exception 'raid team contains an unowned Ranger'; end if;

  perform private.ensure_guild_raid_cycle();
  select * into v_cycle from public.guild_raid_cycles where status='active' order by starts_at desc limit 1 for update;
  if not found or v_cycle.boss_id <> p_boss_id then raise exception 'บอสกิลเรดเปลี่ยนแล้ว กรุณาโหลดข้อมูลใหม่'; end if;
  select * into v_boss from public.guild_boss_pool where id=v_cycle.boss_id and is_active;
  if not found then raise exception 'ไม่พบข้อมูลบอสกิลเรด'; end if;

  select member_count into v_member_count from public.guilds where id=v_member.guild_id;
  v_hp_total := least(150000::bigint,greatest(3000::bigint,coalesce(v_member_count,1)::bigint*3000));
  insert into public.guild_raid_scores(cycle_id,guild_id,damage,boss_hp_remaining,boss_hp_total)
  values(v_cycle.id,v_member.guild_id,0,v_hp_total,v_hp_total)
  on conflict(cycle_id,guild_id) do nothing;
  select * into v_score from public.guild_raid_scores where cycle_id=v_cycle.id and guild_id=v_member.guild_id for update;
  if v_score.boss_hp_total=0 then
    update public.guild_raid_scores
    set boss_hp_total=v_hp_total,boss_hp_remaining=greatest(0,v_hp_total-damage),updated_at=now()
    where cycle_id=v_cycle.id and guild_id=v_member.guild_id;
    select * into v_score from public.guild_raid_scores where cycle_id=v_cycle.id and guild_id=v_member.guild_id for update;
  end if;
  if v_score.boss_hp_remaining<=0 then raise exception 'กิลของคุณปราบบอสประจำสัปดาห์ได้แล้ว'; end if;

  insert into public.guild_raid_contributions(cycle_id,guild_id,user_id,daily_date)
  values(v_cycle.id,v_member.guild_id,p_user_id,v_today)
  on conflict(cycle_id,user_id) do nothing;
  select daily_attempts into v_daily from public.guild_raid_contributions
  where cycle_id=v_cycle.id and user_id=p_user_id for update;
  if (select daily_date from public.guild_raid_contributions where cycle_id=v_cycle.id and user_id=p_user_id) <> v_today then
    update public.guild_raid_contributions set daily_date=v_today,daily_attempts=0
    where cycle_id=v_cycle.id and user_id=p_user_id;
    v_daily:=0;
  end if;
  if coalesce(v_daily,0)>=3 then raise exception 'ใช้สิทธิ์กิลเรดครบ 3 ครั้งวันนี้แล้ว'; end if;
  update public.guild_raid_contributions set daily_attempts=daily_attempts+1,daily_date=v_today,updated_at=now()
  where cycle_id=v_cycle.id and user_id=p_user_id;

  insert into public.guild_raid_battles(request_id,user_id,guild_id,cycle_id,boss_id,seed,team,boss_hp_remaining,boss_hp_total)
  values(p_request_id,p_user_id,v_member.guild_id,v_cycle.id,v_boss.id,p_seed,p_team,v_score.boss_hp_remaining,v_score.boss_hp_total)
  returning * into v_battle;
  return jsonb_build_object('battle_id',v_battle.id,'seed',v_battle.seed,'boss_id',v_battle.boss_id,
    'guild_id',v_battle.guild_id,'cycle_id',v_battle.cycle_id,'boss_hp_remaining',v_battle.boss_hp_remaining,
    'boss_hp_total',v_battle.boss_hp_total,'daily_attempts',coalesce(v_daily,0)+1,'daily_limit',3,'expires_at',v_battle.expires_at);
end;
$$;

create or replace function private.guild_raid_finish(p_user_id uuid,p_battle_id uuid,p_damage bigint)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_battle public.guild_raid_battles%rowtype;
  v_member public.guild_members%rowtype;
  v_score public.guild_raid_scores%rowtype;
  v_contribution public.guild_raid_contributions%rowtype;
  v_damage bigint;
  v_remaining bigint;
  v_daily integer;
  v_result jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'server role required'; end if;
  if p_user_id is null or p_battle_id is null or p_damage is null or p_damage < 0 or p_damage > 200000 then raise exception 'invalid raid result'; end if;
  select * into v_battle from public.guild_raid_battles where id=p_battle_id and user_id=p_user_id for update;
  if not found then raise exception 'ไม่พบการต่อสู้กิลเรด'; end if;
  if v_battle.result is not null then return v_battle.result; end if;
  if v_battle.expires_at<=now() then
    v_result:=jsonb_build_object('status','expired','damage',0);
    update public.guild_raid_battles set result=v_result where id=v_battle.id;
    return v_result;
  end if;
  select * into v_member from public.guild_members where user_id=p_user_id and guild_id=v_battle.guild_id for update;
  if not found then
    v_result:=jsonb_build_object('status','cancelled','damage',0);
    update public.guild_raid_battles set result=v_result where id=v_battle.id;
    return v_result;
  end if;
  if not exists(select 1 from public.guild_raid_cycles where id=v_battle.cycle_id and status='active') then
    v_result:=jsonb_build_object('status','expired','damage',0);
    update public.guild_raid_battles set result=v_result where id=v_battle.id;
    return v_result;
  end if;
  select * into v_score from public.guild_raid_scores where cycle_id=v_battle.cycle_id and guild_id=v_battle.guild_id for update;
  select * into v_contribution from public.guild_raid_contributions where cycle_id=v_battle.cycle_id and user_id=p_user_id for update;
  if not found then raise exception 'raid contribution row missing'; end if;
  v_damage:=least(p_damage,greatest(0,v_score.boss_hp_remaining));
  v_remaining:=greatest(0,v_score.boss_hp_remaining-v_damage);
  update public.guild_raid_contributions set damage=damage+v_damage,attacks=attacks+1,updated_at=now()
  where cycle_id=v_battle.cycle_id and user_id=p_user_id;
  update public.guild_raid_scores set damage=damage+v_damage,boss_hp_remaining=v_remaining,attacks=attacks+1,updated_at=now()
  where cycle_id=v_battle.cycle_id and guild_id=v_battle.guild_id;
  update public.guilds set raid_points=raid_points+v_damage where id=v_battle.guild_id;
  update public.guild_members set last_active_at=now() where user_id=p_user_id;
  select daily_attempts into v_daily from public.guild_raid_contributions where cycle_id=v_battle.cycle_id and user_id=p_user_id;
  v_result:=jsonb_build_object('status','completed','damage',v_damage,'remaining_hp',v_remaining,
    'boss_hp',v_score.boss_hp_total,'cycle_id',v_battle.cycle_id,'daily_attempts',v_daily,'daily_limit',3);
  update public.guild_raid_battles set result=v_result where id=v_battle.id;
  return v_result;
end;
$$;

create or replace function private.guild_raid_cancel(p_user_id uuid,p_battle_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_battle public.guild_raid_battles%rowtype;v_result jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'server role required'; end if;
  select * into v_battle from public.guild_raid_battles where id=p_battle_id and user_id=p_user_id for update;
  if not found then raise exception 'ไม่พบการต่อสู้กิลเรด'; end if;
  if v_battle.result is not null then return v_battle.result; end if;
  v_result:=jsonb_build_object('status','cancelled','damage',0);
  update public.guild_raid_battles set result=v_result where id=v_battle.id;
  return v_result;
end;
$$;

create or replace function public.guild_raid_start(p_user_id uuid,p_request_id uuid,p_boss_id text,p_team jsonb,p_seed bigint)
returns jsonb language sql security invoker set search_path=''
as $$ select private.guild_raid_start(p_user_id,p_request_id,p_boss_id,p_team,p_seed); $$;
create or replace function public.guild_raid_finish(p_user_id uuid,p_battle_id uuid,p_damage bigint)
returns jsonb language sql security invoker set search_path=''
as $$ select private.guild_raid_finish(p_user_id,p_battle_id,p_damage); $$;
create or replace function public.guild_raid_cancel(p_user_id uuid,p_battle_id uuid)
returns jsonb language sql security invoker set search_path=''
as $$ select private.guild_raid_cancel(p_user_id,p_battle_id); $$;

revoke all on function private.guild_raid_start(uuid,uuid,text,jsonb,bigint) from public,anon,authenticated;
revoke all on function private.guild_raid_finish(uuid,uuid,bigint) from public,anon,authenticated;
revoke all on function private.guild_raid_cancel(uuid,uuid) from public,anon,authenticated;
revoke all on function public.guild_raid_start(uuid,uuid,text,jsonb,bigint) from public,anon,authenticated;
revoke all on function public.guild_raid_finish(uuid,uuid,bigint) from public,anon,authenticated;
revoke all on function public.guild_raid_cancel(uuid,uuid) from public,anon,authenticated;
grant execute on function private.guild_raid_start(uuid,uuid,text,jsonb,bigint) to service_role;
grant execute on function private.guild_raid_finish(uuid,uuid,bigint) to service_role;
grant execute on function private.guild_raid_cancel(uuid,uuid) to service_role;
grant execute on function public.guild_raid_start(uuid,uuid,text,jsonb,bigint) to service_role;
grant execute on function public.guild_raid_finish(uuid,uuid,bigint) to service_role;
grant execute on function public.guild_raid_cancel(uuid,uuid) to service_role;

-- Weekly raid payouts must land in the server wallet, not only legacy browser saves.
create or replace function private.credit_guild_raid_reward()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  insert into public.player_profiles(user_id,gems)
  values(new.user_id,new.diamonds)
  on conflict(user_id) do update set gems=public.player_profiles.gems+excluded.gems,updated_at=now();
  return new;
end;
$$;
revoke all on function private.credit_guild_raid_reward() from public,anon,authenticated;
drop trigger if exists credit_guild_raid_reward on public.guild_raid_rewards;
create trigger credit_guild_raid_reward after insert on public.guild_raid_rewards
for each row execute function private.credit_guild_raid_reward();

-- One-time migration of historical raid payouts from legacy player_saves into the server wallet.
insert into public.player_profiles(user_id,gems)
select user_id, sum(diamonds)::integer
from public.guild_raid_rewards
where diamonds > 0
group by user_id
on conflict(user_id) do update
set gems=public.player_profiles.gems+excluded.gems,updated_at=now();
