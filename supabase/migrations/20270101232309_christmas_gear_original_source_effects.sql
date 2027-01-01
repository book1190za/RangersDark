-- Preserve the original LINE Rangers non-combat effect lines for the Christmas 2026 gear.
-- These are shown in the armory but deliberately are not mapped to unrelated turn-based stats.
alter table public.gear_templates
  add column if not exists source_effects jsonb not null default '[]'::jsonb;

update public.gear_templates
set source_effects = '[{"key":"rangerRegenerationTime","value":-5,"unit":"%"}]'::jsonb
where template_id = 'christmas_snowman_hammer';

update public.gear_templates
set source_effects = '[{"key":"skillAttackCancelRate","value":4,"unit":"%"},{"key":"rangerMineralCost","value":-5,"unit":"%"}]'::jsonb
where template_id = 'christmas_tree_skate_boots';

update public.gear_templates
set source_effects = '[{"key":"rangerMineralCost","value":-5,"unit":"%"}]'::jsonb
where template_id = 'christmas_blessing_keychain';

alter table public.gear_templates
  drop constraint if exists gear_templates_source_effects_check;
alter table public.gear_templates
  add constraint gear_templates_source_effects_check
  check (jsonb_typeof(source_effects) = 'array');
