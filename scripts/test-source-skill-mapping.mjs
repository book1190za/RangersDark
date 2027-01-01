import assert from 'node:assert/strict'
import { readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { IMPLEMENTED_EFFECT_TYPES, validateClass } from './gameplay-schema.mjs'

const cases = [
  ['jessica_guardian', 'hsk2032_jessica', [['damage',3000,undefined],['skillResDown',50,7]]],
  ['moon_blue', 'hsk1136_moon', [['burn',350,7],['critDown',50,7],['critDmgDown',50,7]]],
  ['u2034h-sally', 'hsk2034_sally', [['burn',300,6],['skillEvadeDown',50,6],['evadeDown',50,6]]],
]

const output = path.resolve('node_modules/.tmp-source-skill-mapping.mjs')
try {
  await build({ entryPoints: ['src/lib/gameplayAdapter.ts'], bundle: true, format: 'esm', platform: 'node', outfile: output, logLevel: 'silent', alias: { '@': path.resolve('src') } })
  const A = await import(pathToFileURL(output).href + '?v=' + Date.now())
  for (const type of IMPLEMENTED_EFFECT_TYPES) {
    assert.ok(A.gameplayEffectToLegacy({ type, value: 25, duration: 3 }) !== null, type + ' must have a real battle-engine mapping')
  }
  assert.notEqual(A.gameplayEffectToLegacy({ type: 'speedDown', value: 40, duration: 3 }), null, 'turn-speed down must map to a real turn-order status')
  assert.notEqual(A.gameplayEffectToLegacy({ type: 'speedUp', value: 40, duration: 3 }), null, 'turn-speed up must map to a real turn-order status')

  for (const [id, sourceCode, expected] of cases) {
    const cls = JSON.parse(await readFile('data/game/classes/' + id + '.json', 'utf8'))
    assert.deepEqual(validateClass(cls, id), [], id + ' schema')
    assert.equal(cls.skillEnabled, true, id + ' source-supported skill must be enabled')
    assert.equal(cls.skill.source?.code, sourceCode, id + ' original skill code')
    assert.deepEqual(cls.normalSupport.effects, [], id + ' must not receive an invented second support action')
    assert.deepEqual(cls.abilities, [], id + ' must not receive unverified passive abilities')
    const legacy = A.gameplaySkillToLegacy(cls.skill)
    assert.deepEqual(legacy.effects.map(effect => [effect.type, effect.pct, effect.turns]), expected, id + ' runtime skill effects')
  }
} finally {
  await rm(output, { force: true })
}
console.log('✓ Core LINE Rangers retain their source skill codes and mapped effects')
console.log('✓ Speed-up and speed-down are implemented as real turn-order statuses')
