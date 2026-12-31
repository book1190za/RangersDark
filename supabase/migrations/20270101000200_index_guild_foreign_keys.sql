-- Cover foreign-key lookups identified by Supabase database advisors.
create index if not exists guild_raid_contributions_guild_id_fk_idx on public.guild_raid_contributions(guild_id);
create index if not exists guild_raid_contributions_user_id_fk_idx on public.guild_raid_contributions(user_id);
create index if not exists guild_raid_cycles_boss_id_fk_idx on public.guild_raid_cycles(boss_id);
create index if not exists guild_raid_rewards_guild_id_fk_idx on public.guild_raid_rewards(guild_id);
create index if not exists guild_raid_scores_guild_id_fk_idx on public.guild_raid_scores(guild_id);
create index if not exists guilds_leader_id_fk_idx on public.guilds(leader_id);
