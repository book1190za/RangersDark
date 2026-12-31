import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { fetchRanger } from './fetch-ranger.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const catalogPath = path.join(root, 'public/mha-collab/catalog.json')
const catalog = JSON.parse(await fs.readFile(catalogPath, 'utf8'))
const ids = [...new Set(catalog.characters.flatMap((character) => [
  character.base,
  ...(character.variants ?? []),
]))]
const outputDir = path.join(root, 'public/rangers')
const results = []

for (const id of ids) {
  console.log(`Downloading original Ranger resources: ${id}`)
  const result = await fetchRanger(id, outputDir)
  if (!result.ok) {
    results.push({ id, ok: false, error: result.error })
    continue
  }

  const dir = path.join(outputDir, id)
  const required = ['body.sam', 'body.png', 'body.plist']
  const files = await fs.readdir(dir)
  const missing = required.filter((name) => !files.includes(name))
  if (missing.length) {
    results.push({ id, ok: false, error: `Missing required files: ${missing.join(', ')}` })
    continue
  }

  const written = []
  for (const name of files.sort()) {
    const stat = await fs.stat(path.join(dir, name))
    if (stat.isFile()) written.push({ name, bytes: stat.size })
  }
  results.push({ id, ok: true, files: written })
}

const failed = results.filter((result) => !result.ok)
const manifest = {
  schemaVersion: 1,
  source: 'LINE Rangers Handbook resource directories',
  importedAt: new Date().toISOString(),
  status: failed.length ? 'incomplete' : 'downloaded-awaiting-gameplay-integration',
  characterCount: catalog.characters.length,
  unitCount: ids.length,
  results,
}
await fs.mkdir(path.dirname(catalogPath), { recursive: true })
await fs.writeFile(
  path.join(root, 'public/mha-collab/assets-manifest.json'),
  JSON.stringify(manifest, null, 2) + '\n',
)

console.log(`MHA assets: ${results.length - failed.length}/${ids.length} unit variants imported.`)
if (failed.length) {
  for (const item of failed) console.error(`FAILED ${item.id}: ${item.error}`)
  process.exitCode = 1
}
