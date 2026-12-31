import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'

const files = (await readdir('data/game/classes')).filter(file => file.endsWith('.json'))
const disabled = []
for (const file of files) {
  const cls = JSON.parse(await readFile('data/game/classes/' + file, 'utf8'))
  if (cls.skillEnabled === false || !cls.skill.source?.code) {
    assert.equal(cls.skillEnabled, false, file + ': a class without a verified, supported source skill must be disabled')
    assert.deepEqual(cls.skill.effects, [], file + ': disabled skill must not retain invented combat effects')
    assert.deepEqual(cls.normalSupport.effects, [], file + ': disabled class must not retain invented support actions')
    assert.deepEqual(cls.abilities, [], file + ': unverified passives must not remain active')
    disabled.push(file)
  }
}
assert.ok(disabled.length >= 7, 'expected the currently unverified classes to remain safely disabled')
console.log('✓ ' + disabled.length + ' classes with unverified/unsupported source skills are safely disabled with no invented effects')
