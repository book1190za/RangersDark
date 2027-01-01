-- Add the three verified 9-star Christmas 2026 featured pieces to the server-owned gear catalog.
-- Existing gear and player inventories remain untouched.
alter table public.gear_templates
  add column if not exists category text,
  add column if not exists fixed_stats jsonb not null default '[]'::jsonb;

alter table public.gear_templates
  drop constraint if exists gear_templates_element_check;
alter table public.gear_templates
  add constraint gear_templates_element_check
  check (element in ('fire','water','wood','light','dark','neutral'));

alter table public.gear_templates
  drop constraint if exists gear_templates_set_id_check;
alter table public.gear_templates
  add constraint gear_templates_set_id_check
  check (set_id in ('blaze','tide','gale','dawn','masque','christmas'));

alter table public.gear_templates
  drop constraint if exists gear_templates_category_check;
alter table public.gear_templates
  add constraint gear_templates_category_check
  check (category is null or category in ('str','agi','int'));

alter table public.gear_templates
  drop constraint if exists gear_templates_fixed_stats_check;
alter table public.gear_templates
  add constraint gear_templates_fixed_stats_check
  check (jsonb_typeof(fixed_stats) = 'array');

insert into public.gear_templates
  (template_id,slot,rarity,element,set_id,main_stat,main_value,category,fixed_stats)
values
  ('christmas_snowman_hammer','weapon','mythic','neutral','christmas','atk',74,'int',
    '[{"stat":"skillHit","value":4}]'::jsonb),
  ('christmas_tree_skate_boots','armor','mythic','neutral','christmas','skillEvade',8.4,'agi',
    '[]'::jsonb),
  ('christmas_blessing_keychain','acc','mythic','neutral','christmas','spd',7,'str',
    '[{"stat":"skillRes","value":8.4}]'::jsonb)
on conflict (template_id) do update set
  slot=excluded.slot, rarity=excluded.rarity, element=excluded.element,
  set_id=excluded.set_id, main_stat=excluded.main_stat, main_value=excluded.main_value,
  category=excluded.category, fixed_stats=excluded.fixed_stats;

-- Restrict direct access as before; all catalog access remains server mediated.
alter table public.gear_templates enable row level security;
revoke all on table public.gear_templates from public, anon, authenticated;
grant all on table public.gear_templates to service_role;
