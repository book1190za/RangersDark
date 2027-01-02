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

try {
  const mhaManifest = JSON.parse(await readFile('public/mha-collab/gameplay-manifest.json', 'utf8'))
  const normalManifest = JSON.parse(await readFile('public/ranger-catalog/regular-playable.json', 'utf8'))
  const mikuManifest = await readFile('public/miku-collab/gameplay-manifest.json', 'utf8').then(JSON.parse).catch(() => null)
  const mikuClasses = mikuManifest?.playableClasses?.map(row => row.classId) ?? []
  const playableIds = [
    'brown_test', 'cony', 'james',
    'jessica_guardian', 'moon_blue', 'u2034h-sally',
    ...normalManifest.characters.map(row => row.classId),
    ...mhaManifest.playableClasses.map(row => row.classId),
    ...mikuClasses,
  ]
  assert.equal(new Set(playableIds).size, 37 + mikuClasses.length, 'the complete authored roster should include all imported collaboration classes')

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

  for (const id of playableIds) {
    const cls = JSON.parse(await readFile('data/game/classes/' + id + '.json', 'utf8'))
    assert.equal(cls.skillEnabled, true, id + ': every available playable class must have its signature skill enabled')
    assert.ok(cls.skill.effects.length > 0 && A.gameplayEffectsSupported(cls.skill.effects), id + ': every signature effect must be implemented')
    const battle = new Battle([[setup(id, cls)], [setup('enemy_' + id, enemyClass)]], 123)
    const actor = battle.units.find(unit => unit.team === 0)
    const enemy = battle.units.find(unit => unit.team === 1)
    battle.gameplayGauge[0] = 100
    assert.equal(battle.canUse(actor, 'skill1'), true, id + ': skill should be available at full gauge')
    battle.commitAction(actor, 'skill1')
    const target = cls.skill.target.side === 'ally' ? actor : enemy
    const hpBefore = target.hp
    const result = battle.resolveAction(actor, 'skill1', target)
    assert.ok(result.outcomes.length > 0, id + ': skill should resolve in the real battle engine')
    if (cls.skill.target.side === 'ally') assert.ok(target.hp >= hpBefore, id + ': ally skills must not damage their own target')
    else assert.ok(enemy.hp < enemy.maxHp || enemy.statuses.length > 0, id + ': enemy skill must apply damage or a real status')
  }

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
  console.log('✓ All ' + playableIds.length + ' available playable classes resolve their signature skills through the real battle engine')
  console.log('✓ Starter, core, normal-gacha, all 23 MHA variants and any imported Miku variants have working battle effects')
  console.log('✓ Partially mapped and empty skills remain safely blocked')
} finally {
  await rm(outputDir, { force: true, recursive: true })
}
