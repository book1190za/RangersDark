import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdir, readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT = process.cwd()
const edgeEntry = await readFile('supabase/functions/player-stage-battle/index.ts', 'utf8')
const playerCss = await readFile('src/play/player.css', 'utf8')
const playModeSource = await readFile('src/play/PlayMode.tsx', 'utf8')
const guildPageSource = await readFile('src/play/GuildPage.tsx', 'utf8')
const raidStartMigration = await readFile('supabase/migrations/20270101013053_server_authoritative_guild_raid_battles.sql', 'utf8')
const raidFinishMigration = await readFile('supabase/migrations/20270101162000_guild_raid_keep_partial_damage_on_defeat.sql', 'utf8')
const fourTeamMigration = await readFile('supabase/migrations/20270102044126_expand_player_teams_to_four.sql', 'utf8')
const edgeConfig = JSON.parse(await readFile('supabase/functions/player-stage-battle/deno.json', 'utf8'))
const towerMigration = await readFile('supabase/migrations/20270102065000_permanent_100_floor_tower.sql', 'utf8')
const towerResumeMigration = await readFile('supabase/migrations/20270102065500_tower_active_battle_resume.sql', 'utf8')
const towerProgressionMigration = await readFile('supabase/migrations/20270102072000_tower_reward_progression_parity.sql', 'utf8')
const towerCatalogSource = await readFile('src/play/towerCatalog.ts', 'utf8')
const towerPageSource = await readFile('src/play/TowerPage.tsx', 'utf8')
const towerApiSource = await readFile('src/play/stageBattleApi.ts', 'utf8')

