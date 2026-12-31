-- Use real battle damage and scale weekly boss HP to guild size.
alter table public.guild_raid_scores
  add column if not exists boss_hp_total bigint not null default 0;

update public.guild_raid_scores
set boss_hp_total = greatest(1, boss_hp_remaining + damage)
where boss_hp_total = 0;

with converted as (
  select s.cycle_id, s.guild_id,
    least(150000::bigint, greatest(3000::bigint, g.member_count::bigint * 3000)) as new_hp,
    greatest(1::bigint, s.boss_hp_remaining + s.damage) as old_hp
  from public.guild_raid_scores s
  join public.guilds g on g.id = s.guild_id
  join public.guild_raid_cycles c on c.id = s.cycle_id and c.status = 'active'
)
update public.guild_raid_contributions c
set damage = round(c.damage * converted.new_hp::numeric / converted.old_hp)::bigint,
    updated_at = now()
from converted
where c.cycle_id = converted.cycle_id and c.guild_id = converted.guild_id;

with converted as (
  select s.cycle_id, s.guild_id,
    least(150000::bigint, greatest(3000::bigint, g.member_count::bigint * 3000)) as new_hp,
    greatest(1::bigint, s.boss_hp_remaining + s.damage) as old_hp
  from public.guild_raid_scores s
  join public.guilds g on g.id = s.guild_id
  join public.guild_raid_cycles c on c.id = s.cycle_id and c.status = 'active'
)
update public.guild_raid_scores s
set boss_hp_total = converted.new_hp,
    damage = least(converted.new_hp, round(s.damage * converted.new_hp::numeric / converted.old_hp)::bigint),
    boss_hp_remaining = greatest(0, converted.new_hp - least(converted.new_hp, round(s.damage * converted.new_hp::numeric / converted.old_hp)::bigint)),
    updated_at = now()
from converted
where s.cycle_id = converted.cycle_id and s.guild_id = converted.guild_id;

update public.guilds g
set raid_points = coalesce((
  select sum(c.damage) from public.guild_raid_contributions c
  join public.guild_raid_cycles r on r.id = c.cycle_id and r.status = 'active'
  where c.guild_id = g.id
), 0);

drop function if exists public.guild_raid_attack();
drop function if exists private.guild_raid_attack();

create or replace function private.guild_raid_attack(p_damage bigint)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_member public.guild_members%rowtype;
  v_cycle_id uuid;
  v_boss public.guild_boss_pool%rowtype;
  v_score public.guild_raid_scores%rowtype;
  v_damage bigint;
  v_remaining bigint;
  v_hp_total bigint;
  v_daily integer;
  v_today date := (timezone('Asia/Bangkok', now()) - interval '22 hours')::date;
begin
  if v_uid is null then raise exception 'กรุณาเข้าสู่ระบบ'; end if;
  if p_damage is null or p_damage < 1 or p_damage > 20000 then raise exception 'ค่าความเสียหายไม่ถูกต้อง'; end if;
  select * into v_member from public.guild_members where user_id = v_uid for update;
  if not found then raise exception 'เข้าร่วมกิลก่อนจึงจะลงกิลเรดได้'; end if;
  v_cycle_id := private.ensure_guild_raid_cycle();
  select b.* into v_boss from public.guild_raid_cycles c join public.guild_boss_pool b on b.id = c.boss_id where c.id = v_cycle_id;
  v_hp_total := least(150000::bigint, greatest(3000::bigint, v_member.member_count::bigint * 3000));
  insert into public.guild_raid_contributions(cycle_id, guild_id, user_id, daily_date)
  values(v_cycle_id, v_member.guild_id, v_uid, v_today)
  on conflict(cycle_id, user_id) do nothing;
  select * into v_score from public.guild_raid_scores
  where cycle_id = v_cycle_id and guild_id = v_member.guild_id for update;
  if not found then
    insert into public.guild_raid_scores(cycle_id, guild_id, damage, boss_hp_remaining, boss_hp_total)
    values(v_cycle_id, v_member.guild_id, 0, v_hp_total, v_hp_total);
    select * into v_score from public.guild_raid_scores
    where cycle_id = v_cycle_id and guild_id = v_member.guild_id for update;
  end if;
  select daily_attempts into v_daily from public.guild_raid_contributions
  where cycle_id = v_cycle_id and user_id = v_uid for update;
  if (select daily_date from public.guild_raid_contributions where cycle_id = v_cycle_id and user_id = v_uid) <> v_today then
    update public.guild_raid_contributions set daily_date = v_today, daily_attempts = 0
    where cycle_id = v_cycle_id and user_id = v_uid;
    v_daily := 0;
  end if;
  if coalesce(v_daily, 0) >= 3 then raise exception 'ใช้สิทธิ์กิลเรดครบ 3 ครั้งวันนี้แล้ว กลับมาใหม่พรุ่งนี้'; end if;
  if v_score.boss_hp_remaining <= 0 then raise exception 'กิลของคุณปราบบอสประจำสัปดาห์ได้แล้ว'; end if;
  v_damage := least(p_damage, v_score.boss_hp_remaining);
  v_remaining := v_score.boss_hp_remaining - v_damage;
  update public.guild_raid_contributions
  set damage = damage + v_damage, attacks = attacks + 1, daily_attempts = daily_attempts + 1,
      daily_date = v_today, updated_at = now()
  where cycle_id = v_cycle_id and user_id = v_uid;
  update public.guild_raid_scores
  set damage = damage + v_damage, boss_hp_remaining = v_remaining, attacks = attacks + 1, updated_at = now()
  where cycle_id = v_cycle_id and guild_id = v_member.guild_id;
  update public.guilds set raid_points = raid_points + v_damage where id = v_member.guild_id;
  update public.guild_members set last_active_at = now() where user_id = v_uid;
  return jsonb_build_object('damage', v_damage, 'remaining_hp', v_remaining, 'boss_hp', v_score.boss_hp_total,
    'cycle_id', v_cycle_id, 'daily_attempts', coalesce(v_daily, 0) + 1, 'daily_limit', 3);
end;
$$;

create or replace function public.guild_raid_attack(p_damage bigint)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.guild_raid_attack(p_damage); $$;

revoke all on function public.guild_raid_attack(bigint) from public, anon;
grant execute on function public.guild_raid_attack(bigint) to authenticated;
revoke all on function private.guild_raid_attack(bigint) from public, anon;
grant execute on function private.guild_raid_attack(bigint) to authenticated;
