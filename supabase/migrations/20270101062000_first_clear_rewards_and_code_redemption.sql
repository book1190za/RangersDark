CREATE OR REPLACE FUNCTION private.player_stage_finish(p_user_id uuid, p_battle_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_battle public.player_stage_battles%rowtype;
  v_profile public.player_profiles%rowtype;
  v_first_clear boolean;
  v_gold bigint;
  v_gems bigint;
  v_account_exp bigint;
  v_level integer;
  v_tier integer;
  v_exp bigint;
  v_energy_max integer;
  v_energy integer;
  v_bonus_feathers integer := 0;
  v_next integer;
  v_drop_pool text[];
  v_drop_id text;
  v_drop_chance numeric;
  v_stage_index integer;
  v_inventory jsonb;
  v_characters jsonb;
  v_clears jsonb;
  v_result jsonb;
  v_character_id text;
  v_character public.player_characters%rowtype;
  v_hero_exp bigint;
  v_hero_level integer;
  v_threshold bigint;
  v_amount integer;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'server role required';
  end if;
  if p_user_id is null or p_battle_id is null then
    raise exception 'invalid stage completion';
  end if;

  select * into v_battle
  from public.player_stage_battles
  where battle_id = p_battle_id and user_id = p_user_id
  for update;
  if not found then raise exception 'stage challenge not found'; end if;
  if v_battle.result is not null then return v_battle.result; end if;
  if v_battle.finished_at is not null then raise exception 'stage challenge already consumed'; end if;
  if v_battle.expires_at <= now() then raise exception 'stage challenge expired'; end if;

  insert into public.player_profiles(user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;
  select * into strict v_profile
  from public.player_profiles
  where user_id = p_user_id
  for update;

  v_first_clear := not exists (
    select 1 from public.player_stage_clears
    where user_id = p_user_id and stage_id = v_battle.stage_id
  );
  v_gold := 400 + v_battle.chapter * 100 + v_battle.stage_order * 50;
  v_gems := case when v_first_clear then 5 + v_battle.chapter + case when v_battle.stage_order % 5 = 0 then 5 else 0 end else 0 end;
  v_account_exp := 80 + v_battle.chapter * 20 + v_battle.stage_order * 5;

  if (v_battle.chapter - 1) % 2 = 0 then
    v_drop_pool := array['exp_tome', 'basic_stone'];
  else
    v_drop_pool := array['basic_stone', 'exp_tome'];
  end if;
  if v_battle.stage_order % 5 = 0 then
    v_drop_pool := array_append(v_drop_pool, 'advanced_stone');
  end if;
  v_stage_index := (v_battle.chapter - 1) * 10 + (v_battle.stage_order - 1);
  v_drop_chance := least(0.58, round((0.06 + v_stage_index * 0.005)::numeric, 3));
  if v_first_clear or random() < v_drop_chance then
    v_drop_id := v_drop_pool[1 + floor(random() * array_length(v_drop_pool, 1))::integer];
  end if;

  -- Guaranteed consumables are credited only on the first successful clear of this stage.
  if v_first_clear then
    insert into public.player_inventory(user_id, item_id, quantity)
    values (p_user_id, 'exp_tome', 1), (p_user_id, 'basic_stone', 1)
    on conflict (user_id, item_id) do update
    set quantity = public.player_inventory.quantity + excluded.quantity, updated_at = now();
    if v_battle.stage_order % 5 = 0 then
      insert into public.player_inventory(user_id, item_id, quantity)
      values (p_user_id, 'advanced_stone', 1)
      on conflict (user_id, item_id) do update
      set quantity = public.player_inventory.quantity + excluded.quantity, updated_at = now();
    end if;
  end if;
  if v_drop_id is not null then
    v_amount := case v_drop_id when 'basic_stone' then 2 else 1 end;
    insert into public.player_inventory(user_id, item_id, quantity)
    values (p_user_id, v_drop_id, v_amount)
    on conflict (user_id, item_id) do update
    set quantity = public.player_inventory.quantity + excluded.quantity, updated_at = now();
  end if;

  -- Award hero EXP only to the characters included in the server-stored challenge team.
  for v_character_id in
    select distinct x->>'character_id' from jsonb_array_elements(v_battle.team) x
  loop
    select * into v_character from public.player_characters
    where user_id = p_user_id and character_id = v_character_id
    for update;
    if found then
      v_hero_level := v_character.level;
      v_hero_exp := v_character.exp + 120;
      while v_hero_level < 60 loop
        v_threshold := 100 + v_hero_level * 50;
        exit when v_hero_exp < v_threshold;
        v_hero_exp := v_hero_exp - v_threshold;
        v_hero_level := v_hero_level + 1;
      end loop;
      if v_hero_level >= 60 then v_hero_exp := 0; end if;
      update public.player_characters
      set level = v_hero_level, exp = v_hero_exp
      where user_id = p_user_id and character_id = v_character_id;
    end if;
  end loop;

  -- Match the account EXP / feather milestone progression used by the game profile.
  v_level := v_profile.level;
  v_tier := v_profile.account_tier;
  v_exp := v_profile.exp + v_account_exp;
  while v_exp >= 100 + greatest(0, v_level - 1) * 80 loop
    v_exp := v_exp - (100 + greatest(0, v_level - 1) * 80);
    v_level := v_level + 1;
    if v_level > 100 then
      v_tier := v_tier + 1;
      v_level := 1;
      v_bonus_feathers := v_bonus_feathers + 20;
    elsif v_level % 10 = 0 then
      v_bonus_feathers := v_bonus_feathers + 5;
    end if;
  end loop;
  v_energy_max := 64 + ((v_level + v_tier * 100) - 1) * 2;
  v_energy := least(v_energy_max, v_profile.energy + greatest(0, v_energy_max - v_profile.energy_max) + v_bonus_feathers);

  update public.player_profiles
  set gold = gold + v_gold,
      gems = gems + v_gems,
      exp = v_exp,
      level = v_level,
      account_tier = v_tier,
      energy = v_energy,
      energy_max = v_energy_max,
      updated_at = now()
  where user_id = p_user_id
  returning * into v_profile;

  insert into public.player_stage_clears(user_id, stage_id, chapter, stage_order)
  values (p_user_id, v_battle.stage_id, v_battle.chapter, v_battle.stage_order)
  on conflict (user_id, stage_id) do nothing;

  select coalesce(jsonb_agg(jsonb_build_object(
    'character_id', c.character_id, 'level', c.level, 'exp', c.exp,
    'acquired_at', c.acquired_at, 'acquisition_source', c.acquisition_source
  ) order by c.acquired_at, c.character_id), '[]'::jsonb)
  into v_characters
  from public.player_characters c where c.user_id = p_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'item_id', i.item_id, 'quantity', i.quantity
  ) order by i.item_id), '[]'::jsonb)
  into v_inventory
  from public.player_inventory i where i.user_id = p_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'stage_id', c.stage_id, 'chapter', c.chapter, 'stage_order', c.stage_order, 'cleared_at', c.cleared_at
  ) order by c.chapter, c.stage_order), '[]'::jsonb)
  into v_clears
  from public.player_stage_clears c where c.user_id = p_user_id;

  v_result := jsonb_build_object(
    'battle_id', v_battle.battle_id,
    'stage_id', v_battle.stage_id,
    'first_clear', v_first_clear,
    'rewards', jsonb_build_object(
      'gold', v_gold, 'gems', v_gems, 'account_exp', v_account_exp,
      'hero_exp_each', 120, 'drop_id', v_drop_id,
      'drop_amount', case when v_drop_id is null then 0 else v_amount end
    ),
    'profile', jsonb_build_object(
      'user_id', v_profile.user_id, 'display_name', v_profile.display_name,
      'level', v_profile.level, 'account_tier', v_profile.account_tier,
      'exp', v_profile.exp, 'gold', v_profile.gold, 'gems', v_profile.gems,
      'energy', v_profile.energy, 'energy_max', v_profile.energy_max,
      'energy_updated_at', v_profile.energy_updated_at
    ),
    'characters', v_characters,
    'inventory', v_inventory,
    'stage_clears', v_clears
  );

  update public.player_stage_battles
  set finished_at = now(), result = v_result
  where battle_id = p_battle_id and user_id = p_user_id;
  return v_result;
