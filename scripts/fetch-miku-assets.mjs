import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { fetchRanger } from './fetch-ranger.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const catalogPath = path.join(root, 'public/miku-collab/catalog.json')
const catalog = JSON.parse(await fs.readFile(catalogPath, 'utf8'))
const ids = [...new Set(catalog.characters.flatMap(character => character.units.map(unit => unit.id)))]
const results = []
for (const id of ids) {
  console.log('Downloading original LINE Rangers resources:', id)
  const result = await fetchRanger(id, path.join(root, 'public/rangers'))
  if (!result.ok) { results.push({ id, ok: false, error: result.error }); continue }
  const dir = path.join(root, 'public/rangers', id)
  const files = await fs.readdir(dir)
  const required = ['body.sam', 'body.png', 'body.plist', 'thumb.png']
  const missing = required.filter(file => !files.includes(file))
  if (missing.length) { results.push({ id, ok: false, error: 'Missing required assets: ' + missing.join(', ') }); continue }
  const manifestFiles = []
  for (const name of files.sort()) {
    const stat = await fs.stat(path.join(dir, name))
    if (stat.isFile()) manifestFiles.push({ name, bytes: stat.size })
  }
  results.push({ id, ok: true, files: manifestFiles })
}
const failed = results.filter(result => !result.ok)
await fs.mkdir(path.dirname(catalogPath), { recursive: true })
await fs.writeFile(path.join(root, 'public/miku-collab/assets-manifest.json'), JSON.stringify({
  schemaVersion: 1, source: 'LINE Rangers Handbook resource directories',
  importedAt: new Date().toISOString(), status: failed.length ? 'incomplete' : 'downloaded',
  characterCount: catalog.characters.length, unitCount: ids.length, results
}, null, 2) + '\\n')
console.log('Miku assets:', results.length - failed.length + '/' + ids.length, 'variants downloaded.')
if (failed.length) { for (const item of failed) console.error('FAILED', item.id, item.error); process.exitCode = 1 }
