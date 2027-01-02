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
assert.ok(!guildApi.includes('attackGuildBoss(') && !guildApi.includes('guild_raid_attack'), 'legacy client-damage raid API must be absent')
const raidClient = await fs.readFile(new URL('../src/play/stageBattleApi.ts', import.meta.url), 'utf8')
assert.ok(raidClient.includes("action: 'raid_start'") && raidClient.includes("action: 'raid_finish'"), 'guild raid must use authenticated server battle challenges and replay submission')
const raidEdge = await fs.readFile(new URL('../supabase/functions/player-stage-battle/index.ts', import.meta.url), 'utf8')
assert.ok(raidEdge.includes('async function startGuildRaidBattle') && raidEdge.includes('async function finishGuildRaidBattle'), 'Edge Function must verify guild raid battles')
assert.ok(raidEdge.includes('player_guild_raid_start') && raidEdge.includes('player_guild_raid_finish'), 'guild raid score must be written through service-only RPCs after replay')
const battleUi = await fs.readFile(new URL('../src/play/PlayMode.tsx', import.meta.url), 'utf8')
assert.ok(battleUi.includes('startPlayerGuildRaidBattle(bossId, team, requestId)'), 'guild raid must start through the server challenge')
assert.ok(battleUi.includes('finishPlayerGuildRaidBattle(battleId, actionLogs, timedOut)'), 'guild raid results must be replayed and saved by the server')
assert.ok(battleUi.includes("raidError ? 'GUILD RAID NOT SUBMITTED' : raidFailed ? 'GUILD RAID ENDED' : 'GUILD RAID CLEAR'"), 'a defeated raid must be distinguished from a successful clear')
assert.ok(battleUi.includes("ผลการต่อสู้ยังไม่ถูกบันทึกเข้าคะแนนกิล"), 'failed raid submission must explain that no score was recorded')
assert.ok(battleUi.includes('ดาเมจที่ทำได้จริงในรอบนี้'), 'raid result must show partial damage saved after defeat')
assert.ok(battleUi.includes('กำลังตรวจสอบผลการโจมตี'), 'raid must show a submission state instead of appearing frozen')
assert.ok(raidEdge.includes('p_battle_won: replay.winner === 0'), 'raid RPC must persist the actual battle outcome separately from recorded contribution')

const guildPage = await fs.readFile(new URL('../src/play/GuildPage.tsx', import.meta.url), 'utf8')
assert.ok(guildPage.includes('const RAID_COMBAT_READY = true'), 'guild raid entry must be enabled only with the server replay path')
console.log('Pre-launch security guard tests passed')

const cloudSaveLockdown = await fs.readFile(new URL('../supabase/migrations/20270101000019_disable_client_authored_cloud_save.sql', import.meta.url), 'utf8')
assert.ok(cloudSaveLockdown.includes('revoke insert, update, delete, truncate, references, trigger'), 'legacy cloud-save writes must be revoked')
assert.ok(cloudSaveLockdown.includes('grant select on table public.player_saves to authenticated'), 'authenticated owners must retain read access to legacy saves')

const accountClient = await fs.readFile(new URL('../src/play/account.ts', import.meta.url), 'utf8')
assert.ok(accountClient.includes("Promise<'server-authoritative'>"), 'account sync must confirm the server-owned progression snapshot')
assert.ok(accountClient.includes('await initializeServerProgress()'), 'account sync must load the authenticated server profile')
assert.ok(!accountClient.includes('/rest/v1/player_saves'), 'browser must not write or restore the legacy cloud save')
assert.ok(!accountClient.includes('restoreLocalSave'), 'legacy remote payload must not overwrite local player progression')

