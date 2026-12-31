import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT = process.cwd()
const outputDir = path.join(ROOT, 'node_modules', '.tmp-source-skill-battle')
const rules = {
  schemaVersion: 1, skillGaugeMax: 100, defaultNormalAttackGaugeGain: 5,
  defaultCritDamageMultiplier: 3, critRateMin: 0, critRateMax: 100,
  hitRateMin: 0, hitRateMax: 100, statFloor: 0, playerActsFirst: true,
  freeOrderWithinPhase: true, durationDecrementsAt: 'sidePhaseEnd',
  dotTicksAt: 'sidePhaseEnd', hotTicksAt: 'sidePhaseEnd',
  reflectCanCrit: false, reflectTriggersReflect: false, poisonCanKill: true,
  shieldAbsorbsPoison: true, shieldAbsorbsDeadlyPoison: true,
}
const cases = [
  ['jessica_guardian', 'enemy', ['skillResDown'], true],
  ['mha_bakugo_u1653e-ba', 'enemy', ['skillResDown'], true],
  ['mha_bakugo_u1654e-ba', 'enemy', ['skillResDown'], true],
  ['mha_bakugo_u1653h-ba', 'ally', ['skillHitUp', 'skillEvadeUp', 'regen'], false],
  ['mha_bakugo_u1653u-ba', 'ally', ['skillHitUp', 'skillEvadeUp', 'regen'], false],
  ['mha_shigaraki_u1657e-sh', 'enemy', ['evadeDown', 'burn'], false],
  ['mha_todoroki_u1655e-to', 'ally', ['critUp', 'evadeUp'], false],
  ['moon_blue', 'enemy', ['burn', 'critDown', 'critDmgDown'], false],
  ['u2034h-sally', 'enemy', ['burn', 'skillEvadeDown', 'evadeDown'], false],
]

