-- Performance fix: evaluate auth.uid() once per statement, not once per row.
drop policy if exists guild_members_same_guild_read on public.guild_members;
create policy guild_members_same_guild_read on public.guild_members for select to authenticated
using (user_id=(select auth.uid()) or private.is_guild_member(guild_id));
drop policy if exists guild_raid_contributions_read on public.guild_raid_contributions;
create policy guild_raid_contributions_read on public.guild_raid_contributions for select to authenticated
using (user_id=(select auth.uid()) or private.is_guild_member(guild_id));
drop policy if exists guild_raid_rewards_read_own on public.guild_raid_rewards;
create policy guild_raid_rewards_read_own on public.guild_raid_rewards for select to authenticated
using (user_id=(select auth.uid()));