const accountUi = await fs.readFile(new URL('../src/play/AccountPanel.tsx', import.meta.url), 'utf8')
assert.ok(accountUi.includes('ความคืบหน้าหลังจากนี้บันทึกผ่านระบบเกมบนเซิร์ฟเวอร์'), 'account UI must explain server-owned progression')
assert.ok(accountUi.includes('เซฟเก่าในเครื่องไม่ถูกนำเข้าอัตโนมัติ'), 'account UI must disclose that legacy local saves are not imported')
assert.ok(!accountUi.includes('ความคืบหน้าเกมเดิมยังอยู่ในอุปกรณ์นี้'), 'account UI must not imply active progression remains device-only')
assert.ok(!accountUi.includes('syncTimer'), 'client must not run a background cloud-save write loop')

const profile = await fs.readFile(new URL('../src/play/profile.ts', import.meta.url), 'utf8')
const guildRewards = guildApi.slice(guildApi.indexOf('export async function reconcileGuildRewards'), guildApi.indexOf('export async function transferGuildLeadership'))
const guildRewardMigration = await fs.readFile(new URL('../supabase/migrations/20270101025118_server_authoritative_guild_reward_claims.sql', import.meta.url), 'utf8')
for (const fragment of [
  'add column if not exists claimed_at timestamptz',
  'create or replace function private.guild_claim_raid_rewards()',
  'update public.guild_raid_rewards',
  'and claimed_at is null',
  'set claimed_at = now()',
  'create or replace function public.guild_claim_raid_rewards()',
  'security invoker',
  'grant execute on function public.guild_claim_raid_rewards() to authenticated',
]) assert.ok(guildRewardMigration.toLowerCase().includes(fragment.toLowerCase()), 'missing server-owned guild reward rule: ' + fragment)
assert.ok(guildRewards.includes("rpc<{"), 'guild reward reconciliation must call a typed server RPC')
assert.ok(guildRewards.includes("'guild_claim_raid_rewards'"), 'guild reward reconciliation must use the atomic claim RPC')
assert.ok(guildRewards.includes('applyServerProfile(result.profile)'), 'claimed Gems must update the canonical server profile')
assert.ok(!guildRewards.includes('loadProfile()') && !guildRewards.includes('saveProfile('), 'guild reward currency must never be minted only in localStorage')
assert.ok(!guildRewards.includes('player_saves'), 'guild reward credit must not depend on the retired cloud-save table')
assert.ok(!guildRewards.includes('syncPlayerSave'), 'guild reward credit must not attempt disabled cloud sync')
assert.ok(profile.includes('export function saveProfile(profile: Profile): boolean'), 'local profile save must report whether the local write succeeded')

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
assert.ok(accountPanel.includes('ความคืบหน้าหลังจากนี้บันทึกผ่านระบบเกมบนเซิร์ฟเวอร์'), 'account UI must explain server-owned progression')
assert.ok(accountPanel.includes('เซฟเก่าในเครื่องไม่ถูกนำเข้าอัตโนมัติ'), 'account UI must clearly state local progression is not migrated yet')



const starterBootstrapMigration = await fs.readFile(new URL('../supabase/migrations/20270101011348_fix_starter_roster_bootstrap_order.sql', import.meta.url), 'utf8')
const starterBootstrapStart = starterBootstrapMigration.indexOf('insert into public.player_characters(user_id, character_id, acquisition_source)')
const starterOwnershipCheck = starterBootstrapMigration.indexOf('from public.player_characters c', starterBootstrapStart)
assert.ok(starterBootstrapStart >= 0 && starterOwnershipCheck > starterBootstrapStart, 'starter Rangers must be inserted before player ownership is validated')
assert.ok(starterBootstrapMigration.includes("values (p_user_id, 'brown', 'starter'), (p_user_id, 'cony', 'starter'), (p_user_id, 'james', 'starter')"), 'first-login starter roster must be Brown, Cony, and James')