try {
  await build({
    entryPoints: { battle: 'src/play/battle.ts', adapter: 'src/lib/gameplayAdapter.ts' },
    bundle: true, format: 'esm', platform: 'node', outdir: outputDir,
    logLevel: 'silent', alias: { '@': path.join(ROOT, 'src') },
  })
  const battlePath = path.join(outputDir, 'battle.js')
  const adapterPath = path.join(outputDir, 'adapter.js')
  const { Battle } = await import(pathToFileURL(battlePath).href + '?v=' + Date.now())
  const A = await import(pathToFileURL(adapterPath).href + '?v=' + Date.now())
  const enemyClass = {
    schemaVersion: 1, id: 'test_enemy', characterId: 'test_enemy', assetVariantId: 'test_enemy',
    role: '未分類', names: { zh: '敵人', en: 'Enemy', th: 'ศัตรู', jp: '敵' },
    stats: { hp: 100000000, attack: 1, critRate: 0, critDamage: 3, hitRate: 100 },
    normalAttack: { target: 'single', hits: 1, skillGaugeGain: 0 },
    normalSupport: { target: 'singleAlly', effects: [] },
    skill: { target: { side: 'enemy', count: 1, selector: 'manual' }, effects: [] },
    abilities: [], skillEnabled: false,
  }
  const setup = (id, cls) => ({
    rangerId: id, characterId: cls.characterId, classId: cls.id,
    assetVariantId: cls.assetVariantId, gameplayClass: cls, gameplayRules: rules,
    row: 'front', lane: 0,
    stats: {
      hp: cls.stats.hp, atk: cls.stats.attack, def: 0, spd: 100,
      crit: cls.stats.critRate, critDmg: cls.stats.critDamage * 100,
      evade: 0, hit: cls.stats.hitRate, skillEvade: 0,
      skillHit: cls.stats.hitRate, skillRes: 0, skillDmgRes: 0,
    },
    role: 'fighter',
    skills: { skill1: A.gameplaySkillToLegacy(cls.skill), skill2: A.gameplayNormalSupportToLegacy(cls.normalSupport) },
    passives: [],
  })

  for (const [id, side, expectedStatuses, expectsDirectDamage] of cases) {
    const cls = JSON.parse(await readFile('data/game/classes/' + id + '.json', 'utf8'))
    assert.equal(cls.skillEnabled, true, id + ': source skill must be enabled')
    const battle = new Battle([[setup(id, cls)], [setup('enemy_' + id, enemyClass)]], 123)
    const actor = battle.units.find(unit => unit.team === 0)
    const enemy = battle.units.find(unit => unit.team === 1)
    battle.gameplayGauge[0] = 100
    assert.equal(battle.canUse(actor, 'skill1'), true, id + ': source skill should be available at full gauge')
    battle.commitAction(actor, 'skill1')
    const target = side === 'ally' ? actor : enemy
    const hpBefore = target.hp
    const result = battle.resolveAction(actor, 'skill1', target)
    assert.ok(result.outcomes.length > 0, id + ': skill should resolve at least one target')
    const actualStatuses = target.statuses.map(status => status.type)
    for (const status of expectedStatuses) assert.ok(actualStatuses.includes(status), id + ': expected applied status ' + status + ', got ' + actualStatuses.join(','))
    if (expectsDirectDamage) assert.ok(enemy.hp < enemy.maxHp, id + ': source damage effect should reduce enemy HP')
    if (side === 'ally') assert.ok(target.hp <= hpBefore, id + ': ally-target skill should resolve without damaging the ally')
  }

  const resistanceClass = JSON.parse(await readFile('data/game/classes/jessica_guardian.json', 'utf8'))
  const resistanceBattle = new Battle([[setup('resistance_actor', resistanceClass)], [setup('resistance_target', enemyClass)]], 456)
  const resistanceActor = resistanceBattle.units.find(unit => unit.team === 0)
  const resistanceTarget = resistanceBattle.units.find(unit => unit.team === 1)
  resistanceTarget.skillRes = 50
  assert.equal(resistanceBattle.resistChance(resistanceTarget), 50, 'Gameplay V1 must honor source skill resistance')
  resistanceBattle.addStatus(resistanceTarget, 'skillResDown', 40, 3, undefined, resistanceActor)
  assert.equal(resistanceBattle.resistChance(resistanceTarget), 10, 'skillResDown must lower real status resistance')

  const unsupportedClass = {
    ...enemyClass,
    id: 'unsupported_effect_test',
    skillEnabled: true,
    skill: { target: { side: 'enemy', count: 1, selector: 'manual' }, effects: [
      { type: 'damage', value: 100 },
      { type: 'skillGaugeGainModifier', value: 25 },
    ] },
    normalSupport: { target: 'singleAlly', effects: [{ type: 'skillGaugeGainModifier', value: 25 }] },
  }
  const unsupportedBattle = new Battle([[setup('unsupported', unsupportedClass)], [setup('unsupported_enemy', enemyClass)]], 456)
  const unsupportedActor = unsupportedBattle.units.find(unit => unit.team === 0)
  unsupportedBattle.gameplayGauge[0] = 100
  assert.equal(unsupportedBattle.canUse(unsupportedActor, 'skill1'), false, 'partially mapped source skill must be blocked')
  assert.equal(unsupportedBattle.canUse(unsupportedActor, 'skill2'), false, 'partially mapped support action must be blocked')

  const emptySkillClass = { ...unsupportedClass, id: 'empty_skill_test', skill: { target: { side: 'enemy', count: 1, selector: 'manual' }, effects: [] } }
  const emptySkillBattle = new Battle([[setup('empty_skill', emptySkillClass)], [setup('empty_enemy', enemyClass)]], 789)
  assert.equal(emptySkillBattle.canUse(emptySkillBattle.units.find(unit => unit.team === 0), 'skill1'), false, 'empty source skill must be blocked')
  console.log('✓ 9 source-verified Ranger skills resolve through the real battle engine')
  console.log('✓ Source buffs, debuffs, damage-over-time and healing statuses are applied to the intended side')
  console.log('✓ Skill resistance down changes real Gameplay V1 resistance calculations')
} finally {
  await rm(outputDir, { force: true, recursive: true })
}
