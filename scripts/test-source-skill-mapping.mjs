import assert from 'node:assert/strict'
import { readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { validateClass } from './gameplay-schema.mjs'

const file = 'data/game/classes/jessica_guardian.json'
const cls = JSON.parse(await readFile(file, 'utf8'))
assert.deepEqual(validateClass(cls, 'jessica_guardian'), [])
assert.equal(cls.assetVariantId, 'u2032h-jessica')
assert.equal(cls.skill.source?.code, 'hsk2032_jessica')
assert.equal(cls.skill.name, 'Call in Leonard!')
assert.equal(cls.skill.source?.name?.th, 'เรียกลีโอนาร์ด!')
assert.equal(cls.skill.source?.cooldownSec, 9)
assert.equal(cls.skill.source?.probability, 0.25)
assert.deepEqual(cls.skill.effects, [
  { type: 'damage', value: 3000, hits: 1 },
  { type: 'skillResDown', value: 50, duration: 7 },
])
assert.deepEqual(cls.normalSupport.effects, [], 'no invented second support action')
assert.deepEqual(cls.abilities, [], 'no unverified passive ability')

const output = path.resolve('node_modules/.tmp-source-skill-mapping.mjs')
try {
  await build({ entryPoints: ['src/lib/gameplayAdapter.ts'], bundle: true, format: 'esm', platform: 'node', outfile: output, logLevel: 'silent', alias: { '@': path.resolve('src') } })
  const adapter = await import(pathToFileURL(output).href + '?v=' + Date.now())
  const legacy = adapter.gameplaySkillToLegacy(cls.skill)
  assert.deepEqual(legacy.effects.map(effect => [effect.type, effect.pct, effect.turns]), [
    ['damage', 3000, 1],
    ['skillResDown', 50, 7],
  ])
} finally {
  await rm(output, { force: true })
}
console.log('✓ Jessica uses original Hyper Skill hsk2032_jessica: 3000% area damage + 50% Skill Resistance reduction for 7 seconds')
console.log('✓ Source skill mechanics map into the battle engine without invented support/passive actions')