const campaignMigration = await fs.readFile(new URL('../supabase/migrations/20270101005903_server_authoritative_campaign_battles.sql', import.meta.url), 'utf8')
for (const fragment of [
  'create table if not exists public.player_stage_battles',
  'create table if not exists public.player_stage_clears',
  'create table if not exists public.player_inventory',
  'alter table public.player_stage_battles enable row level security',
  'revoke all on table public.player_stage_battles from public, anon, authenticated',
  'revoke all on table public.player_stage_clears from public, anon, authenticated',
  'revoke all on table public.player_inventory from public, anon, authenticated',
  "coalesce(auth.jwt()->>'role', '') <> 'service_role'",
  'create or replace function private.player_stage_start',
  'create or replace function private.player_stage_finish',
  'create or replace function private.player_stage_fail',
  'grant execute on function public.player_stage_start',
  'grant execute on function public.player_stage_finish',
  'grant execute on function public.player_stage_fail',
  "'exp_tome', 1), (p_user_id, 'basic_stone', 1)",
]) assert.ok(campaignMigration.toLowerCase().includes(fragment.toLowerCase()), 'missing authoritative campaign rule: ' + fragment)

const campaignEdge = await fs.readFile(new URL('../supabase/functions/player-stage-battle/index.ts', import.meta.url), 'utf8')
assert.ok(campaignEdge.includes('engine.simulateStageBattle(replayInput)'), 'campaign Edge Function must replay battles on the server')
assert.ok(campaignEdge.includes('await import(moduleUrl)'), 'campaign Edge Function must load the published standalone replay bundle')
assert.ok(campaignEdge.includes('/engine/server-stage-battle.js'), 'campaign Edge Function must load the versioned public replay bundle')
assert.ok(!campaignEdge.includes("from './stageBattleSimulation.ts'"), 'Edge Function must not statically import extensionless local engine modules')
const campaignDeno = JSON.parse(await fs.readFile(new URL('../supabase/functions/player-stage-battle/deno.json', import.meta.url), 'utf8'))
assert.deepEqual(campaignDeno, {}, 'Edge Function must not require an external import map')
assert.ok(campaignEdge.includes('/auth/v1/user'), 'campaign Edge Function must verify the caller access token')
assert.ok(campaignEdge.includes('player_stage_start'), 'campaign Edge Function must issue server-owned battle challenges')
const startBlock = campaignEdge.slice(campaignEdge.indexOf('async function startBattle'), campaignEdge.indexOf('async function finishBattle'))
assert.ok(startBlock.indexOf('rpc<any>(\"player_stage_start\"') < startBlock.indexOf('ownedCharacters(userId, serviceKey)'), 'starter roster bootstrap must happen before ownership snapshot validation')
assert.ok(campaignEdge.includes('player_stage_finish'), 'campaign Edge Function must award server-owned stage rewards')
assert.ok(campaignEdge.includes('player_stage_fail'), 'failed battles must consume the one-use challenge')
assert.ok(!campaignEdge.includes('body.damage'), 'campaign Edge Function must not accept client-submitted damage')

const guildRaidMigration = await fs.readFile(new URL('../supabase/migrations/20270101013053_server_authoritative_guild_raid_battles.sql', import.meta.url), 'utf8')
for (const fragment of [
  'create table if not exists public.player_guild_raid_battles',
  'alter table public.player_guild_raid_battles enable row level security',
  'create index if not exists player_guild_raid_battles_expiry_idx',
  'revoke all on table public.player_guild_raid_battles from public, anon, authenticated',
  'create or replace function private.player_guild_raid_start',
  'create or replace function private.player_guild_raid_finish',
  'create or replace function private.player_guild_raid_fail',
  'grant execute on function private.ensure_guild_raid_cycle() to service_role',
  "coalesce(auth.jwt()->>'role', '') <> 'service_role'",
  'daily_attempts >= 3',
  'least(p_damage, 20000::bigint, v_score.boss_hp_remaining)',
  'grant execute on function public.player_guild_raid_start',
  'grant execute on function public.player_guild_raid_finish',
  'grant execute on function public.player_guild_raid_fail',
]) assert.ok(guildRaidMigration.toLowerCase().includes(fragment.toLowerCase()), 'missing secure guild raid rule: ' + fragment)
const raidStartSql = guildRaidMigration.slice(guildRaidMigration.indexOf('create or replace function private.player_guild_raid_start'), guildRaidMigration.indexOf('create or replace function private.player_guild_raid_finish'))
assert.ok(raidStartSql.indexOf('for share') < raidStartSql.indexOf('from public.guild_members'), 'guild raid start must take a shared cycle lock before member locks')
assert.ok(raidStartSql.includes('if v_cycle_id is null then') && raidStartSql.includes('v_cycle_id := private.ensure_guild_raid_cycle()'), 'guild raid start must initialize a cycle only when no active cycle exists')
assert.ok(!raidStartSql.includes('insert into public.guild_raid_scores'), 'abandoned challenges must not create a first-attack ranking timestamp')
const raidFinishSql = guildRaidMigration.slice(guildRaidMigration.indexOf('create or replace function private.player_guild_raid_finish'), guildRaidMigration.indexOf('create or replace function private.player_guild_raid_fail'))
assert.ok(raidFinishSql.includes('insert into public.guild_raid_scores'), 'first raid score row must be created only after a verified completed battle')
assert.ok(raidFinishSql.indexOf('from public.guild_raid_cycles') < raidFinishSql.indexOf('for update'), 'raid finish must lock its cycle before battle/member rows')
assert.ok(raidFinishSql.includes('for share'), 'raid finish must use a shared cycle lock so guilds can submit concurrently')

