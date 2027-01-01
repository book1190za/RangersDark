-- Return the complete snapshot expected by the browser account bootstrap.
-- The prior RPC returned only profile + characters, while account.ts validates
-- inventory and stage_clears as required arrays. This made successful auth
-- appear as a failed server-profile initialization.
create or replace function private.player_progress_sync()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.player_profiles%rowtype;
  v_characters jsonb;
  v_inventory jsonb;
  v_stage_clears jsonb;
begin
  if v_uid is null then
    raise exception 'กรุณาเข้าสู่ระบบก่อนโหลดข้อมูลผู้เล่น';
  end if;

  insert into public.player_profiles(user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  insert into public.player_characters(user_id, character_id, acquisition_source)
  values
    (v_uid, 'brown', 'starter'),
    (v_uid, 'cony', 'starter'),
    (v_uid, 'james', 'starter')
  on conflict (user_id, character_id) do nothing;

  select * into strict v_profile
  from public.player_profiles
  where user_id = v_uid;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'character_id', c.character_id,
        'level', c.level,
        'exp', c.exp,
        'acquired_at', c.acquired_at,
        'acquisition_source', c.acquisition_source
      ) order by c.acquired_at, c.character_id
    ),
    '[]'::jsonb
  )
  into v_characters
  from public.player_characters c
  where c.user_id = v_uid;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'item_id', i.item_id,
        'quantity', i.quantity
      ) order by i.item_id
    ),
    '[]'::jsonb
  )
  into v_inventory
  from public.player_inventory i
  where i.user_id = v_uid;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'stage_id', s.stage_id,
        'chapter', s.chapter,
        'stage_order', s.stage_order,
        'cleared_at', s.cleared_at
      ) order by s.chapter, s.stage_order, s.stage_id
    ),
    '[]'::jsonb
  )
  into v_stage_clears
  from public.player_stage_clears s
  where s.user_id = v_uid;

  return jsonb_build_object(
    'profile', jsonb_build_object(
      'user_id', v_profile.user_id,
      'display_name', v_profile.display_name,
      'level', v_profile.level,
      'account_tier', v_profile.account_tier,
      'exp', v_profile.exp,
      'gold', v_profile.gold,
      'gems', v_profile.gems,
      'energy', v_profile.energy,
      'energy_max', v_profile.energy_max,
      'energy_updated_at', v_profile.energy_updated_at
    ),
    'characters', v_characters,
    'inventory', v_inventory,
    'stage_clears', v_stage_clears
  );
end;
$$;

-- Keep the PostgREST entrypoint SECURITY INVOKER; only the private helper
-- performs privileged reads and derives the caller from auth.uid().
create or replace function public.player_progress_sync()
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.player_progress_sync();
$$;

revoke all on function private.player_progress_sync() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.player_progress_sync() to authenticated;
revoke all on function public.player_progress_sync() from public, anon;
grant execute on function public.player_progress_sync() to authenticated;
