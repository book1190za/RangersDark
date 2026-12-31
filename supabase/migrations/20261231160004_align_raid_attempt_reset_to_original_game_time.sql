alter table public.guild_raid_contributions alter column daily_date set default ((timezone('Asia/Bangkok',now())-interval '22 hours')::date);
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