assert.ok(campaignEdge.includes('body.action === "raid_start"'), 'guild raid start must issue a server challenge')
assert.ok(campaignEdge.includes('body.action === "raid_finish"'), 'guild raid finish must replay actions on the server')
assert.ok(campaignEdge.includes('simulateStageBattle({'), 'guild raid damage must be calculated by the authoritative battle simulator')
assert.ok(campaignEdge.includes('engine.simulateStageBattle({'), 'Guild Raid must use the same cached runtime replay engine as campaign')
assert.equal((campaignEdge.match(/type StageTeamSlot =/g) ?? []).length, 1, 'Edge Function must declare StageTeamSlot only once')
assert.equal((campaignEdge.match(/type StageWaveActionLog =/g) ?? []).length, 1, 'Edge Function must declare StageWaveActionLog only once')
assert.ok(!campaignEdge.includes('const replay = simulateStageBattle('), 'Guild Raid must not call an undefined static simulator')
assert.ok(campaignEdge.includes('player_guild_raid_finish'), 'guild raid score must be updated only by the service-side result RPC')
assert.ok(campaignEdge.includes('equippedGearSnapshot(userId, team, serviceKey)') && campaignEdge.includes('gear_snapshot=is.null'), 'campaign and raid replay must use an immutable server-owned gear snapshot')
assert.ok(!campaignEdge.includes('body.damage'), 'guild raid must never accept client-submitted damage')
const raidClientApi = await fs.readFile(new URL('../src/play/stageBattleApi.ts', import.meta.url), 'utf8')
assert.ok(raidClientApi.includes("action: 'raid_start'") && raidClientApi.includes("action: 'raid_finish'"), 'guild raid client must use server challenge and replay endpoints')
const guildPageRaid = await fs.readFile(new URL('../src/play/GuildPage.tsx', import.meta.url), 'utf8')
assert.ok(guildPageRaid.includes('const RAID_COMBAT_READY = true'), 'guild raid must only be enabled when server replay is connected')
const playMode = await fs.readFile(new URL('../src/play/PlayMode.tsx', import.meta.url), 'utf8')
assert.ok(playMode.includes('finishPlayerGuildRaidBattle(battleId, actionLogs, timedOut)'), 'guild raid must submit action logs rather than client damage')
assert.ok(playMode.includes('passives: stageDef ? heroPassives(collection, d.playId, [])') && playMode.includes('const gearSnapshot = await syncPlayerGear()'), 'live campaign gear passives must come from the server-hydrated equipment snapshot')
assert.ok(playMode.includes('playerBattleStats(d.gameplayClass') && playMode.includes('equippedItems(collection, d.playId)'), 'client stage stats must apply the server-hydrated gear with the shared stat calculator')

