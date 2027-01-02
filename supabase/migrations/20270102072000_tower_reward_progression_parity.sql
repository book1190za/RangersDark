create or replace function public.player_tower_finish(p_user_id uuid, p_battle_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_battle public.player_tower_battles%rowtype;
  v_profile public.player_profiles%rowtype;
  v_floor integer;
  v_gold bigint;
  v_gems bigint;
  v_exp bigint;
  v_item text;
  v_item_qty integer;
  v_level integer;
  v_tier integer;
  v_profile_exp bigint;
  v_energy integer;
  v_energy_max integer;
  v_next_exp bigint;
  v_bonus integer := 0;
  v_rewards jsonb;
  v_result jsonb;
  v_character_id text;
  v_character public.player_characters%rowtype;
  v_hero_exp bigint;
  v_hero_level integer;
  v_threshold bigint;
  v_characters jsonb;
  v_inventory jsonb;
  v_clears jsonb;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then raise exception 'server role required'; end if;
  select * into v_battle from public.player_tower_battles
  where battle_id = p_battle_id and user_id = p_user_id for update;
  if not found then raise exception 'tower challenge not found'; end if;
  if v_battle.result is not null then return v_battle.result; end if;
  if v_battle.finished_at is not null or v_battle.expires_at <= now() then
    raise exception 'tower challenge expired or already consumed';
  end if;
  if exists (select 1 from public.player_tower_clears where user_id = p_user_id and floor_no = v_battle.floor_no) then
    raise exception 'ชั้นนี้ได้รับรางวัลไปแล้ว ไม่สามารถรับซ้ำได้';
  end if;
  if v_battle.floor_no <> (select coalesce(max(floor_no), 0) + 1 from public.player_tower_clears where user_id = p_user_id) then
    raise exception 'tower progression changed; refresh tower data';
  end if;

  v_floor := v_battle.floor_no;
  v_gold := 150 + v_floor * 35;
  v_exp := 80 + v_floor * 15;
  v_gems := case when v_floor = 100 then 300
    when v_floor % 10 = 0 then 20 + (v_floor / 10) * 8
    when v_floor % 5 = 0 then 5 + (v_floor / 5) * 2 else 0 end;
  v_item := case when v_floor % 10 = 0 then 'advanced_stone'
    when v_floor % 5 = 0 then 'basic_stone' else 'exp_tome' end;
  v_item_qty := case when v_floor % 10 = 0 then 2 + (v_floor / 20)
    when v_floor % 5 = 0 then 1 + (v_floor / 25) else 1 end;

  insert into public.player_profiles(user_id) values (p_user_id) on conflict (user_id) do nothing;
  select * into strict v_profile from public.player_profiles where user_id = p_user_id for update;

  -- Award hero EXP only to the characters in the server-stored tower team, matching campaign progression.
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

  -- Keep account EXP and feather milestones identical to the live game profile: every 10 levels and each tier-up.
  v_level := v_profile.level;
  v_tier := v_profile.account_tier;
  v_profile_exp := v_profile.exp + v_exp;
  v_energy := v_profile.energy;
  while v_profile_exp >= (100 + greatest(0, v_level - 1) * 80) loop
    v_next_exp := 100 + greatest(0, v_level - 1) * 80;
    v_profile_exp := v_profile_exp - v_next_exp;
    v_level := v_level + 1;
    if v_level > 100 then
      v_tier := v_tier + 1;
      v_level := 1;
      v_bonus := v_bonus + 20;
    elsif v_level % 10 = 0 then
      v_bonus := v_bonus + 5;
    end if;
  end loop;
  v_energy_max := 64 + ((v_level + v_tier * 100) - 1) * 2;
  v_energy := least(v_energy_max, v_profile.energy + greatest(0, v_energy_max - v_profile.energy_max) + v_bonus);

  update public.player_profiles set
    level = v_level, account_tier = v_tier, exp = v_profile_exp,
    gold = gold + v_gold, gems = gems + v_gems,
    energy = v_energy, energy_max = v_energy_max, updated_at = now()
  where user_id = p_user_id
  returning * into v_profile;

  insert into public.player_inventory(user_id, item_id, quantity)
  values (p_user_id, v_item, v_item_qty)
  on conflict (user_id, item_id) do update
    set quantity = public.player_inventory.quantity + excluded.quantity, updated_at = now();

  insert into public.player_tower_clears(user_id, floor_no, battle_id)
  values (p_user_id, v_floor, v_battle.battle_id);

  select coalesce(jsonb_agg(jsonb_build_object(
    'character_id', c.character_id, 'level', c.level, 'exp', c.exp
  ) order by c.acquired_at, c.character_id), '[]'::jsonb)
  into v_characters from public.player_characters c where c.user_id = p_user_id;
  select coalesce(jsonb_agg(jsonb_build_object(
    'item_id', i.item_id, 'quantity', i.quantity
  ) order by i.item_id), '[]'::jsonb)
  into v_inventory from public.player_inventory i where i.user_id = p_user_id;
  select coalesce(jsonb_agg(jsonb_build_object(
    'floor', c.floor_no, 'cleared_at', c.cleared_at
  ) order by c.floor_no), '[]'::jsonb)
  into v_clears from public.player_tower_clears c where c.user_id = p_user_id;

  v_rewards := jsonb_build_object('gold', v_gold, 'gems', v_gems, 'account_exp', v_exp,
    'hero_exp_each', 120, 'item_id', v_item, 'item_quantity', v_item_qty, 'floor', v_floor,
    'boss_floor', v_floor % 10 = 0, 'final_floor', v_floor = 100);
  v_result := jsonb_build_object('won', true, 'first_clear', true, 'rewards', v_rewards,
    'profile', jsonb_build_object(
      'user_id', v_profile.user_id, 'display_name', v_profile.display_name,
      'level', v_profile.level, 'account_tier', v_profile.account_tier,
      'exp', v_profile.exp, 'gold', v_profile.gold, 'gems', v_profile.gems,
      'energy', v_profile.energy, 'energy_max', v_profile.energy_max,
      'energy_updated_at', v_profile.energy_updated_at
    ),
    'characters', v_characters, 'inventory', v_inventory, 'clears', v_clears,
    'highest_floor', v_floor);

  update public.player_tower_battles set finished_at = now(), result = v_result
  where battle_id = v_battle.battle_id;
  return v_result;
end;
$$;

revoke all on function public.player_tower_finish(uuid, uuid) from public, anon, authenticated;
grant execute on function public.player_tower_finish(uuid, uuid) to service_role;
