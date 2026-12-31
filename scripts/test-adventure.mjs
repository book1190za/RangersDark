import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { STAGE_ENEMY_ASSET_IDS, validateEnemy, validateStage } from './adventure-schema.mjs'

const root = path.resolve(process.cwd())
const enemiesDir = path.join(root, 'data', 'game', 'enemies')
const stagesDir = path.join(root, 'data', 'game', 'stages')
const classesDir = path.join(root, 'data', 'game', 'classes')
const rangerDir = path.join(root, 'public', 'rangers')

async function docs(dir) {
  const names = (await fs.readdir(dir)).filter(name => name.endsWith('.json')).sort()
  return Promise.all(names.map(async name => JSON.parse(await fs.readFile(path.join(dir, name), 'utf8'))))
}

const enemies = await docs(enemiesDir)
const stages = await docs(stagesDir)
const classes = await docs(classesDir)
const nonPlayerClassIds = new Set(['baal', 'bomby', 'della', 'jane', 'nut', 'paul', 'thor'])
const playerAssetIds = new Set(classes.filter(c => !nonPlayerClassIds.has(c.id) && !nonPlayerClassIds.has(c.characterId)).map(c => c.assetVariantId).filter(Boolean))
assert.ok(enemies.length > 0, 'expected at least one enemy')
assert.equal(STAGE_ENEMY_ASSET_IDS.length, 80, 'campaign must have 80 dedicated enemy assets')
assert.equal(new Set(STAGE_ENEMY_ASSET_IDS).size, 80, 'enemy asset manifest must be 80 unique models')
assert.equal(stages.length, 100, 'campaign must contain exactly 100 stages')
assert.ok(stages.length > 0, 'expected at least one stage')
assert.deepEqual([...new Set(stages.map(s => s.chapter))].sort((a,b)=>a-b), [1,2,3,4,5,6,7,8,9,10], 'campaign must contain 10 chapters')
const campaignEnemyAssets = new Set(enemies.filter(enemy => /^ch\d{2}_/.test(enemy.id)).map(enemy => enemy.assetVariantId))
assert.equal(campaignEnemyAssets.size, 80, 'campaign enemy definitions must use 80 unique monster assets')
assert.deepEqual([...campaignEnemyAssets].sort(), [...STAGE_ENEMY_ASSET_IDS].sort(), 'all 80 imported monster assets must be used by the campaign')

for (let chapter = 1; chapter <= 10; chapter++) {
  const rows = stages.filter(s => s.chapter === chapter).sort((a,b)=>a.order-b.order)
  assert.equal(rows.length, 10, 'chapter ' + chapter + ' must contain 10 stages')
  assert.deepEqual(rows.map(s=>s.order), [1,2,3,4,5,6,7,8,9,10], 'chapter ' + chapter + ' stage order must be complete')
  for (const stage of rows) {
    assert.ok(stage.waves.length >= 1 && stage.waves.length <= 3, stage.id + ' must have 1–3 waves')
    if (stage.order === 5) assert.ok(stage.waves.at(-1).enemies.some(row=>row.enemyId.endsWith('_boss_mid')), stage.id + ' must end with its chapter guardian')
    if (stage.order === 10) assert.ok(stage.waves.at(-1).enemies.some(row=>row.enemyId.endsWith('_boss_final')), stage.id + ' must end with its chapter final boss')
  }
}

for (const enemy of enemies) {
  assert.deepEqual(validateEnemy(enemy, enemy.id), [], 'invalid enemy ' + enemy.id)
  assert.ok(STAGE_ENEMY_ASSET_IDS.includes(enemy.assetVariantId), enemy.id + ' must use dedicated monster art')
  assert.ok(!playerAssetIds.has(enemy.assetVariantId), enemy.id + ' must never reuse a playable Ranger asset')
  assert.ok(enemy.normalAttack, enemy.id + ' must have normalAttack')
  assert.ok(Array.isArray(enemy.abilities), enemy.id + ' abilities must be an array')
}

const uniqueMonsterThumbs = new Set()
for (const assetId of STAGE_ENEMY_ASSET_IDS) {
  const cfg = JSON.parse(await fs.readFile(path.join(rangerDir, assetId, 'ranger.json'), 'utf8'))
  assert.equal(cfg.enemyOnly, true, assetId + ' must be explicitly enemy-only')
  assert.equal(cfg.approved, false, assetId + ' must not be approved as a playable Ranger')
  const thumbHash = createHash('sha256').update(await fs.readFile(path.join(rangerDir, assetId, 'thumb.png'))).digest('hex')
  assert.ok(!uniqueMonsterThumbs.has(thumbHash), assetId + ' duplicates another monster thumbnail')
  uniqueMonsterThumbs.add(thumbHash)
  for (const file of ['body.sam', 'body.png', 'body.plist', 'thumb.png']) await fs.access(path.join(rangerDir, assetId, file))
}
for (let chapter = 1; chapter <= 10; chapter++) {
  const rows = enemies.filter(enemy => enemy.id.startsWith('ch' + String(chapter).padStart(2, '0') + '_'))
  assert.equal(rows.length, 8, 'chapter ' + chapter + ' must define 8 enemy archetypes')
  assert.equal(new Set(rows.map(enemy => enemy.assetVariantId)).size, 8, 'chapter ' + chapter + ' must use 8 visually distinct monster assets')
}

