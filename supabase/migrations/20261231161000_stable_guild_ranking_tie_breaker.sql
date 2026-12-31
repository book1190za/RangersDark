-- Keep equal-score guilds ordered by the first time they attacked.
alter table public.guild_raid_scores add column if not exists first_attack_at timestamptz not null default now();
create index if not exists guild_raid_scores_first_attack_idx on public.guild_raid_scores(cycle_id,damage desc,first_attack_at asc);
