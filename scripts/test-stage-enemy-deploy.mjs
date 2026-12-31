import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'

const root = path.resolve(process.argv[2] || 'dist-play')
const read = async relative => JSON.parse(await fs.readFile(path.join(root, relative), 'utf8'))
const adventure = await read('gameplay/adventure.json')
const gameplay = await read('gameplay/index.json')
const rangerIndex = await read('rangers/index.json')
const enemies = adventure.enemies.filter(enemy => /^ch\d{2}_/.test(enemy.id))
const ids = [...new Set(enemies.map(enemy => enemy.assetVariantId))].sort()
const nonPlayerClassIds = new Set(['baal', 'bomby', 'della', 'jane', 'nut', 'paul', 'thor'])
assert.ok(gameplay.classes.every(cls => !nonPlayerClassIds.has(cls.id) && !nonPlayerClassIds.has(cls.characterId)), 'enemy-only monster classes must not appear in the player class catalog')
assert.ok(gameplay.characters.every(character => !nonPlayerClassIds.has(character.id)), 'enemy-only monster identities must not appear in the player character catalog')
const approvedRangerAssets = new Set(rangerIndex.rangers.filter(ranger => ranger.approved === true).map(ranger => ranger.id))
const playableAssets = new Set([...gameplay.classes.map(cls => cls.assetVariantId), ...approvedRangerAssets])
assert.equal(enemies.length, 80, 'deployed campaign must include 80 chapter enemy definitions')
assert.equal(adventure.stages.length, 100, 'all 100 campaign stages across 10 chapters must be deployed')
const enemyDefinitionIds = new Set(adventure.enemies.map(enemy => enemy.id))
for (const stage of adventure.stages) {
  assert.ok(Array.isArray(stage.waves) && stage.waves.length > 0, stage.id + ' must have at least one enemy wave')
  for (const wave of stage.waves) {
    assert.ok(Array.isArray(wave.enemies) && wave.enemies.length > 0, stage.id + '/' + wave.id + ' must contain enemies')
    for (const slot of wave.enemies) {
      assert.ok(enemyDefinitionIds.has(slot.enemyId), stage.id + ' references missing enemy definition ' + slot.enemyId)
    }
  }
}
for (let chapter = 1; chapter <= 10; chapter++) {
  const chapterId = String(chapter).padStart(2, '0')
  const finale = adventure.stages.find(stage => stage.id === 'c' + chapter + '-10')
  assert.ok(finale, 'chapter ' + chapter + ' must include its finale stage')
  assert.ok(finale.waves.some(wave => wave.enemies.some(slot => slot.enemyId === 'ch' + chapterId + '_boss_final')), 'chapter ' + chapter + ' finale must actually spawn its dedicated final boss')
}
assert.equal(ids.length, 80, 'deployed campaign must include 80 visually unique enemy assets')

// Every chapter finale must use its own dedicated enemy/boss asset, never a player Ranger.
const finalBosses = adventure.enemies.filter(enemy => /^ch\d{2}_boss_final$/.test(enemy.id))
assert.equal(finalBosses.length, 10, 'all 10 chapters must define a final boss')
const finalBossAssets = finalBosses.map(enemy => enemy.assetVariantId)
assert.equal(new Set(finalBossAssets).size, 10, 'each chapter must have a visually distinct final boss asset')
for (const asset of finalBossAssets) {
  assert.ok(ids.includes(asset), 'final boss asset ' + asset + ' must be in the dedicated monster asset manifest')
  assert.ok(!['u1136h-moon', 'u1137h-cony', 'u1138h-james'].includes(asset), 'final boss must never reuse starter/player Ranger art: ' + asset)
}
const uniqueMonsterThumbs = new Set()
for (const id of ids) {
  assert.ok(!playableAssets.has(id), id + ' must not overlap a playable Ranger asset')
  const cfg = await read('rangers/' + id + '/ranger.json')
  assert.equal(cfg.enemyOnly, true, id + ' must be enemy-only')
  assert.equal(cfg.approved, false, id + ' must not be approved as playable')
  const thumbHash = createHash('sha256').update(await fs.readFile(path.join(root, 'rangers', id, 'thumb.png'))).digest('hex')
  assert.ok(!uniqueMonsterThumbs.has(thumbHash), id + ' duplicates another monster thumbnail')
  uniqueMonsterThumbs.add(thumbHash)
  for (const file of ['body.sam', 'body.png', 'body.plist', 'thumb.png']) {
    await fs.access(path.join(root, 'rangers', id, file))
  }
}
console.log('Deployed stage enemy assets verified:', ids.length, 'unique source monsters; none overlap player Rangers.')
