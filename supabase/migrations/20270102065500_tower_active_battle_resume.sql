-- Allow any device to resume the one active tower challenge with its server-issued request key.
create or replace function public.player_tower_sync(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_highest integer;
  v_clears jsonb;
  v_active jsonb;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'server role required';
  end if;
  select coalesce(max(floor_no), 0) into v_highest
  from public.player_tower_clears where user_id = p_user_id;
  select coalesce(jsonb_agg(jsonb_build_object(
    'floor', floor_no, 'cleared_at', cleared_at
  ) order by floor_no), '[]'::jsonb) into v_clears
  from public.player_tower_clears where user_id = p_user_id;
  select case when b.battle_id is null then null else jsonb_build_object(
    'battle_id', b.battle_id, 'floor', b.floor_no, 'expires_at', b.expires_at,
    'request_id', b.request_id, 'team', b.team
  ) end into v_active
  from (select 1) seed
  left join lateral (
    select battle_id, floor_no, expires_at, request_id, team
    from public.player_tower_battles
    where user_id = p_user_id and finished_at is null and expires_at > now()
    order by created_at desc limit 1
  ) b on true;
  return jsonb_build_object('highest_floor', v_highest, 'clears', v_clears, 'active_battle', v_active);
end;
$$;