assert.ok(edgeEntry.includes('await import(moduleUrl)'), 'Edge Function must load the published replay bundle dynamically')
assert.ok(edgeEntry.includes('engine.simulateStageBattle(replayInput)'), 'Edge Function must replay campaign battles on the server')
assert.ok(edgeEntry.includes('equippedGearSnapshot(userId, team, serviceKey)'), 'campaign and raid challenges must snapshot server-owned equipped gear')
assert.ok(edgeEntry.includes('gear_snapshot=is.null'), 'challenge retries must not overwrite the original gear snapshot')
assert.ok(edgeEntry.includes('gearByCharacter'), 'authoritative replay must receive captured equipped gear')
assert.ok(playModeSource.includes('const gearSnapshot = await syncPlayerGear()') && playModeSource.includes('applyServerGear(gearSnapshot.gear, gearSnapshot.equipment'), 'live battle must hydrate server-owned equipment before constructing units')
assert.ok(playModeSource.includes('equippedItems(collection, d.playId)'), 'live campaign units must apply equipped gear stats')
const replaySource = await readFile('src/play/stageBattleSimulation.ts', 'utf8')
const battleApiSource = await readFile('src/play/stageBattleApi.ts', 'utf8')
assert.match(battleApiSource, /startPlayerStageBattle\(stage: \{ id: string \}, team: StageTeamSlot\[\], requestId: string\)/, 'campaign battle starts must receive the persisted retry-safe request ID')
assert.match(battleApiSource, /startPlayerGuildRaidBattle\(bossId: string, team: StageTeamSlot\[\], requestId: string\)/, 'guild raid starts must receive the persisted retry-safe request ID')
assert.match(battleApiSource, /startPlayerTowerBattle\(floor: number, team: StageTeamSlot\[\], requestId: string\)/, 'tower battle starts must receive the persisted retry-safe request ID')
assert.doesNotMatch(battleApiSource, /startPlayer(?:Stage|GuildRaid|Tower)Battle\([^\n]*requestId: string = crypto\.randomUUID\(\)/, 'battle starts must not silently generate a new request ID on retry')
const edgeReplaySource = await readFile('supabase/functions/player-stage-battle/stageBattleSimulation.ts', 'utf8')
assert.ok(replaySource.includes('return effectiveStats(base, level, gearItems, heroElement)') && edgeReplaySource.includes('return effectiveStats(base, level, gearItems, heroElement)'), 'client and Edge replay must apply matching elemental gear lines to real battle stats')
assert.ok(replaySource.includes('playerBattleStats(cls, level, skillRes, gearItems, cls.element)') && edgeReplaySource.includes('playerBattleStats(cls, level, skillRes, gearItems, cls.element)'), 'client and Edge replay must use the character gameplay element when calculating gear bonuses')
const edgeBattleSource = await readFile('supabase/functions/player-stage-battle/battle.ts', 'utf8')
const clientBattleSource = await readFile('src/play/battle.ts', 'utf8')
assert.ok(clientBattleSource.includes('if (attacker.gameplayClass && normal)') && clientBattleSource.includes('gameplaySkillEvadeChance(this.effSkillHit(attacker), this.effSkillEvade(target))'), 'Gameplay V1 skill attacks must use Skill Evade and Skill Surehit')
assert.ok(clientBattleSource.includes('if (this.turn >= TURN_LIMIT && this.winner === null) this.timeUp()'), 'live Gameplay V1 must enforce the shared turn cap')
assert.ok(edgeBattleSource.includes('if (this.turn >= TURN_LIMIT && this.winner === null) this.timeUp()'), 'server replay Gameplay V1 must enforce the same turn cap')
assert.ok(replaySource.includes('const autoPlan = entry.automated ? battle.planAuto(actor) : null'), 'server replay must consume the same AUTO RNG draws as the live client')
assert.ok(edgeReplaySource.includes('const autoPlan = entry.automated ? battle.planAuto(actor) : null'), 'Edge replay copy must preserve AUTO RNG synchronization')
assert.ok(replaySource.includes('if (entry.automated) {\n          assert(autoPlan') && replaySource.includes('battle.perform(actor, autoPlan)'), 'campaign AUTO replay must execute the authoritative server plan instead of a stale-but-valid client action')
assert.ok(edgeReplaySource.includes('if (entry.automated) {\n          assert(autoPlan') && edgeReplaySource.includes('battle.perform(actor, autoPlan)'), 'Edge AUTO replay must execute the authoritative server plan instead of a stale-but-valid client action')
assert.ok(replaySource.includes("const SLOT_ORDER = ['front-0', 'front-1', 'back-0', 'back-1'] as const") && replaySource.includes('const ENEMY_SLOT_ORDER = [\'front-0\', \'front-1\', \'back-0\', \'back-1\', \'back-2\'] as const'), 'player replay must use four slots without removing the fifth enemy lane')
assert.ok(edgeReplaySource.includes("const SLOT_ORDER = ['front-0', 'front-1', 'back-0', 'back-1'] as const") && edgeReplaySource.includes('const ENEMY_SLOT_ORDER = [\'front-0\', \'front-1\', \'back-0\', \'back-1\', \'back-2\'] as const'), 'Edge replay must validate four player slots while retaining the fifth enemy lane')
assert.ok(replaySource.includes("team.length <= 4, 'team size must be 1..4'") && edgeReplaySource.includes("team.length <= 4, 'team size must be 1..4'"), 'client and Edge replays must both accept four-player teams')
assert.ok(edgeEntry.includes('searchParams.set("v", crypto.randomUUID())'), 'server replay bundle URL must be cache-busted per isolate so stale simulator builds cannot reject valid wins')
assert.ok(edgeEntry.includes('cache: "no-store"'), 'server replay bundle fetch must bypass intermediary caches')
assert.ok(edgeEntry.includes('[player-stage-battle] request failed'), 'failed result submissions must leave a safe diagnostic in function logs')
assert.match(playerCss, /@media \(max-width: 760px\)[\s\S]*?\.ep-game-topbar[\s\S]*?display: grid/, 'game header must stack its controls on narrow viewports')
assert.match(playerCss, /\.ep-topbar-right[\s\S]*?flex-wrap:wrap/, 'game header controls must wrap instead of overflowing')
assert.ok(edgeEntry.includes('engine.simulateStageBattle({'), 'Edge Function must replay Guild Raid battles through the shared engine')
assert.ok(edgeEntry.includes('const SLOT_ORDER = ["front-0", "front-1", "back-0", "back-1"] as const;') && edgeEntry.includes('value.length > 4'), 'server campaign and guild raid APIs must accept exactly the four player formation slots')
assert.ok(fourTeamMigration.includes('jsonb_array_length(p_team) not between 1 and 4') && fourTeamMigration.includes("(x->>'lane')::integer > 1"), 'Supabase campaign and guild raid RPCs must accept four Rangers and remove the fifth back lane')

const raidTimerRule = (playerCss.match(/\.ep-raid-timer\s*\{([^}]*)\}/s)?.[1] ?? '').replace(/\/\*[\s\S]*?\*\//g, '')
const raidTimerZ = Number(raidTimerRule.match(/z-index:\s*(\d+)/)?.[1] ?? 0)
assert.ok(raidTimerZ > 1000, 'Guild Raid countdown must render above the sticky game header (z-index 1000)')
assert.ok(guildPageSource.includes('const RAID_COMBAT_READY = true'), 'server-authoritative Guild Raid combat must be enabled in the live guild page')
assert.ok(guildPageSource.includes('Math.max(0, 3 - attempts)') && guildPageSource.includes('attempts >= 3'), 'Guild Raid UI must enforce and display the three daily attempts')
assert.ok(playModeSource.includes('useState(180)'), 'Guild Raid round timer must start at exactly three minutes')
assert.ok(playModeSource.includes('180_000 - (Date.now() - raidStartedAt.current)'), 'Guild Raid countdown must use elapsed wall-clock time rather than frame count')
assert.ok(playModeSource.includes('submitRaidBattle(raidBattleId, [{ waveIndex: 0, actions: [...scene.battle.playerActionLog] }], true)'), 'Guild Raid timeout must submit the recorded battle actions as a timed-out result')
assert.ok(edgeEntry.includes('Date.now() - Date.parse(challenge.created_at) < 180_000'), 'server must reject a forged early three-minute timeout')
assert.ok(edgeEntry.includes('stats: { ...row.stats, hp: Number.MAX_SAFE_INTEGER }'), 'server replay must never deplete the Guild Raid boss HP')
assert.ok(edgeEntry.includes('const MAX_GUILD_RAID_ACTIONS = 500') && edgeEntry.includes('body.action_logs.length > MAX_GUILD_RAID_ACTIONS'), 'three-minute Guild Raid must accept long action logs at accelerated battle speed');
assert.ok(raidStartMigration.includes('v_contribution.daily_attempts >= 3'), 'database must enforce the three-attempt daily limit under a row lock')
assert.ok(raidStartMigration.includes("now() + interval '60 minutes'"), 'raid challenge expiry must allow the full three-minute round plus reconnect/retry time')
assert.ok(raidFinishMigration.includes('least(p_damage, 20000::bigint)'), 'server must cap per-round damage while preserving accumulated damage on a loss')
assert.ok(raidFinishMigration.includes('set damage = damage + v_damage') && raidFinishMigration.includes("'won', p_battle_won"), 'raid result must record damage independently of the battle win/loss flag')
assert.equal((edgeEntry.match(/type StageTeamSlot =/g) ?? []).length, 1, 'Edge Function StageTeamSlot declaration must be unique')
assert.equal((edgeEntry.match(/type StageWaveActionLog =/g) ?? []).length, 1, 'Edge Function StageWaveActionLog declaration must be unique')
assert.deepEqual(edgeConfig, {}, 'Edge Function must not require a remote import map')
assert.ok(edgeEntry.includes('function towerStageForFloor') && edgeEntry.includes('playableAssets.has(enemy.assetVariantId)'), 'server tower encounters must be generated from dedicated monster-only assets')
assert.ok(edgeEntry.includes('engine.simulateStageBattle({') && edgeEntry.includes('async function finishTowerBattle'), 'tower combat must be replayed by the authoritative server engine')
assert.ok(edgeEntry.includes('player_tower_start') && edgeEntry.includes('player_tower_finish') && edgeEntry.includes('player_tower_fail'), 'tower battle lifecycle must use server-only database RPCs')
assert.ok(edgeEntry.includes('scope !== "tower"') === false || edgeEntry.includes('scope !== "campaign" && scope !== "guild-raid" && scope !== "tower"'), 'pending tower challenges must be recoverable with the same idempotency key')
assert.ok(towerMigration.includes('primary key (user_id, floor_no)') && towerMigration.includes('p_floor_no <> v_highest + 1'), 'tower floor clears must be unique and sequential')
assert.ok(towerMigration.includes('ชั้นนี้ผ่านแล้ว ไม่สามารถเล่นซ้ำได้') && towerMigration.includes('now() + interval \'60 minutes\''), 'tower must lock cleared floors and use server-issued expiry')
assert.ok(towerResumeMigration.includes("'request_id', b.request_id, 'team', b.team"), 'tower sync must expose the original server challenge for cross-device resume')
assert.ok(towerProgressionMigration.includes('v_hero_exp := v_character.exp + 120') && towerProgressionMigration.includes('v_level % 10 = 0'), 'tower rewards must match campaign Ranger EXP and account feather milestone progression')
assert.ok(towerCatalogSource.includes('MONSTER_ASSET_IDS') && towerCatalogSource.includes('floor * 0.115'), 'tower must scale floor difficulty and reject playable Ranger art')
assert.ok(towerPageSource.includes('ชั้นที่ผ่านแล้วจะถูกล็อกถาวร') && towerPageSource.includes('ไม่มีรีเซ็ต'), 'tower UI must explain permanent first-clear progression')
assert.ok(towerApiSource.includes("scope: 'campaign' | 'guild-raid' | 'tower'") && towerApiSource.includes('preferredRequestId'), 'tower retry must reuse its original request id')

const bundle = async (entry, name) => {
  const outfile = path.join(ROOT, 'node_modules', '.tmp-' + name + '.mjs')
  await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'silent', alias: { '@': path.join(ROOT, 'src') } })
  return { module: await import(pathToFileURL(outfile).href), outfile }
}
const simBundle = await bundle('src/play/stageBattleSimulation.ts', 'stage-replay')
const edgeSimBundle = await bundle('supabase/functions/player-stage-battle/stageBattleSimulation.ts', 'edge-stage-replay')
const battleBundle = await bundle('src/play/battle.ts', 'stage-replay-engine')
const { simulateStageBattle, enemyBattleStats, playerBattleStats, gameplaySkillEvadeChance } = simBundle.module
const { enemyBattleStats: edgeEnemyBattleStats, playerBattleStats: edgePlayerBattleStats, gameplaySkillEvadeChance: edgeGameplaySkillEvadeChance } = edgeSimBundle.module
const { simulateStageBattle: simulateEdgeStageBattle } = edgeSimBundle.module
const { GEAR, GEAR_BY_ID, rollLines } = simBundle.module
if (!Array.isArray(GEAR) || GEAR.length !== 18 || Object.keys(GEAR_BY_ID).length !== 18 || typeof rollLines !== 'function') {
  throw new Error('server replay bundle must export the complete gear catalog and deterministic gear roller')
}
assert.ok(GEAR.some(g => g.id === 'christmas_snowman_hammer') && GEAR.some(g => g.id === 'christmas_tree_skate_boots') && GEAR.some(g => g.id === 'christmas_blessing_keychain'), 'server replay bundle must include all three Christmas 2026 source pieces')
const gearRollA = rollLines(GEAR[0], 123456)
const gearRollB = rollLines(GEAR[0], 123456)
assert.deepEqual(gearRollA, gearRollB, 'server gear stat rolls must be deterministic for a supplied seed')
assert.equal(gearRollA.subs.length, 3, 'each server gear item must roll exactly three substats')
const publicBundlePath = path.resolve('public/engine/server-stage-battle.js')
await mkdir(path.dirname(publicBundlePath), { recursive: true })
await build({ entryPoints: ['src/play/stageBattleSimulation.ts'], bundle: true, format: 'esm', platform: 'neutral', target: 'es2022', minify: true, alias: { '@': path.join(ROOT, 'src') }, outfile: publicBundlePath, logLevel: 'silent' })
const deployedEngine = await import(pathToFileURL(publicBundlePath).href + '?test=' + Date.now())
assert.equal(typeof deployedEngine.simulateStageBattle, 'function', 'public server replay bundle must export the authoritative simulator')
const { Battle, TURN_LIMIT } = battleBundle.module
const rules = {
  schemaVersion: 1, skillGaugeMax: 100, defaultNormalAttackGaugeGain: 5, defaultCritDamageMultiplier: 3,
  critRateMin: 0, critRateMax: 100, hitRateMin: 0, hitRateMax: 100, statFloor: 0,
  playerActsFirst: true, freeOrderWithinPhase: true, durationDecrementsAt: 'sidePhaseEnd',
  dotTicksAt: 'sidePhaseEnd', hotTicksAt: 'sidePhaseEnd', reflectCanCrit: false,
  reflectTriggersReflect: false, poisonCanKill: true, shieldAbsorbsPoison: true, shieldAbsorbsDeadlyPoison: true,
}
const playerClass = {
  schemaVersion: 1, id: 'brown-class', characterId: 'brown', assetVariantId: 'brown-asset', role: 'fighter',
  names: { th: 'Brown', en: 'Brown', zh: 'Brown', jp: 'Brown' },
  stats: { hp: 1000, attack: 500, critRate: 0, critDamage: 3, hitRate: 100 },
  normalAttack: { target: 'single', hits: 1, skillGaugeGain: 5, effects: [] },
  normalSupport: { target: 'singleAlly', effects: [] },
  skill: { name: 'Skill', description: '', icon: '', target: { side: 'enemy', count: 1, selector: 'lowestHp' }, effects: [{ type: 'damage', value: 100 }] },
  abilities: [],
}
assert.equal(typeof playerBattleStats, 'function', 'client replay must expose the equipped-gear stat calculator')
assert.equal(typeof edgePlayerBattleStats, 'function', 'Edge replay must expose the same equipped-gear stat calculator')
const testGear = (tpl, uid) => ({ uid, tpl, level: 0, subs: [], elem: { stat: 'hit', value: 0 } })
const hammerStats = playerBattleStats(playerClass, 1, 0, [testGear('christmas_snowman_hammer', 'hammer')])
const bootsStats = playerBattleStats(playerClass, 1, 0, [testGear('christmas_tree_skate_boots', 'boots')])
const keychainStats = playerBattleStats(playerClass, 1, 0, [testGear('christmas_blessing_keychain', 'keychain')])
assert.equal(hammerStats.atk, 870, 'equipped Snowman Hammer must add 74% ATK')
assert.equal(playerBattleStats(playerClass, 1, 0, []).skillHit, 0, 'Gameplay V1 skill surehit starts at zero rather than reusing normal hitRate')
assert.equal(hammerStats.skillHit, 4, 'equipped Snowman Hammer must apply 4 Skill Surehit points')
assert.equal(bootsStats.skillEvade, 8.4, 'equipped Tree Skate Boots must preserve 8.4 Skill Evade')
assert.equal(edgePlayerBattleStats(playerClass, 1, 0, [testGear('christmas_snowman_hammer', 'hammer')]).skillHit, 4, 'Edge replay must apply the same Skill Surehit bonus')
assert.equal(keychainStats.spd, 107, 'equipped Blessing Keychain must apply +7 move speed')
assert.equal(keychainStats.skillRes, 8.4, 'equipped Blessing Keychain must preserve 8.4 Skill Resistance')
assert.equal(gameplaySkillEvadeChance(0, 8.4), 8.4, 'Gameplay V1 skill attacks must honor 8.4 Skill Evade')
assert.equal(gameplaySkillEvadeChance(4, 8.4), 4.4, 'Skill Surehit must reduce the target Skill Evade chance')
assert.equal(gameplaySkillEvadeChance(10, 8.4), 0, 'Skill Surehit must not produce a negative evade chance')
assert.equal(edgeGameplaySkillEvadeChance(4, 8.4), 4.4, 'Edge replay must use the same Gameplay V1 skill-evasion calculation')
assert.deepEqual(edgePlayerBattleStats(playerClass, 1, 0, [testGear('christmas_snowman_hammer', 'hammer')]), hammerStats, 'Edge replay must calculate equipped gear exactly like client replay')
const firePlayerClass = { ...playerClass, element: 'fire' }
const elementGear = { uid: 'element-gear', tpl: 'katana_blaze', level: 0, subs: [], elem: { stat: 'hit', value: 10 } }
const fireElementStats = playerBattleStats(firePlayerClass, 1, 0, [elementGear])
const edgeFireElementStats = edgePlayerBattleStats(firePlayerClass, 1, 0, [elementGear])
assert.equal(fireElementStats.atk, 620, 'Fire hero must receive the Blazing Katana main ATK line')
assert.equal(fireElementStats.hit, 110, 'matching Fire gear must apply its rolled elemental HIT line')
assert.deepEqual(edgeFireElementStats, fireElementStats, 'Edge replay must apply matching elemental gear exactly like client replay')
assert.equal(playerBattleStats({ ...firePlayerClass, element: 'water' }, 1, 0, [elementGear]).hit, 100, 'non-matching gear element must not grant its elemental line')
const enemy = {
  schemaVersion: 1, id: 'weak-enemy', assetVariantId: 'enemy-asset',
  names: { th: 'Enemy', en: 'Enemy', zh: 'Enemy', jp: 'Enemy' }, description: '',
  stats: { hp: 100, attack: 1, critRate: 0, critDamage: 3, hitRate: 100 },
  normalAttack: { target: 'single', hits: 1, skillGaugeGain: 0, effects: [] },
  normalSupport: { target: 'singleAlly', effects: [] },
  skill: null, skillActivationRate: 0, abilities: [],
}
const replayStats = enemyBattleStats(enemy.stats, 17)
assert.deepEqual(replayStats, {
  hp: 100, atk: 1, def: 0, spd: 100, crit: 0, critDmg: 300,
  evade: 0, hit: 100, skillEvade: 0, skillHit: 0, skillRes: 17, skillDmgRes: 0,
}, 'client/server enemy stats must use the exact gameplay catalog values')
assert.deepEqual(edgeEnemyBattleStats(enemy.stats, 17), replayStats, 'Edge replay must use the same enemy stat mapping')
const gameplayApiSource = await readFile('src/lib/gameplayApi.ts', 'utf8')
const stageFunctionSource = await readFile('supabase/functions/player-stage-battle/index.ts', 'utf8')
assert.ok(playModeSource.includes('stats: enemyBattleStats(cls.stats, adapted.stats.skillRes)'), 'live campaign enemy stats must use the authoritative replay mapping')
assert.ok(gameplayApiSource.includes("cache: 'no-store'") && gameplayApiSource.includes('/gameplay/index.json?v='), 'live client must bypass stale cached gameplay catalogs')
assert.ok(stageFunctionSource.includes('cache: "no-store"') && stageFunctionSource.includes('/gameplay/index.json?v=') && !stageFunctionSource.includes('cachedCatalog'), 'Edge replay must fetch the same fresh catalog instead of retaining a stale isolate cache')
const stage = {
  schemaVersion: 1, id: 'test-stage', chapter: 1, order: 1,
  names: { th: 'Test', en: 'Test', zh: 'Test', jp: 'Test' }, description: '', mapImage: '',
  waves: [
    { id: 'wave_1', enemies: [{ enemyId: 'weak-enemy', slot: 'front-0' }] },
    { id: 'wave_2', enemies: [{ enemyId: 'weak-enemy', slot: 'front-0' }] },
  ],
}
const input = {
  stage, enemies: [enemy], classes: [playerClass], rules,
  team: [{ classId: 'brown-class', characterId: 'brown', row: 'front', lane: 0 }],
  characters: [{ character_id: 'brown', level: 1 }], seed: 12345, skillResByAsset: {},
}
const logs = [
  { waveIndex: 0, actions: [{ actorUid: '0-front-0', action: 'attack', targetUid: '1-front-0', automated: false }] },
  { waveIndex: 1, actions: [{ actorUid: '0-front-0', action: 'attack', targetUid: '1-front-0', automated: false }] },
]
const result = simulateStageBattle({ ...input, actionLogs: logs })
const edgeResult = simulateEdgeStageBattle({ ...input, actionLogs: logs })
assert.deepEqual(edgeResult, result, 'deployed Edge Function replay must match the client source simulator exactly')

