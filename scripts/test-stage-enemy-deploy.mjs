import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'

const root = path.resolve(process.argv[2] || 'dist-play')
const read = async relative => JSON.parse(await fs.readFile(path.join(root, relative), 'utf8'))
const adventure = await read('gameplay/adventure.json')
const gameplay = await read('gameplay/index.json')
const enemies = adventure.enemies.filter(enemy => /^ch\d{2}_/.test(enemy.id))
const ids = [...new Set(enemies.map(enemy => enemy.assetVariantId))].sort()
const nonPlayerClassIds = new Set(['baal', 'bomby', 'della', 'jane', 'nut', 'paul', 'thor'])
const playableAssets = new Set(gameplay.classes.filter(cls => !nonPlayerClassIds.has(cls.id) && !nonPlayerClassIds.has(cls.characterId)).map(cls => cls.assetVariantId))
assert.equal(enemies.length, 80, 'deployed campaign must include 80 chapter enemy definitions')
assert.equal(ids.length, 80, 'deployed campaign must include 80 visually unique enemy assets')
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
