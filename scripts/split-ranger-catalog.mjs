import fs from 'node:fs/promises'
import path from 'node:path'

const root = path.resolve(process.argv[2] || 'dist-play')
const catalogDir = path.join(root, 'ranger-catalog')
const indexPath = path.join(catalogDir, 'index.json')
const catalog = JSON.parse(await fs.readFile(indexPath, 'utf8'))
if (!Array.isArray(catalog.entries) || catalog.entries.length < 400) {
  throw new Error('Ranger catalog is missing or incomplete; refusing to split it')
}

const targetBytes = 8 * 1024 * 1024
const chunks = []
let current = []
for (const entry of catalog.entries) {
  const candidate = [...current, entry]
  const bytes = Buffer.byteLength(JSON.stringify({ entries: candidate }))
  if (bytes > targetBytes && current.length) {
    chunks.push(current)
    current = [entry]
  } else {
    current = candidate
  }
}
if (current.length) chunks.push(current)

const names = []
for (let i = 0; i < chunks.length; i++) {
  const name = 'entries-' + String(i + 1).padStart(3, '0') + '.json'
  const payload = JSON.stringify({ entries: chunks[i] })
  const bytes = Buffer.byteLength(payload)
  if (bytes >= 25 * 1024 * 1024) throw new Error(name + ' exceeds Cloudflare Pages file limit')
  await fs.writeFile(path.join(catalogDir, name), payload)
  names.push(name)
}
for (const file of await fs.readdir(catalogDir)) {
  if (/^entries-\\d{3}\\.json$/.test(file) && !names.includes(file)) {
    await fs.rm(path.join(catalogDir, file), { force: true })
  }
}
const count = catalog.entries.length
delete catalog.entries
catalog.chunks = names
catalog.chunked = true
await fs.writeFile(indexPath, JSON.stringify(catalog, null, 2) + '\\n')
console.log('Split ' + count + ' Rangers into ' + chunks.length + ' files; largest chunk ' +
  Math.max(...chunks.map(rows => Buffer.byteLength(JSON.stringify({ entries: rows })))).toLocaleString() + ' bytes')
