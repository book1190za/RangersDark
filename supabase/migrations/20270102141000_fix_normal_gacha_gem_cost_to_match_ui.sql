-- Fix the live normal character banner cost to match the in-game 100 / 900 Gem label.
-- Preserve the currently deployed RNG, pity, character pool, duplicate rewards and locking.
do $$
declare
  v_definition text;
  v_old text := 'v_gem_cost := case when p_count = 1 then 50 else 450 end;';
  v_new text := 'v_gem_cost := case when p_count = 1 then 100 else 900 end;';
begin
  select pg_get_functiondef('private.player_summon(integer, uuid)'::regprocedure)
    into strict v_definition;

  if position(v_old in v_definition) = 0 then
    raise exception 'Expected live normal summon cost 50 / 450 was not found; refusing to overwrite an unexpected function definition';
  end if;

  execute replace(v_definition, v_old, v_new);
end;
$$;
