import fs from 'node:fs/promises'
import path from 'node:path'

const catalogPath = path.join(process.cwd(), 'data/reference/stage-enemy-catalog.json')
const catalog = JSON.parse(await fs.readFile(catalogPath, 'utf8'))
if (!Array.isArray(catalog.entries) || catalog.entries.length < 80) throw new Error('Source enemy catalog is missing or incomplete')
const classesDir = path.join(process.cwd(), 'data/game/classes')
const nonPlayerClassIds = new Set(['baal', 'bomby', 'della', 'jane', 'nut', 'paul', 'thor'])
const playerAssets = new Set()
for (const file of await fs.readdir(classesDir)) {
  if (!file.endsWith('.json')) continue
  const cls = JSON.parse(await fs.readFile(path.join(classesDir, file), 'utf8'))
  if (!nonPlayerClassIds.has(cls.id) && !nonPlayerClassIds.has(cls.characterId) && cls.assetVariantId) playerAssets.add(cls.assetVariantId)
}
const safe = catalog.entries.filter(entry => !playerAssets.has(entry.id))
const manifest = JSON.parse(await fs.readFile(path.join(process.cwd(), 'data/game/stage-enemy-assets.json'), 'utf8'))
if (!Array.isArray(manifest) || manifest.length !== 80 || new Set(manifest).size !== 80) throw new Error('Pinned stage enemy manifest must contain exactly 80 unique IDs')
const sourceIds = new Set(safe.map(entry => entry.id))
for (const id of manifest) {
  if (!sourceIds.has(id)) throw new Error('Pinned enemy asset is missing from the source catalog or overlaps a playable Ranger: ' + id)
}
console.log('Pinned 80-model manifest validated against the original source catalog.')
console.log('Original Hard + Extreme enemy records: ' + catalog.count)
console.log('Not used by playable player classes: ' + safe.length)
console.log('Enemy candidates: ' + JSON.stringify(safe.map(row => ({ id: row.id, name: row.name, mode: row.sourceMode, category: row.category, element: row.element }))))
if (safe.length < 80) throw new Error('Need at least 80 source-verified non-player enemy assets; found ' + safe.length)
