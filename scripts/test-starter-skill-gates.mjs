import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const expected = {
  brown_test: 'hsk1134_brown',
  cony: 'hsk1137_cony',
  james: 'hsk1138_james',
}

for (const [id, sourceCode] of Object.entries(expected)) {
  const cls = JSON.parse(await readFile('data/game/classes/' + id + '.json', 'utf8'))
  assert.equal(cls.skillEnabled, false, id + ': unsupported source skill must remain gated')
  assert.equal(cls.skill?.source?.code, sourceCode, id + ': original source skill metadata must be retained')
  assert.deepEqual(cls.skill.effects, [], id + ': no invented Skill 1 effects')
  assert.deepEqual(cls.normalSupport.effects, [], id + ': no invented second support action')
  assert.deepEqual(cls.abilities, [], id + ': no unverified passive abilities')
}
console.log('✓ Brown, Cony and James retain their original skill references without fabricated combat effects')
console.log('✓ Unsupported skills remain gated while the characters stay in the playable roster')
