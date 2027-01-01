-- Daily stage-clear progress must only advance for a server-confirmed win.
-- A failed/abandoned stage has a non-null result too, but has no rewards object.
create or replace function private.player_daily_quest_record_event()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_quest_id text;
begin
  if old.result is not null or new.result is null then return new; end if;
  if tg_table_name = 'player_stage_battles'
     and (new.result->'rewards' is null or new.result->'rewards' = 'null'::jsonb) then
    return new;
  end if;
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

revoke all on function private.player_daily_quest_record_event() from public, anon, authenticated;