end;
$function$;



create table if not exists private.redemption_codes (
  code text primary key check (code = upper(btrim(code))),
  gems bigint not null default 0 check (gems >= 0),
  gold bigint not null default 0 check (gold >= 0),
  max_redemptions integer check (max_redemptions is null or max_redemptions > 0),
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (gems > 0 or gold > 0)
);
create table if not exists private.player_code_redemptions (
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null references private.redemption_codes(code) on delete restrict,
  redeemed_at timestamptz not null default now(),
  primary key (user_id, code)
);
alter table private.redemption_codes enable row level security;
alter table private.player_code_redemptions enable row level security;
revoke all on table private.redemption_codes, private.player_code_redemptions from public, anon, authenticated;
grant usage on schema private to service_role;
grant all on table private.redemption_codes, private.player_code_redemptions to service_role;

insert into private.redemption_codes(code, gems, gold, max_redemptions, active)
values ('DARK2027', 300, 30000, null, true)
on conflict (code) do nothing;

create or replace function private.player_redeem_code(p_user_id uuid, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code private.redemption_codes%rowtype;
  v_profile public.player_profiles%rowtype;
  v_code_text text := upper(btrim(coalesce(p_code, '')));
  v_used integer;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'server role required';
  end if;
  if p_user_id is null or v_code_text !~ '^[A-Z0-9-]{4,32}$' then
    raise exception 'รูปแบบโค้ดไม่ถูกต้อง';
  end if;

  select * into v_code
  from private.redemption_codes
  where code = v_code_text and active
  for update;
  if not found then raise exception 'ไม่พบโค้ดนี้หรือโค้ดหมดอายุแล้ว'; end if;
  if v_code.starts_at > now() or (v_code.expires_at is not null and v_code.expires_at <= now()) then
    raise exception 'โค้ดนี้ยังไม่เปิดใช้งานหรือหมดอายุแล้ว';
  end if;
  if exists (
    select 1 from private.player_code_redemptions
    where user_id = p_user_id and code = v_code_text
  ) then
    raise exception 'บัญชีนี้ใช้โค้ดนี้ไปแล้ว';
  end if;
  if v_code.max_redemptions is not null then
    select count(*) into v_used from private.player_code_redemptions where code = v_code_text;
    if v_used >= v_code.max_redemptions then raise exception 'โค้ดนี้ถูกใช้ครบจำนวนแล้ว'; end if;
  end if;

  insert into public.player_profiles(user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;
  select * into strict v_profile from public.player_profiles where user_id = p_user_id for update;

  insert into private.player_code_redemptions(user_id, code)
  values (p_user_id, v_code_text);

  update public.player_profiles
  set gold = gold + v_code.gold,
      gems = gems + v_code.gems,
      updated_at = now()
  where user_id = p_user_id
  returning * into v_profile;

  return jsonb_build_object(
    'success', true,
    'code', v_code.code,
    'rewards', jsonb_build_object('gold', v_code.gold, 'gems', v_code.gems),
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
    )
  );
end;
$$;

revoke all on function private.player_redeem_code(uuid, text) from public, anon, authenticated;
grant execute on function private.player_redeem_code(uuid, text) to service_role;
