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
const battleUi = await fs.readFile(new URL('../src/play/PlayMode.tsx', import.meta.url), 'utf8')
assert.ok(battleUi.includes("raidError ? 'GUILD RAID NOT SUBMITTED' : 'GUILD RAID CLEAR'"), 'failed raid submission must never display a success heading')
assert.ok(battleUi.includes("ผลการต่อสู้ยังไม่ถูกบันทึกเข้าคะแนนกิล"), 'failed raid submission must explain that no score was recorded')

const guildPage = await fs.readFile(new URL('../src/play/GuildPage.tsx', import.meta.url), 'utf8')
assert.ok(guildPage.includes('กำลังปรับระบบต่อสู้ฝั่งเซิร์ฟเวอร์'), 'Guild UI must explain why raid combat is temporarily unavailable')
console.log('Pre-launch security guard tests passed')

const cloudSaveLockdown = await fs.readFile(new URL('../supabase/migrations/20270101000019_disable_client_authored_cloud_save.sql', import.meta.url), 'utf8')
assert.ok(cloudSaveLockdown.includes('revoke insert, update, delete, truncate, references, trigger'), 'legacy cloud-save writes must be revoked')
assert.ok(cloudSaveLockdown.includes('grant select on table public.player_saves to authenticated'), 'authenticated owners must retain read access to legacy saves')

const accountClient = await fs.readFile(new URL('../src/play/account.ts', import.meta.url), 'utf8')
assert.ok(accountClient.includes("Promise<'local-only'>"), 'cloud progression sync must remain local-only until server actions exist')
assert.ok(!accountClient.includes('/rest/v1/player_saves'), 'browser must not write or restore the legacy cloud save')
assert.ok(!accountClient.includes('restoreLocalSave'), 'legacy remote payload must not overwrite local player progression')

const accountUi = await fs.readFile(new URL('../src/play/AccountPanel.tsx', import.meta.url), 'utf8')
assert.ok(accountUi.includes('ความคืบหน้าเกมเดิมยังอยู่ในอุปกรณ์นี้'), 'account UI must not claim cloud progression sync is active')
assert.ok(!accountUi.includes('syncTimer'), 'client must not run a background cloud-save write loop')

const profile = await fs.readFile(new URL('../src/play/profile.ts', import.meta.url), 'utf8')
const guildRewards = guildApi.slice(guildApi.indexOf('export async function reconcileGuildRewards'), guildApi.indexOf('export async function transferGuildLeadership'))
assert.ok(guildRewards.includes('loadProfile()') && guildRewards.includes('saveProfile('), 'paid guild rewards must credit the active local profile')
assert.ok(!guildRewards.includes('player_saves'), 'guild reward credit must not depend on the retired cloud-save table')
assert.ok(!guildRewards.includes('syncPlayerSave'), 'guild reward credit must not attempt disabled cloud sync')
assert.ok(guildRewards.includes('processedGuildRewardIds'), 'guild rewards must use profile-persisted duplicate guards')
assert.ok(guildRewards.includes('if (!saveProfile(nextProfile))'), 'guild reward claim must report local storage failures instead of silently losing rewards')
assert.ok(profile.includes('processedGuildRewardIds'), 'profile schema must persist claimed guild reward IDs')
assert.ok(profile.includes('export function saveProfile(profile: Profile): boolean'), 'profile save must report whether the local write succeeded')

const serverProgress = await fs.readFile(new URL('../supabase/migrations/20261231235932_server_owned_player_profiles.sql', import.meta.url), 'utf8')
for (const fragment of [
  'create table if not exists public.player_profiles',
  'create table if not exists public.player_characters',
  'alter table public.player_profiles enable row level security',
  'alter table public.player_characters enable row level security',
  'revoke all on table public.player_profiles from public, anon, authenticated',
  'revoke all on table public.player_characters from public, anon, authenticated',
  'create or replace function private.player_progress_sync()',
  'create or replace function public.player_progress_sync()',
  'grant execute on function public.player_progress_sync() to authenticated',
  "values\n    (v_uid, 'brown', 'starter'),\n    (v_uid, 'cony', 'starter'),\n    (v_uid, 'james', 'starter')",
]) assert.ok(serverProgress.toLowerCase().includes(fragment.toLowerCase()), 'missing server-owned progression rule: ' + fragment)
assert.ok(!serverProgress.toLowerCase().includes('insert into public.player_profiles select'), 'legacy browser-authored saves must never be bulk-imported')

const progressRpcSecurity = await fs.readFile(new URL('../supabase/migrations/20270101000253_secure_player_progress_rpc_invoker.sql', import.meta.url), 'utf8')
assert.ok(progressRpcSecurity.includes('security invoker'), 'exposed profile RPC must not be SECURITY DEFINER')
assert.ok(progressRpcSecurity.includes('grant execute on function private.player_progress_sync() to authenticated'), 'only signed-in users may invoke the private profile routine')
assert.ok(progressRpcSecurity.includes('revoke all on function public.player_progress_sync() from public, anon'), 'profile RPC must not be callable by public or anonymous users')

assert.ok(accountClient.includes('export async function initializeServerProgress()'), 'account client must initialize the server-owned player profile')
assert.ok(accountClient.includes('/rest/v1/rpc/player_progress_sync'), 'account client must call the server-owned progress RPC')
assert.ok(accountClient.includes("result.profile.user_id !== session.user.id"), 'server profile must be bound to the authenticated account')
assert.ok(accountClient.includes("['brown', 'cony', 'james']"), 'server profile must verify the three original starter Rangers')
const accountPanel = await fs.readFile(new URL('../src/play/AccountPanel.tsx', import.meta.url), 'utf8')
assert.ok(accountPanel.includes('await initializeServerProgress()'), 'restored sessions and login must initialize server profile')
assert.ok(accountPanel.includes('ความคืบหน้าเกมเดิมยังอยู่ในอุปกรณ์นี้'), 'account UI must clearly state local progression is not migrated yet')
