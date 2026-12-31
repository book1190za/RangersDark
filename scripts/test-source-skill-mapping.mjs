import assert from 'node:assert/strict'
import { readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { IMPLEMENTED_EFFECT_TYPES, validateClass } from './gameplay-schema.mjs'

const cases = [
  ['jessica_guardian', 'hsk2032_jessica', [['damage',3000,undefined],['skillResDown',50,7]]],
  ['mha_bakugo_u1653e-ba', 'sk1653_ba', [['dispelBuffs',undefined,undefined],['skillResDown',40,3],['damage',4200,undefined]]],
  ['mha_bakugo_u1654e-ba', 'sk1653_ba', [['dispelBuffs',undefined,undefined],['skillResDown',40,3],['damage',4200,undefined]]],
  ['mha_bakugo_u1653h-ba', 'hsk1653_ba', [['skillHitUp',40,7],['skillEvadeUp',60,7],['regen',150,7]]],
  ['mha_bakugo_u1653u-ba', 'usk1653_ba', [['skillHitUp',30,10],['skillEvadeUp',40,10],['regen',120,10]]],
  ['mha_shigaraki_u1657e-sh', 'sk1657_sh', [['dispelBuffs',undefined,undefined],['evadeDown',30,5],['burn',300,5]]],
  ['mha_todoroki_u1655e-to', 'sk1655_to', [['critUp',30,7],['evadeUp',30,7]]],
  ['moon_blue', 'hsk1136_moon', [['burn',350,7],['critDown',50,7],['critDmgDown',50,7]]],
  ['u2034h-sally', 'hsk2034_sally', [['burn',300,6],['skillEvadeDown',50,6],['evadeDown',50,6]]],
]


const disabledCases = [
  ['mha_shigaraki_u1657h-sh', 'hsk1657_sh'],
  ['mha_shigaraki_u1657u-sh', 'usk1657_sh'],
]

for (const type of IMPLEMENTED_EFFECT_TYPES) {
  assert.ok(A.gameplayEffectToLegacy({ type, value: 25, duration: 3 }) !== null, type + ' must have a real battle-engine mapping')
}
assert.equal(A.gameplayEffectToLegacy({ type: 'speedDown', value: 40, duration: 3 }), null, 'turn-speed effect is not implemented in Gameplay V1')
assert.equal(A.gameplayEffectToLegacy({ type: 'speedUp', value: 40, duration: 3 }), null, 'turn-speed effect is not implemented in Gameplay V1')

for (const [id, sourceCode] of disabledCases) {
  const cls = JSON.parse(await readFile('data/game/classes/' + id + '.json', 'utf8'))
  assert.deepEqual(validateClass(cls, id), [], id + ' schema')
  assert.equal(cls.skillEnabled, false, id + ' speed effect is not implemented in turn-based phases')
  assert.equal(cls.skill.source?.code, sourceCode, id + ' original skill code')
  assert.deepEqual(cls.skill.effects, [], id + ' unsupported source effects must not be partially executed')
  assert.deepEqual(cls.normalSupport.effects, [], id + ' must not receive an invented second support action')
  assert.deepEqual(cls.abilities, [], id + ' must not receive unverified passive abilities')
}

for (const [id, sourceCode, expected] of cases) {
  const cls = JSON.parse(await readFile('data/game/classes/' + id + '.json', 'utf8'))
  assert.deepEqual(validateClass(cls, id), [], id + ' schema')
  assert.equal(cls.skillEnabled, true, id + ' source-supported skill must be enabled')
  assert.equal(cls.skill.source?.code, sourceCode, id + ' original skill code')
  assert.deepEqual(cls.normalSupport.effects, [], id + ' must not receive an invented second support action')
  assert.deepEqual(cls.abilities, [], id + ' must not receive unverified passive abilities')
}

const output = path.resolve('node_modules/.tmp-source-skill-mapping.mjs')
try {
  await build({ entryPoints: ['src/lib/gameplayAdapter.ts'], bundle: true, format: 'esm', platform: 'node', outfile: output, logLevel: 'silent', alias: { '@': path.resolve('src') } })
  const adapter = await import(pathToFileURL(output).href + '?v=' + Date.now())
  for (const [id, sourceCode, expected] of cases) {
    const cls = JSON.parse(await readFile('data/game/classes/' + id + '.json', 'utf8'))
    const legacy = adapter.gameplaySkillToLegacy(cls.skill)
    assert.deepEqual(legacy.effects.map(effect => [effect.type, effect.pct, effect.turns]), expected, id + ' runtime skill effects')
  }
} finally {
  await rm(output, { force: true })
}
console.log('✓ ' + cases.length + ' source-verified Rangers map original skill codes and effects into the battle engine')
console.log('✓ Shigaraki variants with unsupported speed effects remain safely gated')
console.log('✓ No invented normal-support actions or unverified passive abilities remain on these classes')
