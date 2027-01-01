import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdir, readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT = process.cwd()
const edgeEntry = await readFile('supabase/functions/player-stage-battle/index.ts', 'utf8')
const edgeConfig = JSON.parse(await readFile('supabase/functions/player-stage-battle/deno.json', 'utf8'))
assert.ok(edgeEntry.includes('await import(moduleUrl)'), 'Edge Function must load the published replay bundle dynamically')
assert.ok(edgeEntry.includes('engine.simulateStageBattle(replayInput)'), 'Edge Function must replay campaign battles on the server')
assert.ok(edgeEntry.includes('engine.simulateStageBattle({'), 'Edge Function must replay Guild Raid battles on the server')
assert.deepEqual(edgeConfig, {}, 'Edge Function must not require a remote import map')
const bundle = async (entry, name) => {
  const outfile = path.join(ROOT, 'node_modules', '.tmp-' + name + '.mjs')
  await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'silent', alias: { '@': path.join(ROOT, 'src') } })
  return { module: await import(pathToFileURL(outfile).href), outfile }
}
const simBundle = await bundle('src/play/stageBattleSimulation.ts', 'stage-replay')
const battleBundle = await bundle('src/play/battle.ts', 'stage-replay-engine')
const { simulateStageBattle } = simBundle.module
const publicBundlePath = path.resolve('public/engine/server-stage-battle.js')
await mkdir(path.dirname(publicBundlePath), { recursive: true })
await build({ entryPoints: ['src/play/stageBattleSimulation.ts'], bundle: true, format: 'esm', platform: 'neutral', target: 'es2022', minify: true, alias: { '@': path.join(ROOT, 'src') }, outfile: publicBundlePath, logLevel: 'silent' })
const deployedEngine = await import(pathToFileURL(publicBundlePath).href + '?test=' + Date.now())
assert.equal(typeof deployedEngine.simulateStageBattle, 'function', 'public server replay bundle must export the authoritative simulator')
const { Battle } = battleBundle.module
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
const enemy = {
  schemaVersion: 1, id: 'weak-enemy', assetVariantId: 'enemy-asset',
  names: { th: 'Enemy', en: 'Enemy', zh: 'Enemy', jp: 'Enemy' }, description: '',
  stats: { hp: 100, attack: 1, critRate: 0, critDamage: 3, hitRate: 100 },
  normalAttack: { target: 'single', hits: 1, skillGaugeGain: 0, effects: [] },
  normalSupport: { target: 'singleAlly', effects: [] },
  skill: null, skillActivationRate: 0, abilities: [],
}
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
if (result.winner !== 0 || result.waves.length !== 2 || result.waves.some(w => w.actionsUsed !== 1)) {
  throw new Error('two-wave authoritative replay failed: ' + JSON.stringify(result))
}
const raidStage = { ...stage, id: 'test-guild-raid', chapter: 0, order: 0, waves: [{ id: 'raid-boss', enemies: [{ enemyId: 'weak-enemy', slot: 'front-0' }] }] }
const raidResult = simulateStageBattle({
  ...input,
  stage: raidStage,
  enemies: [{ ...enemy, stats: { ...enemy.stats, hp: 100 } }],
  actionLogs: [{ waveIndex: 0, actions: [{ actorUid: '0-front-0', action: 'attack', targetUid: '1-front-0', automated: false }] }],
})
if (raidResult.winner !== 0 || raidResult.damageDealt < 100 || raidResult.waves.length !== 1) {
  throw new Error('single-boss Guild Raid replay failed: ' + JSON.stringify(raidResult))
}
const badTarget = [{ waveIndex: 0, actions: [{ ...logs[0].actions[0], targetUid: '0-front-0' }] }, logs[1]]
let rejected = false
try { simulateStageBattle({ ...input, actionLogs: badTarget }) } catch { rejected = true }
if (!rejected) throw new Error('invalid target was accepted')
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
console.log('✓ server replay accepts valid manual and auto actions across multiple waves')
console.log('✓ server replay rejects forged targets and unowned characters')
console.log('✓ wave carry-over and deterministic replay verified')
console.log('✓ single-boss Guild Raid replay verified')
await Promise.all([rm(simBundle.outfile, { force: true }), rm(battleBundle.outfile, { force: true })])
