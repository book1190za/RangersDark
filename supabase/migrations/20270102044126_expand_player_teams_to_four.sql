-- Expand campaign and guild raid player formations from three Rangers to four.
-- The player formation now has exactly two front and two back lanes:
-- front-0, front-1, back-0, back-1. Enemy formations retain their own layout.
do $migration$
declare
  v_signature regprocedure;
  v_definition text;
begin
  v_signature := to_regprocedure('private.player_stage_start(uuid,uuid,text,integer,integer,text,jsonb,bigint)');
  if v_signature is null then
    raise exception 'private.player_stage_start signature not found';
  end if;
  v_definition := pg_get_functiondef(v_signature);
  if position('jsonb_array_length(p_team) not between 1 and 3' in v_definition) = 0
     or position($old$or (x->>'row' = 'back' and (x->>'lane')::integer > 2)$old$ in v_definition) = 0 then
    raise exception 'unexpected campaign team validation; refusing unsafe replacement';
  end if;
  v_definition := replace(v_definition,
    'jsonb_array_length(p_team) not between 1 and 3',
    'jsonb_array_length(p_team) not between 1 and 4');
  v_definition := replace(v_definition,
    $old$or (x->>'row' = 'back' and (x->>'lane')::integer > 2)$old$,
    $new$or (x->>'row' = 'back' and (x->>'lane')::integer > 1)$new$);
  execute v_definition;

  v_signature := to_regprocedure('private.player_guild_raid_start(uuid,uuid,text,jsonb,bigint)');
  if v_signature is null then
    raise exception 'private.player_guild_raid_start signature not found';
  end if;
  v_definition := pg_get_functiondef(v_signature);
  if position('jsonb_array_length(p_team) not between 1 and 3' in v_definition) = 0
     or position($old$or (x->>'row' = 'back' and (x->>'lane')::integer > 2)$old$ in v_definition) = 0 then
    raise exception 'unexpected guild raid team validation; refusing unsafe replacement';
  end if;
  v_definition := replace(v_definition,
    'jsonb_array_length(p_team) not between 1 and 3',
    'jsonb_array_length(p_team) not between 1 and 4');
  v_definition := replace(v_definition,
    $old$or (x->>'row' = 'back' and (x->>'lane')::integer > 2)$old$,
    $new$or (x->>'row' = 'back' and (x->>'lane')::integer > 1)$new$);
  execute v_definition;
end
$migration$;
