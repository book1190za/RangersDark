-- Stable ranking tie-breaker: equal damage is ordered by the first attack time.
alter table public.guild_raid_scores add column if not exists first_attack_at timestamptz not null default now();
create index if not exists guild_raid_scores_first_attack_idx on public.guild_raid_scores(cycle_id,damage desc,first_attack_at asc);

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

