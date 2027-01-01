-- Restore the intentionally low 40% character pool / 60% Gold consolation odds.
-- Keep the 100 / 900 Gem character-banner prices and restore the original daily Gem rewards.
do $migration$
declare
  v_def text;
  v_old_odds constant text := 'private.gacha_random_int(10000) < 4000';
  v_new_odds constant text := 'private.gacha_random_int(10000) < 6000';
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

  v_def := pg_get_functiondef('private.player_daily_quests(uuid)'::regprocedure);
  if position('''gems'',40,''gold'',10000' in v_def) > 0 then
    v_def := replace(v_def, '''gems'',40,''gold'',10000', '''gems'',25,''gold'',10000');
  elsif position('''gems'',25,''gold'',10000' in v_def) = 0 then
    raise exception 'Unexpected stage-clear daily reward';
  end if;
  if position('''gems'',20,''gold'',5000' in v_def) > 0 then
    v_def := replace(v_def, '''gems'',20,''gold'',5000', '''gems'',10,''gold'',5000');
  elsif position('''gems'',10,''gold'',5000' in v_def) = 0 then
    raise exception 'Unexpected daily quest Gem rewards';
  end if;
  execute v_def;

  v_def := pg_get_functiondef('private.player_daily_quest_claim(uuid,text)'::regprocedure);
  v_def := replace(v_def, '(''stage_clear'',3,40,10000)', '(''stage_clear'',3,25,10000)');
  v_def := replace(v_def, '(''character_summon'',1,20,5000)', '(''character_summon'',1,10,5000)');
  v_def := replace(v_def, '(''gear_summon'',1,20,5000)', '(''gear_summon'',1,10,5000)');
  v_def := replace(v_def, '(''gear_enhance'',1,20,5000)', '(''gear_enhance'',1,10,5000)');
  if position('''stage_clear'',3,25,10000' in v_def) = 0
     or position('''character_summon'',1,10,5000' in v_def) = 0
     or position('''gear_summon'',1,10,5000' in v_def) = 0
     or position('''gear_enhance'',1,10,5000' in v_def) = 0 then
    raise exception 'Could not restore original daily quest claim rewards';
  end if;
  execute v_def;
end
$migration$;