// Exercise the actual multi-wave simulator with an equipped Christmas weapon,
// not only the isolated stat helper. The Edge replay must produce the same result.
const oneWaveStage = { ...stage, waves: [stage.waves[0]] }
const oneWaveLogs = [logs[0]]
const fourTeamClasses = Array.from({ length: 4 }, (_, i) => ({
  ...playerClass,
  id: 'brown-class-' + i,
  characterId: 'brown-' + i,
  assetVariantId: 'brown-asset-' + i,
}))
const fourTeamInput = {
  ...input,
  stage: oneWaveStage,
  actionLogs: oneWaveLogs,
  classes: fourTeamClasses,
  team: fourTeamClasses.map((cls, i) => ({
    classId: cls.id,
    characterId: cls.characterId,
    row: i < 2 ? 'front' : 'back',
    lane: i % 2,
  })),
  characters: fourTeamClasses.map(cls => ({ character_id: cls.characterId, level: 1 })),
}
const fourTeamResult = simulateStageBattle(fourTeamInput)
const edgeFourTeamResult = simulateEdgeStageBattle(fourTeamInput)
assert.deepEqual(edgeFourTeamResult, fourTeamResult, 'four-Ranger campaign replay must match Edge server replay')
assert.equal(fourTeamResult.winner, 0, 'four Rangers can complete a real campaign battle')
assert.equal(fourTeamResult.waves[0].playerMaxHp, 4000, 'all four Rangers contribute their HP to actual battle simulation')
assert.throws(() => simulateStageBattle({
  ...input, stage: oneWaveStage, actionLogs: oneWaveLogs,
  team: [{ ...input.team[0], row: 'back', lane: 2 }],
}), /invalid team slot/, 'the removed fifth player slot is rejected by the simulator')
const fifthEnemyLaneStage = {
  ...oneWaveStage,
  waves: [{ ...oneWaveStage.waves[0], enemies: [{ enemyId: 'weak-enemy', slot: 'back-2' }] }],
}
const fifthEnemyLaneLogs = [{ waveIndex: 0, actions: [{ ...oneWaveLogs[0].actions[0], targetUid: '1-back-2' }] }]
const fifthEnemyLaneResult = simulateStageBattle({ ...input, stage: fifthEnemyLaneStage, actionLogs: fifthEnemyLaneLogs })
const edgeFifthEnemyLaneResult = simulateEdgeStageBattle({ ...input, stage: fifthEnemyLaneStage, actionLogs: fifthEnemyLaneLogs })
assert.deepEqual(edgeFifthEnemyLaneResult, fifthEnemyLaneResult, 'five enemy lanes remain supported in both client and Edge replays')

