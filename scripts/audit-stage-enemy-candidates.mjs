import fs from 'node:fs/promises'
import path from 'node:path'

const file = path.join(process.cwd(), 'public/ranger-catalog/index.json')
const catalog = JSON.parse(await fs.readFile(file, 'utf8'))
if (!Array.isArray(catalog.entries)) throw new Error('Reference catalog is missing entries')
const candidates = catalog.entries
  .filter(entry => /^u9[12]\\d{3}-/i.test(String(entry.id)))
  .sort((a, b) => a.id.localeCompare(b.id))
const playableAssets = new Set()
for (const file of await fs.readdir(path.join(process.cwd(), 'data/game/classes'))) {
  if (!file.endsWith('.json')) continue
  const cls = JSON.parse(await fs.readFile(path.join(process.cwd(), 'data/game/classes', file), 'utf8'))
  playableAssets.add(cls.assetVariantId)
}
const safe = candidates.filter(entry => !playableAssets.has(entry.id))
console.log('Source catalog records: ' + catalog.entries.length)
console.log('Hard/Extreme stage enemy IDs: ' + candidates.length)
console.log('Not used by player classes: ' + safe.length)
console.log('Enemy candidate IDs: ' + JSON.stringify(safe.map(entry => ({ id: entry.id, name: entry.name?.en, element: entry.element, category: entry.category }))))
if (safe.length < 80) throw new Error('Need at least 80 source-verified non-player enemy assets; found ' + safe.length)
