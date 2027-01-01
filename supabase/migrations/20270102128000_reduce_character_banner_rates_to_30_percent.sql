-- Reduce only the normal and collaboration character banners to a 30% Ranger pool.
-- Gold consolation becomes 70%; prices, conditional rarity tiers, daily quests and gear summons stay unchanged.
do $migration$
declare
  v_def text;
  v_old_odds constant text := 'private.gacha_random_int(10000) < 6000';
  v_new_odds constant text := 'private.gacha_random_int(10000) < 7000';
  v_name text;
begin
  foreach v_name in array array['player_summon', 'player_collab_summon'] loop
    v_def := pg_get_functiondef(('private.' || v_name || '(integer,uuid)')::regprocedure);

    if position(v_old_odds in v_def) > 0 then
      v_def := replace(v_def, v_old_odds, v_new_odds);
    elsif position(v_new_odds in v_def) = 0 then
      raise exception 'Unexpected character summon odds in function: %', v_name;
    end if;

    if position('v_gem_cost := case when p_count = 1 then 100 else 900 end;' in v_def) = 0 then
      raise exception 'Unexpected character summon cost in function: %', v_name;
    end if;
    if position('when v_roll < 500 then 5 when v_roll < 2500 then 4 else 3' in v_def) = 0 then
      raise exception 'Unexpected rarity tiers in function: %', v_name;
    end if;

    execute v_def;
  end loop;
end
$migration$;