// Keep the target far above cumulative battle damage so the ATK bonus is observable in actual battle output.
const highHpEnemy = { ...enemy, stats: { ...enemy.stats, hp: 100000000 } }
const highHpInput = { ...input, enemies: [highHpEnemy] }
const baseOneWave = simulateStageBattle({ ...highHpInput, stage: oneWaveStage, actionLogs: oneWaveLogs })
const equippedHammerInput = {
  ...highHpInput,
  stage: oneWaveStage,
  actionLogs: oneWaveLogs,
  gearByCharacter: { brown: [testGear('christmas_snowman_hammer', 'hammer-battle')] },
}
const equippedHammerBattle = simulateStageBattle(equippedHammerInput)
const edgeEquippedHammerBattle = simulateEdgeStageBattle(equippedHammerInput)
assert.deepEqual(edgeEquippedHammerBattle, equippedHammerBattle, 'campaign replay with equipped Christmas gear must match Edge server replay')
assert.ok(equippedHammerBattle.damageDealt > baseOneWave.damageDealt, 'equipped Christmas Snowman Hammer must increase real campaign battle damage')
if (result.winner !== 0 || result.waves.length !== 2 || result.waves.some(w => w.actionsUsed !== 1)) {
  throw new Error('two-wave authoritative replay failed: ' + JSON.stringify(result))
}
const badTarget = [{ waveIndex: 0, actions: [{ ...logs[0].actions[0], targetUid: '0-front-0' }] }, logs[1]]
let rejected = false
let targetDiagnostic = ''
try { simulateStageBattle({ ...input, actionLogs: badTarget }) } catch (error) {
  rejected = true
  targetDiagnostic = error instanceof Error ? error.message : String(error)
}
if (!rejected) throw new Error('invalid target was accepted')
assert.ok(targetDiagnostic.includes('selectableTargetUids') && targetDiagnostic.includes('targetUid') && targetDiagnostic.includes('eligiblePlayerActors'), 'invalid target failures must include safe replay-state diagnostics')
const unowned = { ...input, team: [{ ...input.team[0], characterId: 'not-owned' }], actionLogs: logs }
rejected = false
try { simulateStageBattle(unowned) } catch { rejected = true }
if (!rejected) throw new Error('unowned character was accepted')
const autoBattle = new Battle([[
  { rangerId: 'brown-asset', characterId: 'brown', classId: 'brown-class', assetVariantId: 'brown-asset', gameplayClass: playerClass, gameplayRules: rules, row: 'front', lane: 0,
    stats: { hp: 1000, atk: 500, def: 0, spd: 100, crit: 0, critDmg: 300, evade: 0, hit: 100, skillEvade: 0, skillHit: 100, skillRes: 0, skillDmgRes: 0 }, passives: [] },
], [
  { rangerId: 'enemy-asset', characterId: 'enemy:weak-enemy', classId: 'enemy:weak-enemy', assetVariantId: 'enemy-asset',
    gameplayClass: { ...playerClass, id: 'enemy:weak-enemy', characterId: 'enemy:weak-enemy', usesSkillGauge: false, skillActivationRate: 0, stats: enemy.stats, normalAttack: enemy.normalAttack },
    gameplayRules: rules, row: 'front', lane: 0,
    stats: { hp: 100, atk: 1, def: 0, spd: 100, crit: 0, critDmg: 300, evade: 0, hit: 100, skillEvade: 0, skillHit: 100, skillRes: 0, skillDmgRes: 0 }, passives: [] },
]], 12345)
const actor = autoBattle.nextActor()
autoBattle.beginTurn(actor)
const plan = autoBattle.planAuto(actor)
if (!plan) throw new Error('auto plan missing')
const autoLogs = [
  { waveIndex: 0, actions: [{ actorUid: actor.uid, action: plan.action, targetUid: plan.target.uid, automated: true }] },
  logs[1],
]
const autoResult = simulateStageBattle({ ...input, actionLogs: autoLogs })
if (autoResult.winner !== 0) throw new Error('automated replay failed: ' + JSON.stringify(autoResult))

