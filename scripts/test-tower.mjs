import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { readFile, readdir, rm } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const root = process.cwd()
const temp = path.join(root, 'node_modules', '.tower-test.mjs')
const simTemp = path.join(root, 'node_modules', '.tower-sim-test.mjs')
const edgeSimTemp = path.join(root, 'node_modules', '.tower-edge-sim-test.mjs')
await Promise.all([
  build({ entryPoints: ['src/play/towerCatalog.ts'], bundle: true, format: 'esm', platform: 'node', target: 'es2022', outfile: temp, logLevel: 'silent', alias: { '@': path.join(root, 'src') } }),
  build({ entryPoints: ['src/play/stageBattleSimulation.ts'], bundle: true, format: 'esm', platform: 'node', target: 'es2022', outfile: simTemp, logLevel: 'silent', alias: { '@': path.join(root, 'src') } }),
  build({ entryPoints: ['supabase/functions/player-stage-battle/stageBattleSimulation.ts'], bundle: true, format: 'esm', platform: 'node', target: 'es2022', outfile: edgeSimTemp, logLevel: 'silent', alias: { '@': path.join(root, 'src') } }),
])
try {
  const { buildTowerFloor, towerRewardForFloor, TOWER_ZONES } = await import(pathToFileURL(temp).href + '?v=' + Date.now())
  const { simulateStageBattle } = await import(pathToFileURL(simTemp).href + '?v=' + Date.now())
  const { simulateStageBattle: simulateEdgeStageBattle } = await import(pathToFileURL(edgeSimTemp).href + '?v=' + Date.now())
  const enemyDir = path.join(root, 'data/game/enemies')
  const files = (await readdir(enemyDir)).filter(file => /^ch\d{2}_.*\.json$/.test(file))
  const enemies = await Promise.all(files.map(async file => JSON.parse(await readFile(path.join(enemyDir, file), 'utf8'))))
  assert.equal(TOWER_ZONES.length, 10, 'tower must contain exactly ten zones')
  for (let zone = 1; zone <= 10; zone++) await readFile('public/maps/chapter_' + String(zone).padStart(2, '0') + '.svg', 'utf8')
  assert.equal(enemies.length, 80, 'tower encounter catalog must use the complete 80-monster asset set')
  for (let zone = 1; zone <= 10; zone++) {
    const boss = enemies.find(enemy => enemy.id === 'ch' + String(zone).padStart(2, '0') + '_boss_final')
    assert.ok(boss, 'every zone must have a final boss')
    assert.equal(TOWER_ZONES[zone - 1].boss, boss.names.th, 'zone boss label must match the actual monster shown in battle')
  }
  const enemyOnlyAssets = new Set(JSON.parse(await readFile('data/game/stage-enemy-assets.json', 'utf8')))
  for (const assetId of enemyOnlyAssets) {
    const asset = JSON.parse(await readFile('public/rangers/' + assetId + '/ranger.json', 'utf8'))
    assert.equal(asset.id, assetId, 'enemy asset identity must match its manifest ID')
    assert.equal(asset.enemyOnly, true, 'every tower monster must use a dedicated enemy-only animation asset')
    assert.equal(asset.approved, false, 'enemy-only assets must never be approved as playable Rangers')
  }
  const floors = []
  for (let floor = 1; floor <= 100; floor++) {
    const built = buildTowerFloor(floor, enemies)
    assert.equal(built.stage.id, 'tower-' + floor)
    assert.equal(built.stage.mapImage, '/maps/chapter_' + String(Math.ceil(floor / 10)).padStart(2, '0') + '.svg')
    assert.ok(built.stage.waves.length >= 1 && built.stage.waves.length <= 3)
    assert.ok(built.stage.waves.every(wave => wave.enemies.length >= 1 && wave.enemies.length <= 5))
    for (const row of built.stage.waves.flatMap(wave => wave.enemies)) {
      const enemy = built.enemies.find(item => item.id === row.enemyId)
      assert.ok(enemy, 'every floor enemy must resolve: ' + row.enemyId)
      assert.ok(enemyOnlyAssets.has(enemy.assetVariantId), 'tower may only use dedicated enemy-only assets: ' + enemy.assetVariantId)
    }
    const reward = towerRewardForFloor(floor)
    assert.equal(reward.gold, 150 + floor * 35)
    assert.equal(reward.accountExp, 80 + floor * 15)
    assert.equal(reward.heroExpEach, 120)
    assert.equal(reward.bossFloor, floor % 10 === 0)
    assert.equal(reward.finalFloor, floor === 100)
    assert.ok(reward.gems >= 0 && reward.itemQuantity >= 1)
    floors.push(built.stage.id)
  }
  assert.equal(new Set(floors).size, 100, 'all tower floor IDs must be unique')
  assert.equal(towerRewardForFloor(100).gems, 300, 'final floor must grant the designed 300 gems')
  assert.equal(towerRewardForFloor(10).bossFloor, true)
  assert.equal(towerRewardForFloor(9).bossFloor, false)

  const rules = {
    schemaVersion: 1, skillGaugeMax: 100, defaultNormalAttackGaugeGain: 5, defaultCritDamageMultiplier: 3,
    critRateMin: 0, critRateMax: 100, hitRateMin: 0, hitRateMax: 100, statFloor: 0,
    playerActsFirst: true, freeOrderWithinPhase: true, durationDecrementsAt: 'sidePhaseEnd',
    dotTicksAt: 'sidePhaseEnd', hotTicksAt: 'sidePhaseEnd', reflectCanCrit: false,
    reflectTriggersReflect: false, poisonCanKill: true, shieldAbsorbsPoison: true, shieldAbsorbsDeadlyPoison: true,
  }
  const playerClass = {
    schemaVersion: 1, id: 'tower-test-class', characterId: 'tower-test-character', assetVariantId: 'tower-test-asset', role: 'fighter',
    names: { th: 'Tower Test Ranger', en: 'Tower Test Ranger', zh: 'Tower Test Ranger', jp: 'Tower Test Ranger' },
    stats: { hp: 1000000000, attack: 1000000000, critRate: 0, critDamage: 3, hitRate: 100 },
    normalAttack: { target: 'single', hits: 1, skillGaugeGain: 5, effects: [] },
    normalSupport: { target: 'singleAlly', effects: [] },
    skill: { name: 'Tower Test Skill', description: '', icon: '', target: { side: 'enemy', count: 1, selector: 'lowestHp' }, effects: [{ type: 'damage', value: 100 }] },
    abilities: [],
  }
  const classes = Array.from({ length: 4 }, (_, i) => ({
    ...playerClass, id: 'tower-test-class-' + i, characterId: 'tower-test-character-' + i, assetVariantId: 'tower-test-asset-' + i,
  }))
  const team = [
    { classId: classes[0].id, characterId: classes[0].characterId, row: 'front', lane: 0 },
    { classId: classes[1].id, characterId: classes[1].characterId, row: 'front', lane: 1 },
    { classId: classes[2].id, characterId: classes[2].characterId, row: 'back', lane: 0 },
    { classId: classes[3].id, characterId: classes[3].characterId, row: 'back', lane: 1 },
  ]
  const characters = team.map(slot => ({ character_id: slot.characterId, level: 1, exp: 0 }))
  const playerActors = ['0-front-0', '0-front-1', '0-back-0', '0-back-1']
  for (let floor = 1; floor <= 100; floor++) {
    const built = buildTowerFloor(floor, enemies)
    const actionLogs = built.stage.waves.map((wave, waveIndex) => ({
      waveIndex,
      actions: wave.enemies.map((entry, i) => ({
        actorUid: playerActors[i], action: 'attack', targetUid: '1-' + entry.slot, automated: false,
      })),
    }))
    const input = {
      stage: built.stage, enemies: built.enemies, classes, rules, team, characters,
      actionLogs, seed: 100000 + floor, skillResByAsset: {}, gearByCharacter: {},
    }
    const clientResult = simulateStageBattle(input)
    const edgeResult = simulateEdgeStageBattle(input)
    assert.deepEqual(edgeResult, clientResult, 'client and Edge tower replay must match on floor ' + floor)
    assert.equal(clientResult.winner, 0, 'a valid four-Ranger team must clear the regression battle on floor ' + floor)
    assert.equal(clientResult.waves.length, built.stage.waves.length, 'all tower waves must complete on floor ' + floor)
  }
  console.log('Tower battle replay parity passed for all 100 floors using four Rangers and enemy-only assets.')
} finally {
  await Promise.all([rm(temp, { force: true }), rm(simTemp, { force: true }), rm(edgeSimTemp, { force: true })])
}

