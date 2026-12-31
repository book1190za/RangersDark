-- Guild raid bosses must also use dedicated monster art, never playable Ranger assets.
update public.guild_boss_pool
set asset_variant_id = case id
  when 'ch02_boss_final' then 'u91005-nut'
  when 'ch05_boss_final' then 'u91028-paul'
  when 'ch08_boss_final' then 'u91003-bomby'
  else asset_variant_id
end;

alter table public.guild_boss_pool
  drop constraint if exists guild_boss_pool_monster_asset_only;
alter table public.guild_boss_pool
  add constraint guild_boss_pool_monster_asset_only
  check (asset_variant_id = any (array[
    'u91003-bomby',
    'u91005-nut',
    'u91011-della',
    'u91017-jane',
    'u91022-thor',
    'u91028-paul',
    'u91030-baal',
    'u1090h-boss'
  ]::text[]));
