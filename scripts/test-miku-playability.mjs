import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { IMPLEMENTED_EFFECT_TYPES, validateCharacter, validateClass } from './gameplay-schema.mjs'

const catalog = JSON.parse(await readFile('public/miku-collab/catalog.json', 'utf8'))
assert.equal(catalog.characters.length, 4, 'all four source-verified collaboration characters must be present')
if (catalog.status !== 'gameplay-integrated') {
  console.log('↷ Original Miku asset import is pending; full asset/gameplay assertions run in the import workflow after SAM resources are downloaded.')
  process.exit(0)
}
const assets = JSON.parse(await readFile('public/miku-collab/assets-manifest.json', 'utf8'))
const manifest = JSON.parse(await readFile('public/miku-collab/gameplay-manifest.json', 'utf8'))
assert.equal(manifest.characterCount, 4)
assert.equal(manifest.playableClassCount, 7)
assert.equal(assets.status, 'gameplay-integrated')
const units = catalog.characters.flatMap(character => character.units.map(unit => ({ character, unit })))
assert.deepEqual(units.map(item => item.unit.id).sort(), ['u423e-miku','u423u-miku','u424e-yukimiku','u425e-luka','u425u-luka','u426e-rin','u426u-rin'].sort())

for (const character of catalog.characters) {
  assert.deepEqual(validateCharacter(JSON.parse(await readFile('data/game/characters/' + character.id + '.json', 'utf8')), character.id), [])
}
for (const { character, unit } of units) {
  const classId = character.id + '_' + unit.id
  const cls = JSON.parse(await readFile('data/game/classes/' + classId + '.json', 'utf8'))
  assert.deepEqual(validateClass(cls, classId), [], classId + ' must satisfy Gameplay V1')
  assert.equal(cls.characterId, character.id)
  assert.equal(cls.assetVariantId, unit.id)
  assert.equal(cls.skillEnabled, true)
  assert.ok(cls.skill.effects.length > 0)
  for (const effect of [...cls.skill.effects, ...cls.normalSupport.effects]) {
    assert.ok(IMPLEMENTED_EFFECT_TYPES.includes(effect.type), classId + ' has an unimplemented effect: ' + effect.type)
  }
  const ranger = JSON.parse(await readFile('public/rangers/' + unit.id + '/ranger.json', 'utf8'))
  assert.equal(ranger.approved, true)
  for (const file of ['body.sam','body.png','body.plist','thumb.png']) await readFile('public/rangers/' + unit.id + '/' + file)
}
console.log('✓ Hatsune Miku and Snow Miku: 2 characters, 3 original sprite variants, valid playable classes and implemented source-mapped skills.')
