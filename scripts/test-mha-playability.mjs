import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { IMPLEMENTED_EFFECT_TYPES, validateCharacter, validateClass } from './gameplay-schema.mjs'

const catalog = JSON.parse(await readFile('public/mha-collab/catalog.json', 'utf8'))
const manifest = JSON.parse(await readFile('public/mha-collab/gameplay-manifest.json', 'utf8'))
assert.equal(catalog.characters.length, 6, 'the collaboration must retain all six MHA characters')
assert.equal(manifest.characterCount, 6)
const units = catalog.characters.flatMap(character => (character.units || []).map(unit => ({ character, unit })))
assert.equal(units.length, 23, 'all 23 original MHA evolution variants must remain available')
assert.equal(manifest.playableClassCount, 23)

for (const character of catalog.characters) {
  const id = 'mha_' + character.key
  const characterDoc = JSON.parse(await readFile('data/game/characters/' + id + '.json', 'utf8'))
  assert.deepEqual(validateCharacter(characterDoc, id), [], id + ' must be a valid playable character')
}

for (const { character, unit } of units) {
  const classId = 'mha_' + (character.key + '_' + unit.id).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-|-$/g, '')
  const cls = JSON.parse(await readFile('data/game/classes/' + classId + '.json', 'utf8'))
  assert.deepEqual(validateClass(cls, classId), [], classId + ' must satisfy Gameplay V1')
  assert.equal(cls.characterId, 'mha_' + character.key)
  assert.equal(cls.assetVariantId, unit.id)
  assert.equal(cls.skillEnabled, true, classId + ' must have an enabled source-mapped skill')
  assert.ok(cls.skill.effects.length > 0, classId + ' must have at least one functional skill effect')
  for (const effect of cls.skill.effects) {
    assert.ok(IMPLEMENTED_EFFECT_TYPES.includes(effect.type), classId + ' contains an unimplemented effect: ' + effect.type)
  }
  const ranger = JSON.parse(await readFile('public/rangers/' + unit.id + '/ranger.json', 'utf8'))
  assert.equal(ranger.approved, true, unit.id + ' must be approved for player use')
  for (const file of ['body.sam', 'body.png', 'body.plist', 'thumb.png']) {
    await readFile('public/rangers/' + unit.id + '/' + file)
  }
}
console.log('✓ All six MHA collaboration characters and 23 original variants have approved assets, valid classes and enabled battle skills.')