const migration = await readFile('supabase/migrations/20270102065000_permanent_100_floor_tower.sql', 'utf8')
const edge = await readFile('supabase/functions/player-stage-battle/index.ts', 'utf8')
const play = await readFile('src/play/PlayMode.tsx', 'utf8')
const ui = await readFile('src/play/TowerPage.tsx', 'utf8')
assert.ok(migration.includes('primary key (user_id, floor_no)'), 'a player can only clear a floor once')
assert.ok(migration.includes('p_floor_no <> v_highest + 1'), 'server must only unlock the next uncleared floor')
assert.ok(migration.includes('ชั้นนี้ผ่านแล้ว ไม่สามารถเล่นซ้ำได้'), 'server must reject replaying a cleared floor')
assert.ok(migration.includes("expires_at <= now()"), 'expired challenges must be closed using server time')
assert.ok(migration.includes("now() + interval '60 minutes'"), 'tower challenge expiry must be server generated')
assert.ok(!/truncate\\s+table\\s+public\.player_tower_clears/i.test(migration), 'tower progression must never be reset by this migration')
assert.ok(edge.includes('function towerStageForFloor') && edge.includes('engine.simulateStageBattle({'), 'tower battles must use authoritative server replay')
assert.ok(edge.includes('player_tower_start') && edge.includes('player_tower_finish') && edge.includes('player_tower_fail'), 'tower lifecycle must be server owned')
assert.ok(edge.includes('tower_sync') && edge.includes('tower_finish'), 'tower progress and results must be served by the Edge Function')
assert.ok(play.includes('startPlayerTowerBattle') && play.includes('finishPlayerTowerBattle') && play.includes('failPlayerTowerBattle'), 'tower must use the same real battle flow and server result verification')
assert.ok(play.includes('isGuildRaid || isTower || stageComplete'), 'tower must not auto-advance into campaign stages')
assert.ok(ui.includes('ชั้นที่ผ่านแล้วจะถูกล็อกถาวร') && ui.includes('ไม่มีรีเซ็ต'), 'tower UI must communicate permanent progression')
console.log('Permanent 100-floor tower tests passed: 100 floors, monster-only encounters, reward curve, progression locks, server-time challenge expiry, and battle integration.')