const gearMigrationSql = await fs.readFile(new URL('../supabase/migrations/20270101015330_server_authoritative_gear_inventory.sql', import.meta.url), 'utf8')
for (const fragment of [
  'create table if not exists public.gear_templates',
  'create table if not exists public.player_gear',
  'create table if not exists public.player_equipment',
  'create table if not exists public.player_gear_summon_requests',
  'create table if not exists public.player_gear_enhance_requests',
  'create table if not exists public.player_gear_exp_requests',
  'alter table public.player_gear enable row level security',
  'alter table public.player_equipment enable row level security',
  'revoke all on table public.gear_templates',
  'grant all on table public.gear_templates',
  'create or replace function private.player_gear_summon',
  'create or replace function private.player_gear_equip',
  'create or replace function private.player_gear_unequip',
  'create or replace function private.player_gear_enhance',
  'create or replace function private.player_gear_use_exp',
  'random() < v_rate',
  'v_cost := case when p_count=1 then 40 else 200 end',
  'v_bonus := v_bonus + 20',
  'on conflict(user_id,request_id) do nothing',
  'v_existing.count<>p_count',
  'v_existing.gear_uid<>p_gear_uid',
  'v_existing.character_id<>p_character_id',
  'request id already used',
]) assert.ok(gearMigrationSql.toLowerCase().includes(fragment.toLowerCase()), 'missing server gear rule: ' + fragment)
const gearEdgeSource = await fs.readFile(new URL('../supabase/functions/player-stage-battle/index.ts', import.meta.url), 'utf8')
for (const action of ['gear_sync','gear_summon','gear_equip','gear_unequip','gear_enhance','hero_exp_use']) {
  assert.ok(gearEdgeSource.includes('body.action === "' + action + '"'), 'missing server gear Edge Function action: ' + action)
}
assert.ok(gearEdgeSource.includes('engine.GEAR.length !== 18') && gearEdgeSource.includes('engine.rollLines'), 'gear summons must be rolled from the server gear catalog')
assert.ok(gearEdgeSource.includes('player_gear_summon'), 'gear summon must be stored by the server RPC')
for (const templateId of ['katana_blaze','blade_frost','katana_breeze','sword_dawn','katana_shade','coat_crimson','haori_tide','boots_gale','plate_dawn','tux_masque','brush_flame','chime_frost','bouquet_spring','cookie_brown','bandana_star']) {
  assert.ok(gearMigrationSql.includes("('" + templateId + "'"), 'missing server gear template: ' + templateId)
}
const christmasGearMigration = await fs.readFile(new URL('../supabase/migrations/20270101195135_line_rangers_christmas_2026_gear.sql', import.meta.url), 'utf8')
for (const templateId of ['christmas_snowman_hammer','christmas_tree_skate_boots','christmas_blessing_keychain']) {
  assert.ok(christmasGearMigration.includes("('" + templateId + "'"), 'missing Christmas server gear template: ' + templateId)
}
assert.ok(christmasGearMigration.includes("'neutral'"), 'Christmas role-type gear must not be assigned an invented element')

