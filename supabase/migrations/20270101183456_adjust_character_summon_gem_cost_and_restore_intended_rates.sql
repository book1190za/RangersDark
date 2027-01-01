-- Character banners only: increase the Gem entry cost while preserving the displayed 60% Gold / 40% Ranger odds.
-- Gear summons remain Gold-priced and all star-tier odds and character pools stay unchanged.
do $migration$
declare
  v_def text;
  v_old_cost constant text := 'v_gem_cost := case when p_count = 1 then 50 else 450 end;';
  v_new_cost constant text := 'v_gem_cost := case when p_count = 1 then 100 else 900 end;';
  v_old_gold constant text := 'private.gacha_random_int(10000) < 4000';
  v_new_gold constant text := 'private.gacha_random_int(10000) < 6000';
  v_name text;
begin
  foreach v_name in array array['player_summon', 'player_collab_summon'] loop
    v_def := pg_get_functiondef(('private.' || v_name || '(integer,uuid)')::regprocedure);
    if position(v_old_cost in v_def) = 0 or position(v_old_gold in v_def) = 0 then
      raise exception 'Unexpected summon function body: %', v_name;
    end if;
    v_def := replace(v_def, v_old_cost, v_new_cost);
    v_def := replace(v_def, v_old_gold, v_new_gold);
    execute v_def;
  end loop;
end
$migration$;
