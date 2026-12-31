-- Leadership transfer, disband, and fair raid-score removal when a member is kicked.
create or replace function private.guild_manage_member(p_target uuid,p_action text)
returns void language plpgsql security definer set search_path=''
as $$
declare
  v_uid uuid:=auth.uid();v_actor public.guild_members%rowtype;v_target public.guild_members%rowtype;v_damage bigint;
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
    select damage into v_damage from public.guild_raid_contributions c join public.guild_raid_cycles r on r.id=c.cycle_id and r.status='active' where c.user_id=p_target and c.guild_id=v_actor.guild_id;
    if coalesce(v_damage,0)>0 then
      update public.guild_raid_scores s set damage=greatest(0,s.damage-v_damage),boss_hp_remaining=least(s.boss_hp_remaining+v_damage,5000000),updated_at=now()
      from public.guild_raid_cycles r where s.cycle_id=r.id and r.status='active' and s.guild_id=v_actor.guild_id;
      update public.guilds set raid_points=greatest(0,raid_points-v_damage) where id=v_actor.guild_id;
    end if;
    delete from public.guild_raid_contributions where user_id=p_target and guild_id=v_actor.guild_id and cycle_id in(select id from public.guild_raid_cycles where status='active');
    delete from public.guild_members where user_id=p_target;
    update public.guilds set member_count=greatest(1,member_count-1) where id=v_actor.guild_id;
  else raise exception 'คำสั่งไม่ถูกต้อง';end if;
end;
$$;
create or replace function private.guild_transfer_leadership(p_target uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid();v_actor public.guild_members%rowtype;v_target public.guild_members%rowtype;
begin
  if v_uid is null then raise exception 'กรุณาเข้าสู่ระบบ';end if;
  select * into v_actor from public.guild_members where user_id=v_uid for update;
  if not found or v_actor.role<>'leader' then raise exception 'เฉพาะหัวหน้ากิลเท่านั้น';end if;
  select * into v_target from public.guild_members where user_id=p_target and guild_id=v_actor.guild_id for update;
  if not found or p_target=v_uid then raise exception 'เลือกสมาชิกในกิลคนอื่นเพื่อโอนตำแหน่ง';end if;
  update public.guilds set leader_id=p_target where id=v_actor.guild_id;
  update public.guild_members set role=case when user_id=p_target then 'leader' else 'member' end where user_id in(v_uid,p_target);
end;
$$;
create or replace function private.guild_disband()
returns void language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid();v_guild uuid;
begin
  if v_uid is null then raise exception 'กรุณาเข้าสู่ระบบ';end if;
  select guild_id into v_guild from public.guild_members where user_id=v_uid and role='leader' for update;
  if not found then raise exception 'เฉพาะหัวหน้ากิลเท่านั้นที่ยุบกิลได้';end if;
  delete from public.guilds where id=v_guild;
end;
$$;
create or replace function public.guild_transfer_leadership(p_target uuid)
returns void language sql security invoker set search_path='' as $$ select private.guild_transfer_leadership(p_target); $$;
create or replace function public.guild_disband()
returns void language sql security invoker set search_path='' as $$ select private.guild_disband(); $$;
revoke all on function public.guild_transfer_leadership(uuid),public.guild_disband() from public,anon;
grant execute on function public.guild_transfer_leadership(uuid),public.guild_disband() to authenticated;
revoke all on function private.guild_transfer_leadership(uuid),private.guild_disband() from public,anon;
grant execute on function private.guild_transfer_leadership(uuid),private.guild_disband() to authenticated;