// Gameplay V1 used an early return in endTurn(), bypassing TURN_LIMIT.
// A long support/heal loop could therefore reach overtime x6.82 and keep
// running indefinitely. Exercise the exact Gameplay V1 phase path here.
const overtimeBattle = new Battle([[
  { rangerId: 'brown-asset', characterId: 'brown', classId: 'brown-class', assetVariantId: 'brown-asset',
    gameplayClass: playerClass, gameplayRules: rules, row: 'front', lane: 0,
    stats: { hp: 1000, atk: 1, def: 0, spd: 100, crit: 0, critDmg: 300, evade: 0, hit: 100, skillEvade: 0, skillHit: 100, skillRes: 0, skillDmgRes: 0 }, passives: [] },
], [
  { rangerId: 'enemy-asset', characterId: 'enemy:weak-enemy', classId: 'enemy:weak-enemy', assetVariantId: 'enemy-asset',
    gameplayClass: { ...playerClass, id: 'enemy:weak-enemy', characterId: 'enemy:weak-enemy', usesSkillGauge: false, skillActivationRate: 0, stats: { ...enemy.stats, hp: 1000, attack: 1 }, normalAttack: enemy.normalAttack },
    gameplayRules: rules, row: 'front', lane: 0,
    stats: { hp: 1000, atk: 1, def: 0, spd: 100, crit: 0, critDmg: 300, evade: 0, hit: 100, skillEvade: 0, skillHit: 100, skillRes: 0, skillDmgRes: 0 }, passives: [] },
]], 24680)
overtimeBattle.units[0].hp = 900
overtimeBattle.units[1].hp = 600
let overtimeActions = 0
while (!overtimeBattle.over && overtimeActions < TURN_LIMIT + 5) {
  const next = overtimeBattle.nextActor()
  assert.ok(next, 'Gameplay V1 must continue selecting actors until its turn cap')
  overtimeBattle.beginTurn(next)
  overtimeBattle.endTurn(next)
  overtimeActions++
}
assert.equal(overtimeBattle.turn, TURN_LIMIT, 'Gameplay V1 must stop at the shared 80-turn cap')
assert.equal(overtimeBattle.over, true, 'Gameplay V1 must finish at the turn cap')
assert.equal(overtimeBattle.winner, 0, 'timeout must resolve from remaining team HP percentages')
assert.equal(overtimeBattle.overtimeMult, 1 + (TURN_LIMIT - 48) * 0.06, 'overtime multiplier must be bounded at x2.92, never grow to x6.82')


