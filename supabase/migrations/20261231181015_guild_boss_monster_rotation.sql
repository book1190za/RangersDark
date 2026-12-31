-- Rotate the full dedicated monster catalog across the ten guild boss entries.
update public.guild_boss_pool
set asset_variant_id = case id
  when 'ch01_boss_final' then 'u91011-della'
  when 'ch02_boss_final' then 'u91005-nut'
  when 'ch03_boss_final' then 'u91017-jane'
  when 'ch04_boss_final' then 'u91022-thor'
  when 'ch05_boss_final' then 'u91028-paul'
  when 'ch06_boss_final' then 'u91030-baal'
  when 'ch07_boss_final' then 'u91003-bomby'
  when 'ch08_boss_final' then 'u1090h-boss'
  when 'ch09_boss_final' then 'u91011-della'
  when 'ch10_boss_final' then 'u91005-nut'
  else asset_variant_id
end;
