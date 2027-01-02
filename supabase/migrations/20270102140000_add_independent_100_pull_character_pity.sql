-- Independent server-owned 100-pull character guarantee for Normal and Collaboration banners.
-- Gold pulls advance pity; any character (new or duplicate) resets that banner's counter.
create table if not exists private.player_gacha_pity (
  user_id uuid not null references auth.users(id) on delete cascade,
  banner text not null check (banner in ('normal','collab')),
  pulls_since_character integer not null default 0 check (pulls_since_character between 0 and 99),
  updated_at timestamptz not null default now(),
  primary key (user_id, banner)
);
revoke all on table private.player_gacha_pity from public, anon, authenticated;

-- Patch the existing, already-reviewed server summon implementations while preserving
-- their live banner pools, gem prices, cryptographic RNG, star rates and idempotency.
do $pity_patch$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  v_def := pg_catalog.pg_get_functiondef('private.player_summon(integer,uuid)'::regprocedure);
  v_old := '  v_result jsonb;';
  v_new := '  v_result jsonb;' || E'\n  v_pity integer := 0;';
  if position(v_old in v_def) = 0 then raise exception 'normal summon declaration anchor missing'; end if;
  v_def := replace(v_def, v_old, v_new);
  v_old := '  for v_i in 1..p_count loop';
  v_new := '  insert into private.player_gacha_pity(user_id,banner) values(v_uid,''normal'') on conflict(user_id,banner) do nothing;' || E'\n  select pulls_since_character into v_pity from private.player_gacha_pity where user_id=v_uid and banner=''normal'' for update;' || E'\n\n' || v_old;
  if position(v_old in v_def) = 0 then raise exception 'normal summon loop anchor missing'; end if;
  v_def := replace(v_def, v_old, v_new);
  v_old := '    if random() < 0.70 then';
  v_new := '    if v_pity < 99 and random() < 0.70 then';
  if position(v_old in v_def) = 0 then raise exception 'normal gold odds anchor missing'; end if;
  v_def := replace(v_def, v_old, v_new);
  v_old := '      v_draws := v_draws || jsonb_build_array(jsonb_build_object(''kind'',''gold'',''amount'',v_amount,''rarity'',1));';
  v_new := v_old || E'\n      v_pity := v_pity + 1;';
  if position(v_old in v_def) = 0 then raise exception 'normal gold result anchor missing'; end if;
  v_def := replace(v_def, v_old, v_new);
  v_old := '      v_is_new := found;';
  v_new := v_old || E'\n      v_pity := 0;';
  if position(v_old in v_def) = 0 then raise exception 'normal character result anchor missing'; end if;
  v_def := replace(v_def, v_old, v_new);
  v_old := E'  end loop;\n\n  update public.player_profiles set gold = gold + v_gold_delta';
  v_new := E'  end loop;\n\n  update private.player_gacha_pity set pulls_since_character=v_pity,updated_at=now() where user_id=v_uid and banner=''normal'';\n\n  update public.player_profiles set gold = gold + v_gold_delta';
  if position(v_old in v_def) = 0 then raise exception 'normal pity persist anchor missing'; end if;
  v_def := replace(v_def, v_old, v_new);
  v_old := '''request_id'',p_request_id,''results'',v_draws,';
  v_new := '''request_id'',p_request_id,''results'',v_draws,''pity'',jsonb_build_object(''banner'',''normal'',''current'',v_pity,''remaining'',100-v_pity),';
  if position(v_old in v_def) = 0 then raise exception 'normal pity response anchor missing'; end if;
  v_def := replace(v_def, v_old, v_new);
  execute v_def;

  v_def := pg_catalog.pg_get_functiondef('private.player_collab_summon(integer,uuid)'::regprocedure);
  v_old := '  v_result jsonb;';
  v_new := '  v_result jsonb;' || E'\n  v_pity integer := 0;';
  if position(v_old in v_def) = 0 then raise exception 'collab summon declaration anchor missing'; end if;
  v_def := replace(v_def, v_old, v_new);
  v_old := '  for v_i in 1..p_count loop';
  v_new := '  insert into private.player_gacha_pity(user_id,banner) values(v_uid,''collab'') on conflict(user_id,banner) do nothing;' || E'\n  select pulls_since_character into v_pity from private.player_gacha_pity where user_id=v_uid and banner=''collab'' for update;' || E'\n\n' || v_old;
  if position(v_old in v_def) = 0 then raise exception 'collab summon loop anchor missing'; end if;
  v_def := replace(v_def, v_old, v_new);
  v_old := '    if private.gacha_random_int(10000) < 7000 then';
  v_new := '    if v_pity < 99 and private.gacha_random_int(10000) < 7000 then';
  if position(v_old in v_def) = 0 then raise exception 'collab gold odds anchor missing'; end if;
  v_def := replace(v_def, v_old, v_new);
  v_old := '      v_draws := v_draws || jsonb_build_array(jsonb_build_object(''kind'',''gold'',''amount'',v_amount,''rarity'',1));';
  v_new := v_old || E'\n      v_pity := v_pity + 1;';
  if position(v_old in v_def) = 0 then raise exception 'collab gold result anchor missing'; end if;
  v_def := replace(v_def, v_old, v_new);
  v_old := '      v_is_new := found;';
  v_new := v_old || E'\n      v_pity := 0;';
  if position(v_old in v_def) = 0 then raise exception 'collab character result anchor missing'; end if;
  v_def := replace(v_def, v_old, v_new);
  v_old := E'  end loop;\n\n  update public.player_profiles set gold = gold + v_gold_delta';
  v_new := E'  end loop;\n\n  update private.player_gacha_pity set pulls_since_character=v_pity,updated_at=now() where user_id=v_uid and banner=''collab'';\n\n  update public.player_profiles set gold = gold + v_gold_delta';
  if position(v_old in v_def) = 0 then raise exception 'collab pity persist anchor missing'; end if;
  v_def := replace(v_def, v_old, v_new);
  v_old := '''request_id'',p_request_id,''results'',v_draws,';
  v_new := '''request_id'',p_request_id,''results'',v_draws,''pity'',jsonb_build_object(''banner'',''collab'',''current'',v_pity,''remaining'',100-v_pity),';
  if position(v_old in v_def) = 0 then raise exception 'collab pity response anchor missing'; end if;
  v_def := replace(v_def, v_old, v_new);
  execute v_def;
end;
$pity_patch$;

create or replace function private.player_gacha_pity_status()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_normal integer; v_collab integer;
begin
  if v_uid is null then raise exception 'กรุณาเข้าสู่ระบบก่อนตรวจสอบการันตี'; end if;
  select pulls_since_character into v_normal from private.player_gacha_pity where user_id=v_uid and banner='normal';
  select pulls_since_character into v_collab from private.player_gacha_pity where user_id=v_uid and banner='collab';
  return jsonb_build_object('normal',coalesce(v_normal,0),'collab',coalesce(v_collab,0));
end; $$;
revoke all on function private.player_gacha_pity_status() from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.player_gacha_pity_status() to authenticated;

create or replace function public.player_gacha_pity_status()
returns jsonb language sql security invoker set search_path = '' as $$
  select private.player_gacha_pity_status();
$$;
revoke all on function public.player_gacha_pity_status() from public, anon;
grant execute on function public.player_gacha_pity_status() to authenticated;