// Incomplete tails can occur after a manual or AUTO action has already been
// dispatched when the live scene and replay cross a finish boundary. The server
// may complete only the missing tail with legal deterministic actions; empty logs
// and forged manual actor identities remain rejected by separate assertions.
const fallbackEnemy = { ...enemy, stats: { ...enemy.stats, hp: 1200 } }
const fallbackStage = { ...stage, waves: [stage.waves[0]] }
for (const automated of [true, false]) {
  const fallbackLogs = [{ waveIndex: 0, actions: [{ ...autoLogs[0].actions[0], automated }] }]
  const fallbackResult = simulateStageBattle({ ...input, stage: fallbackStage, enemies: [fallbackEnemy], actionLogs: fallbackLogs })
  const edgeFallbackResult = simulateEdgeStageBattle({ ...input, stage: fallbackStage, enemies: [fallbackEnemy], actionLogs: fallbackLogs })
  assert.deepEqual(edgeFallbackResult, fallbackResult, 'Edge truncated-tail fallback must match client replay')
  assert.equal(fallbackResult.winner, 0, 'server must complete a truncated mixed/manual replay deterministically')
  assert.equal(fallbackResult.waves[0].actionsUsed, fallbackLogs[0].actions.length, 'server-generated fallback turns must not be counted as recorded player actions')
}
rejected = false
let missingActionDiagnostic = ''
try { simulateStageBattle({ ...input, stage: fallbackStage, enemies: [fallbackEnemy], actionLogs: [{ waveIndex: 0, actions: [] }] }) } catch (error) {
  rejected = true
  missingActionDiagnostic = error instanceof Error ? error.message : String(error)
}
assert.ok(rejected, 'server must continue rejecting empty player action logs')
assert.ok(missingActionDiagnostic.includes('recordedActionCount') && missingActionDiagnostic.includes('eligiblePlayerActors'), 'missing-action failures must include safe replay-state diagnostics')
// Auto replay must honor the exact legal action/target captured by the live battle,
// rather than re-running AI and rejecting a different tie-break/RNG outcome.
const twoTargetStage = {
  ...stage,
  id: 'auto-target-replay-test',
  waves: [{ id: 'wave_auto', enemies: [
    { enemyId: 'weak-enemy', slot: 'front-0' },
    { enemyId: 'weak-enemy', slot: 'front-1' },
  ] }],
}
const recordedAuto = simulateStageBattle({
  ...input,
  stage: twoTargetStage,
  actionLogs: [{ waveIndex: 0, actions: [
    { actorUid: '0-front-0', action: 'attack', targetUid: '1-front-1', automated: true },
    { actorUid: '0-front-0', action: 'attack', targetUid: '1-front-0', automated: true },
  ] }],
})
assert.equal(recordedAuto.winner, 0, 'server replay must accept a recorded legal auto target even when AI tie-breaking would pick another target')
const staleAutoTarget = simulateStageBattle({
  ...input,
  stage: twoTargetStage,
  actionLogs: [{ waveIndex: 0, actions: [
    { actorUid: '0-front-0', action: 'attack', targetUid: '1-front-1', automated: true },
    { actorUid: '0-front-0', action: 'attack', targetUid: '1-front-1', automated: true },
  ] }],
})
assert.equal(staleAutoTarget.winner, 0, 'AUTO replay must recover when its recorded target is no longer selectable')
const aliveButIllegalAutoTarget = simulateStageBattle({
  ...input,
  stage: twoTargetStage,
  actionLogs: [{ waveIndex: 0, actions: [
    // A stale client target can still be alive but become illegal (for example,
    // a target-side/taunt state changed before the server replay reached this action).
    { actorUid: '0-front-0', action: 'attack', targetUid: '0-front-0', automated: true },
    { actorUid: '0-front-0', action: 'attack', targetUid: '1-front-1', automated: true },
  ] }],
})
const edgeAliveButIllegalAutoTarget = simulateEdgeStageBattle({
  ...input,
  stage: twoTargetStage,
  actionLogs: [{ waveIndex: 0, actions: [
    { actorUid: '0-front-0', action: 'attack', targetUid: '0-front-0', automated: true },
    { actorUid: '0-front-0', action: 'attack', targetUid: '1-front-1', automated: true },
  ] }],
})
assert.deepEqual(edgeAliveButIllegalAutoTarget, aliveButIllegalAutoTarget, 'Edge AUTO replay must recover a still-alive but illegal recorded target identically')
assert.equal(aliveButIllegalAutoTarget.winner, 0, 'AUTO replay must recover when a recorded target is alive but no longer selectable')
const staleAutoTargetFromToggleOff = simulateStageBattle({
  ...input,
  stage: twoTargetStage,
  actionLogs: [{ waveIndex: 0, actions: [
    { actorUid: '0-front-0', action: 'attack', targetUid: '1-front-1', automated: false },
    { actorUid: '0-front-0', action: 'attack', targetUid: '1-front-1', automated: false },
  ] }],
})
assert.equal(staleAutoTargetFromToggleOff.winner, 0, 'AUTO-first battle must recover stale targets even when AUTO was toggled off/on during the recorded run')

