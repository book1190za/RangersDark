-- Keep the weekly boss rotation and payout automatic even when no players open the game.
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;
select cron.schedule(
  'rangers-dark-weekly-guild-raid-rollover',
  '*/5 * * * *',
  'select private.ensure_guild_raid_cycle();'
);
