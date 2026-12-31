import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { validateClass } from './gameplay-schema.mjs'

const manifest = JSON.parse(await readFile('public/ranger-catalog/regular-playable.json', 'utf8'))
assert.equal(manifest.schemaVersion, 2)
assert.equal(manifest.count, 8)
assert.equal(manifest.characters.length, 8)

const expectedNames = {
  regular_hero_duncan: 'Slow',
  regular_biker_gang_xan: 'Tornado Attack',
  regular_karate_chichi: 'Super Punch',
  regular_ice_cherina: 'Fighting Spirit',
  regular_freelancer_dwight: 'First Aid',
  regular_rocker_alice: 'Magic Bombs',
  regular_archangel_luke: 'Electric Shock',
  regular_lifeguard_bernard: 'Uppercut',
}

const expected = {
  regular_hero_duncan: [{ type: 'speedDown', value: 80, duration: 8 }],
  regular_biker_gang_xan: [{ type: 'damage', value: 450 }],
  regular_karate_chichi: [{ type: 'damage', value: 750 }],
  regular_ice_cherina: [{ type: 'damage', value: 350 }, { type: 'stun', duration: 9 }],
  regular_freelancer_dwight: [{ type: 'heal', value: 100, duration: 6, targetSide: 'ally' }],
  regular_rocker_alice: [{ type: 'damageOverTime', value: 200, duration: 16 }],
  regular_archangel_luke: [{ type: 'damage', value: 10 }, { type: 'stun', duration: 15 }],
  regular_lifeguard_bernard: [{ type: 'damage', value: 360 }],
}

for (const [id, effects] of Object.entries(expected)) {
  const data = JSON.parse(await readFile('data/game/classes/' + id + '.json', 'utf8'))
  assert.deepEqual(validateClass(data, id), [], id + ' must satisfy Gameplay V1 schema')
  assert.equal(data.normalSupport.effects.length, 0, id + ' must not receive an invented second skill')
  assert.equal(data.skillEnabled, id !== 'regular_hero_duncan', id + ' must only enable skills whose every source effect is implemented')
  assert.equal(data.skill.name, expectedNames[id], id + ' must display its original skill name')
  assert.ok(data.skill.source?.code, id + ' must retain the original skill code')
  assert.equal(data.skill.source.name?.en, expectedNames[id], id + ' must retain the English source skill name')
  assert.ok(data.skill.source.name?.th, id + ' must retain the Thai source skill name')
  assert.ok(data.skill.source.cooldownSec > 0, id + ' must retain source cooldown')
  assert.ok(data.skill.source.probability > 0, id + ' must retain source activation probability')
  assert.ok(data.skill.source.description?.en, id + ' must retain source description')
  assert.equal(data.skill.effects.length, effects.length, id + ' effect count must match the source description')
  for (let i = 0; i < effects.length; i++) {
    for (const [key, value] of Object.entries(effects[i])) {
      assert.equal(data.skill.effects[i][key], value, id + ' effect ' + i + ' ' + key)
    }
  }
}

for (const row of manifest.characters) {
  assert.ok(expected[row.classId], row.classId + ' must be in the verified normal roster')
  assert.ok(row.skillCode && row.skillName, row.name + ' must have a source skill')
}
console.log('✓ 8 normal-gacha Rangers retain source-documented skills; only 7 with fully implemented effects are enabled')