// Client action logs are authoritative for the order in which eligible
// player actors actually acted during a Gameplay V1 phase. Reconcile a valid
// alternate actor before beginTurn instead of rejecting the stage clear.
const secondPlayerClass = { ...playerClass, id: 'brown-class-2', characterId: 'brown-2', assetVariantId: 'brown-asset-2' }
const orderStage = {
  ...stage,
  id: 'player-actor-order-replay-test',
  waves: [{ id: 'wave_order', enemies: [{ enemyId: 'strong-enemy', slot: 'front-0' }] }],
}
const strongEnemy = { ...enemy, id: 'strong-enemy', stats: { ...enemy.stats, hp: 1000 } }
const reorderedTeam = [
  { classId: 'brown-class', characterId: 'brown', row: 'front', lane: 0 },
  { classId: 'brown-class-2', characterId: 'brown-2', row: 'front', lane: 1 },
]
const reorderedActions = [{ waveIndex: 0, actions: [
  { actorUid: '0-front-1', action: 'attack', targetUid: '1-front-0', automated: false },
  { actorUid: '0-front-0', action: 'attack', targetUid: '1-front-0', automated: false },
] }]
const reorderedInput = {
  ...input,
  stage: orderStage,
  enemies: [strongEnemy],
  classes: [playerClass, secondPlayerClass],
  team: reorderedTeam,
  characters: [{ character_id: 'brown', level: 1 }, { character_id: 'brown-2', level: 1 }],
  actionLogs: reorderedActions,
}
const reorderedResult = simulateStageBattle(reorderedInput)
const edgeReorderedResult = simulateEdgeStageBattle(reorderedInput)
assert.deepEqual(edgeReorderedResult, reorderedResult, 'Edge replay must match client when eligible player actor order differs')
assert.equal(reorderedResult.winner, 0, 'valid player actor order from the live log must not reject a stage clear')
assert.equal(reorderedResult.waves[0].actionsUsed, 2, 'reordered player actor replay must consume both recorded actions')
const mismatchProbe = {
  ...reorderedInput,
  actionLogs: [{ waveIndex: 0, actions: [
    // The first manual record names an actor who is not eligible in the
    // authoritative replay phase. Preserve the chosen action/target, but bind
    // it to the current eligible player actor instead of rejecting the result.
    { actorUid: '0-front-0', action: 'attack', targetUid: '1-front-0', automated: false },
    { actorUid: '0-front-0', action: 'attack', targetUid: '1-front-0', automated: false },
  ] }],
}
const mismatchResult = simulateStageBattle(mismatchProbe)
const edgeMismatchResult = simulateEdgeStageBattle(mismatchProbe)
assert.deepEqual(edgeMismatchResult, mismatchResult, 'Edge replay must reconcile stale manual actor UIDs identically')
assert.equal(mismatchResult.winner, 0, 'a valid manual action must not be rejected only because client/server actor order drifted')
assert.equal(mismatchResult.waves[0].actionsUsed, 2, 'manual actor reconciliation must consume both submitted actions')
const forgedActorProbe = {
  ...mismatchProbe,
  actionLogs: [{ waveIndex: 0, actions: [
    { actorUid: '1-front-0', action: 'attack', targetUid: '1-front-0', automated: false },
    { actorUid: '0-front-0', action: 'attack', targetUid: '1-front-0', automated: false },
  ] }],
}
let forgedActorRejected = false
try { simulateStageBattle(forgedActorProbe) } catch { forgedActorRejected = true }
assert.ok(forgedActorRejected, 'manual replay must reject an actor UID outside the player roster')

// A client/server catalog or gauge-state drift can leave a recorded manual
// skill unavailable to the authoritative replay. The server must not grant
// that skill or reject the entire result: resolve the tick with a legal,
// deterministic server-selected action instead.
const unavailableManualSkillProbe = {
  ...input,
  enemies: [{ ...enemy, stats: { ...enemy.stats, hp: 1, attack: 0 } }],
  stage: { ...stage, waves: [stage.waves[0]] },
  actionLogs: [{ waveIndex: 0, actions: [
    { actorUid: '0-front-0', action: 'skill1', targetUid: '1-front-0', automated: false },
  ] }],
}
const unavailableManualSkillResult = simulateStageBattle(unavailableManualSkillProbe)
const edgeUnavailableManualSkillResult = simulateEdgeStageBattle(unavailableManualSkillProbe)
assert.deepEqual(edgeUnavailableManualSkillResult, unavailableManualSkillResult, 'Edge replay must reconcile unavailable manual skills identically')
assert.equal(unavailableManualSkillResult.winner, 0, 'an unavailable manual skill must be reconciled without rejecting a completed win')
assert.equal(unavailableManualSkillResult.waves[0].actionsUsed, 1, 'manual skill fallback must consume exactly one legal action tick')