const gearClientApi = await fs.readFile(new URL('../src/play/gearApi.ts', import.meta.url), 'utf8')
assert.ok(gearClientApi.includes("action: 'gear_summon'") && gearClientApi.includes("action: 'gear_enhance'"), 'client gear API must call the server')
assert.ok(gearClientApi.includes('getPendingGearRequestId') && gearClientApi.includes('clearPendingGearRequestId') && gearClientApi.includes('localStorage'), 'gear actions must retain idempotency keys across reloads')
const gearPageSource = await fs.readFile(new URL('../src/play/GearPage.tsx', import.meta.url), 'utf8')
assert.ok(gearPageSource.includes('equipServerGear') && gearPageSource.includes('enhanceServerGear') && gearPageSource.includes('useServerHeroExp'), 'Armory actions must be server-authoritative')
assert.ok(!gearPageSource.includes('enhanceGear(') && !gearPageSource.includes('equipGear(') && !gearPageSource.includes('useHeroExpItem('), 'Armory must not mutate local gear or EXP')
const gachaPageSource = await fs.readFile(new URL('../src/play/GachaPage.tsx', import.meta.url), 'utf8')
assert.ok(gachaPageSource.includes('summonServerGear') && gachaPageSource.includes("if(tab==='gear')"), 'gear banner must use the server-side summon path')
const gearCollectionSource = await fs.readFile(new URL('../src/play/collection.ts', import.meta.url), 'utf8')
assert.ok(gearCollectionSource.includes('applyServerGear') && gearCollectionSource.includes('serverGearUids'), 'server gear sync must preserve legacy local gear without treating it as server-owned')
assert.ok(playMode.includes('stageGuaranteedItemsFor(stageDef)') && playMode.includes('STAGE_DROP_ITEMS[id].name[lang]') && playMode.includes('firstClearReward && stageDef'), 'stage victory UI must show guaranteed items only on the first clear')
assert.ok(playMode.includes('stageGuaranteedItemsFor(stageDef)') && playMode.includes('firstClearReward'), 'boss stage guaranteed advanced stone must be tied to first clear')
assert.ok(!playMode.includes('attackGuildBoss('), 'client must not submit a damage number to the legacy raid API')


const campaignClient = await fs.readFile(new URL('../src/play/PlayMode.tsx', import.meta.url), 'utf8')
assert.ok(campaignClient.includes('startPlayerStageBattle(targetStage, team, requestId)'), 'campaign starts must request a server challenge')
assert.ok(campaignClient.includes('finishPlayerStageBattle(battleId, actionLogs)'), 'campaign rewards must require a server replay')
assert.ok(!campaignClient.includes('grantHeroExp(id, 120)'), 'client must not directly grant stage hero EXP')
assert.ok(!campaignClient.includes('rollStageDrop(stageDef'), 'client must not roll authoritative stage drops')
assert.ok(!campaignClient.includes('wallet.gold += rewards.gold'), 'client must not mint stage currency')
assert.ok(campaignClient.includes('STAGE RESULT NOT SUBMITTED'), 'unverified stage results must not appear as victories')
const profileSource = await fs.readFile(new URL('../src/play/profile.ts', import.meta.url), 'utf8')
const collectionSource = await fs.readFile(new URL('../src/play/collection.ts', import.meta.url), 'utf8')
const stageProgressSource = await fs.readFile(new URL('../src/play/stageProgress.ts', import.meta.url), 'utf8')
assert.ok(profileSource.includes('lr:legacy-profile-before-server'), 'wallet sync must preserve the previous local profile')
assert.ok(collectionSource.includes('lr:legacy-collection-before-server'), 'collection sync must preserve the previous local roster and gear')
assert.ok(stageProgressSource.includes('rangerepic:legacy-stage-clears-before-server'), 'stage sync must preserve previous local unlocks')

const battleReplay = await fs.readFile(new URL('../src/play/stageBattleSimulation.ts', import.meta.url), 'utf8')
assert.ok(battleReplay.includes('recorded player actor does not exist') && battleReplay.includes('battle.unit(entry.actorUid)'), 'server replay must validate recorded actor roster identity after reconciling stale actor order')
assert.ok(battleReplay.includes('player target is not selectable:') && battleReplay.includes('assert(recordedTarget, \'player target does not exist:') && battleReplay.includes('const selectable = battle.selectableTargets(actor, action)'), 'AUTO replay must always resolve a selectable player target and report safe diagnostics')
assert.ok(battleReplay.includes('character is not owned'), 'server replay must validate character ownership')
assert.ok(battleReplay.includes('if (entry.automated)') && battleReplay.includes('battle.perform(actor, autoPlan)') && battleReplay.includes('if (!battle.canUse(actor, action))') && battleReplay.includes('const fallbackPlan = battle.planAuto(actor)'), 'server replay must use authoritative AUTO decisions and safely reconcile unavailable manual actions')
