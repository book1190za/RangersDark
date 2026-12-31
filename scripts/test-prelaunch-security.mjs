import assert from 'node:assert/strict'
import fs from 'node:fs/promises'

const migration = await fs.readFile(new URL('../supabase/migrations/20261231180433_prelaunch_security_hardening.sql', import.meta.url), 'utf8')
for (const fragment of [
  'revoke all privileges on table public.player_saves from anon',
  'grant select, insert, update on table public.player_saves to authenticated',
  'revoke delete, truncate, references, trigger on table public.player_saves from authenticated',
  'revoke all privileges on table',
  'public.guild_raid_attack(bigint) from public, anon, authenticated',
  'private.guild_raid_attack(bigint) from public, anon, authenticated',
]) assert.ok(migration.toLowerCase().includes(fragment.toLowerCase()), 'missing security migration rule: ' + fragment)

const guildReadOnlyMigration = await fs.readFile(new URL('../supabase/migrations/20261231183506_guild_tables_read_only.sql', import.meta.url), 'utf8')
assert.ok(guildReadOnlyMigration.includes('from anon, authenticated'), 'guild tables must revoke all direct browser grants')
assert.ok(guildReadOnlyMigration.includes('to authenticated'), 'authenticated users should retain read-only guild access')

const saveMigration = await fs.readFile(new URL('../supabase/migrations/20261231182513_player_save_payload_limits.sql', import.meta.url), 'utf8')
for (const fragment of [
  "check (jsonb_typeof(save_data) = 'object')",
  'octet_length(save_data::text) <= 1048576',
  'new.updated_at := pg_catalog.now()',
  'before insert or update on public.player_saves',
]) assert.ok(saveMigration.toLowerCase().includes(fragment.toLowerCase()), 'missing cloud-save hardening rule: ' + fragment)

const indexMigration = await fs.readFile(new URL('../supabase/migrations/20261231180555_index_guild_foreign_keys.sql', import.meta.url), 'utf8')
for (const indexName of [
  'guild_raid_contributions_guild_id_fk_idx',
  'guild_raid_contributions_user_id_fk_idx',
  'guild_raid_cycles_boss_id_fk_idx',
  'guild_raid_rewards_guild_id_fk_idx',
  'guild_raid_scores_guild_id_fk_idx',
  'guilds_leader_id_fk_idx',
]) assert.ok(indexMigration.includes(indexName), 'missing foreign-key index: ' + indexName)

const bossAssets = await fs.readFile(new URL('../supabase/migrations/20261231181015_guild_boss_monster_rotation.sql', import.meta.url), 'utf8')
for (const monsterId of [
  'u91003-bomby', 'u91005-nut', 'u91011-della', 'u91017-jane',
  'u91022-thor', 'u91028-paul', 'u91030-baal', 'u1090h-boss',
]) assert.ok(bossAssets.includes(monsterId), 'guild boss rotation must use dedicated monster ' + monsterId)
for (const playerAssetId of ['u1136h-moon', 'u1137h-cony', 'u1138h-james']) {
  assert.ok(!bossAssets.includes(playerAssetId), 'guild bosses must never use playable Ranger ' + playerAssetId)
}

const dedicatedBossAssets = [
  'u91003-bomby', 'u91005-nut', 'u91011-della', 'u91017-jane',
  'u91022-thor', 'u91028-paul', 'u91030-baal', 'u1090h-boss',
]
for (const assetId of dedicatedBossAssets) {
  const cfg = JSON.parse(await fs.readFile(new URL('../public/rangers/' + assetId + '/ranger.json', import.meta.url), 'utf8'))
  assert.equal(cfg.enemyOnly, true, assetId + ' must be marked enemy-only')
  assert.equal(cfg.approved, false, assetId + ' must never be approved as a playable Ranger')
}

const guildApi = await fs.readFile(new URL('../src/play/guildApi.ts', import.meta.url), 'utf8')
assert.ok(guildApi.includes('SERVER_AUTHORITATIVE_RAID_DISABLED'), 'client must not submit browser-calculated raid damage')
assert.ok(!guildApi.includes("rpc('guild_raid_attack'"), 'client must not call the old client-damage RPC')

const guildPage = await fs.readFile(new URL('../src/play/GuildPage.tsx', import.meta.url), 'utf8')
assert.ok(guildPage.includes('กำลังปรับระบบต่อสู้ฝั่งเซิร์ฟเวอร์'), 'Guild UI must explain why raid combat is temporarily unavailable')
console.log('Pre-launch security guard tests passed')