// Reproduce the live AUTO queue issue: the same actor is recorded twice even
// though the server has already marked it acted. The second tick must resolve
// for the remaining eligible actor, identically in the client and Edge replay.
const duplicateAutoActor = {
  ...reorderedInput,
  actionLogs: [{ waveIndex: 0, actions: [
    { actorUid: '0-front-1', action: 'attack', targetUid: '1-front-0', automated: true },
    { actorUid: '0-front-1', action: 'attack', targetUid: '1-front-0', automated: true },
  ] }],
}
const duplicateAutoResult = simulateStageBattle(duplicateAutoActor)
const edgeDuplicateAutoResult = simulateEdgeStageBattle(duplicateAutoActor)
assert.deepEqual(edgeDuplicateAutoResult, duplicateAutoResult, 'Edge replay must recover duplicate AUTO actor records identically')
assert.equal(duplicateAutoResult.winner, 0, 'a stale duplicate AUTO actor record must not reject a valid clear')
assert.equal(duplicateAutoResult.waves[0].actionsUsed, 2, 'recovered AUTO actor ticks must consume both submitted log entries')

const trailingAutoActions = simulateStageBattle({
  ...input,
  stage: twoTargetStage,
  actionLogs: [{ waveIndex: 0, actions: [
    { actorUid: '0-front-0', action: 'attack', targetUid: '1-front-1', automated: true },
    { actorUid: '0-front-0', action: 'attack', targetUid: '1-front-0', automated: true },
    // A final animation-frame AUTO tick may be recorded after the battle's
    // winning hit. This action is validated but must not invalidate the clear.
    { actorUid: '0-front-0', action: 'attack', targetUid: '1-front-0', automated: true },
  ] }],
})
const edgeTrailingAutoActions = simulateEdgeStageBattle({
  ...input,
  stage: twoTargetStage,
  actionLogs: [{ waveIndex: 0, actions: [
    { actorUid: '0-front-0', action: 'attack', targetUid: '1-front-1', automated: true },
    { actorUid: '0-front-0', action: 'attack', targetUid: '1-front-0', automated: true },
    { actorUid: '0-front-0', action: 'attack', targetUid: '1-front-0', automated: true },
  ] }],
})
assert.deepEqual(edgeTrailingAutoActions, trailingAutoActions, 'Edge replay must safely ignore validated trailing AUTO records after battle end')
assert.equal(trailingAutoActions.winner, 0, 'valid trailing AUTO records after the winning hit must not reject a stage clear')

const raidStage = { ...stage, id: 'guild-raid-test', waves: [stage.waves[0]] }
const raidWin = simulateStageBattle({ ...input, stage: raidStage, actionLogs: [logs[0]] })
const edgeRaidWin = simulateEdgeStageBattle({ ...input, stage: raidStage, actionLogs: [logs[0]] })
assert.deepEqual(edgeRaidWin, raidWin, 'Edge Function raid replay must match the client raid battle exactly')
if (raidWin.winner !== 0 || raidWin.waves.length !== 1) throw new Error('single-wave guild raid replay failed: ' + JSON.stringify(raidWin))
const equippedRaidInput = {
  ...highHpInput,
  stage: raidStage,
  actionLogs: [logs[0]],
  gearByCharacter: { brown: [testGear('christmas_snowman_hammer', 'hammer-raid')] },
}
const equippedRaidWin = simulateStageBattle(equippedRaidInput)
const edgeEquippedRaidWin = simulateEdgeStageBattle(equippedRaidInput)
assert.deepEqual(edgeEquippedRaidWin, equippedRaidWin, 'guild raid replay with equipped Christmas gear must match Edge server replay')
assert.ok(equippedRaidWin.damageDealt > raidWin.damageDealt, 'equipped Christmas gear must affect real guild raid damage')

const timeoutBoss = { ...enemy, stats: { ...enemy.stats, hp: 1_000_000_000, attack: 0 } }
const timeoutRaidInput = { ...input, stage: raidStage, enemies: [timeoutBoss], actionLogs: [{ waveIndex: 0, actions: [autoLogs[0].actions[0]] }], allowIncomplete: true }
const timeoutRaid = simulateStageBattle(timeoutRaidInput)
const edgeTimeoutRaid = simulateEdgeStageBattle(timeoutRaidInput)
assert.deepEqual(edgeTimeoutRaid, timeoutRaid, 'Edge timed-out raid replay must match client replay')
assert.equal(timeoutRaid.winner, 0, 'a server-authorized three-minute timeout must preserve the raid attempt')
assert.ok(timeoutRaid.damageDealt > 0, 'timed-out raid must retain damage dealt before timeout')

const emptyTimeoutInput = { ...timeoutRaidInput, actionLogs: [{ waveIndex: 0, actions: [] }] }
const emptyTimeoutRaid = simulateStageBattle(emptyTimeoutInput)
const edgeEmptyTimeoutRaid = simulateEdgeStageBattle(emptyTimeoutInput)
assert.deepEqual(edgeEmptyTimeoutRaid, emptyTimeoutRaid, 'Edge timed-out raid with no recorded player actions must match client replay')
assert.equal(emptyTimeoutRaid.winner, 0, 'a timed-out raid with no recorded actions must still close cleanly')
assert.equal(emptyTimeoutRaid.damageDealt, 0, 'a timed-out raid with no player actions must award zero damage')

const raidBoss = { ...enemy, id: 'raid-boss', stats: { ...enemy.stats, hp: 10000, attack: 2000 } }
const raidLoss = simulateStageBattle({
  ...input,
  stage: { ...raidStage, waves: [{ id: 'guild-boss', enemies: [{ enemyId: 'raid-boss', slot: 'front-0' }] }] },
  enemies: [raidBoss],
  actionLogs: [{ waveIndex: 0, actions: [{ actorUid: '0-front-0', action: 'attack', targetUid: '1-front-0', automated: false }] }],
})
if (raidLoss.winner !== 1) throw new Error('guild raid loss replay failed: ' + JSON.stringify(raidLoss))
assert.ok(raidLoss.damageDealt > 0, 'guild raid loss must preserve damage dealt before party wipe')

console.log('✓ server replay accepts valid manual and auto actions across multiple waves')
console.log('✓ single-wave guild raid win/loss is replayed server-side')
console.log('✓ server replay rejects forged targets and unowned characters')
console.log('✓ wave carry-over and deterministic replay verified')
await Promise.all([rm(simBundle.outfile, { force: true }), rm(edgeSimBundle.outfile, { force: true }), rm(battleBundle.outfile, { force: true })])