const enemyIds = new Set(enemies.map(enemy => enemy.id))
for (const stage of stages) {
  assert.deepEqual(validateStage(stage, stage.id), [], 'invalid stage ' + stage.id)
  assert.ok(stage.waves.length > 0, stage.id + ' must have waves')
  for (const wave of stage.waves) {
    assert.ok(wave.enemies.length > 0, stage.id + '/' + wave.id + ' must not be empty')
    for (const row of wave.enemies) assert.ok(enemyIds.has(row.enemyId), 'unknown enemy ' + row.enemyId)
  }
}

// Feature coverage uses synthetic fixtures so admin-authored content may change freely.
const syntheticEnemy = {
  schemaVersion: 1,
  id: 'test_enemy',
  names: { zh: '測試敵人', en: '', th: '', jp: '' },
  description: '',
  assetVariantId: 'u91003-bomby',
  stats: { hp: 100, attack: 10, critRate: 0, critDamage: 3, hitRate: 100 },
  normalAttack: {
    target: 'random',
    hits: 1,
    animation: 'attack',
    skillGaugeGain: 0,
    chargeTurns: 2,
    effects: [{ type: 'attackDown', value: 10, duration: 1 }],
  },
  normalSupport: { target: 'singleAlly', animation: 'skill2', effects: [] },
  skill: null,
  skillActivationRate: 20,
  abilities: [],
}
assert.deepEqual(validateEnemy(syntheticEnemy, syntheticEnemy.id), [])
assert.equal(syntheticEnemy.skill, null, 'enemy skill must be optional')
assert.equal(
  syntheticEnemy.normalAttack.effects[0].type,
  'attackDown',
  'enemy normal attack extra effects must be supported',
)
assert.equal(syntheticEnemy.normalAttack.chargeTurns, 2, 'enemy normal attack charge turns must be supported')
for (const target of ['random', 'lowestHp', 'highestHp', 'all']) {
  assert.deepEqual(validateEnemy({ ...syntheticEnemy, normalAttack: { ...syntheticEnemy.normalAttack, target } }, syntheticEnemy.id), [], 'enemy normal attack target must validate: ' + target)
}
assert.ok(validateEnemy({ ...syntheticEnemy, normalAttack: { ...syntheticEnemy.normalAttack, target: 'single' } }, syntheticEnemy.id).some(e => e.includes('normalAttack.target')), 'legacy enemy single target must be rejected')
const chargedSkillEnemy = {
  ...syntheticEnemy,
  skill: {
    name: '蓄力攻擊',
    description: '',
    icon: '',
    animation: 'skill1',
    chargeTurns: 3,
    target: { side: 'enemy', count: 1, selector: 'random' },
    effects: [{ type: 'damage', value: 200, hits: 1 }],
  },
}
assert.deepEqual(validateEnemy(chargedSkillEnemy, chargedSkillEnemy.id), [], 'enemy offensive skill charge turns must validate')
assert.ok(validateEnemy({ ...syntheticEnemy, normalAttack: { ...syntheticEnemy.normalAttack, chargeTurns: -1 } }, syntheticEnemy.id).some(e => e.includes('chargeTurns')), 'negative charge turns must be rejected')

const syntheticStage = {
  schemaVersion: 1,
  id: 'test_stage',
  chapter: 1,
  order: 1,
  names: { zh: '測試關卡', en: '', th: '', jp: '' },
  description: '',
  mapImage: '/maps/map1_full.jpg',
  waves: [
    { id: 'wave_1', name: '第一波', enemies: [{ enemyId: 'test_enemy', slot: 'front-0' }] },
    { id: 'wave_2', name: '第二波', enemies: [{ enemyId: 'test_enemy', slot: 'front-1' }] },
  ],
}
assert.deepEqual(validateStage(syntheticStage, syntheticStage.id), [])
assert.equal(syntheticStage.waves.length, 2, 'multi-wave stages must be supported')

console.log('Adventure data tests passed:', enemies.length, 'enemies,', stages.length, 'stages')
