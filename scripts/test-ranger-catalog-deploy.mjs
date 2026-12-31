import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'

const root = path.resolve(process.argv[2] || 'dist-play')
const dir = path.join(root, 'ranger-catalog')
const manifest = JSON.parse(await fs.readFile(path.join(dir, 'index.json'), 'utf8'))
assert.equal(manifest.chunked, true)
assert.ok(Array.isArray(manifest.chunks) && manifest.chunks.length > 0)
let count = 0
const ids = new Set()
for (const name of manifest.chunks) {
  const file = path.join(dir, name)
  const stat = await fs.stat(file)
  assert.ok(stat.size < 25 * 1024 * 1024, name + ' exceeds Cloudflare 25 MiB limit')
  const part = JSON.parse(await fs.readFile(file, 'utf8'))
  assert.ok(Array.isArray(part.entries) && part.entries.length > 0)
  for (const entry of part.entries) {
    assert.ok(entry.id && !ids.has(entry.id), 'missing or duplicate Ranger ID: ' + entry.id)
    ids.add(entry.id)
    count++
  }
}
assert.ok(count >= 400)
assert.equal(count, manifest.count)
for (const file of await fs.readdir(root, { recursive: true })) {
  const full = path.join(root, file)
  if ((await fs.stat(full)).isFile()) {
    const stat = await fs.stat(full)
    assert.ok(stat.size < 25 * 1024 * 1024, file + ' exceeds Cloudflare 25 MiB limit')
  }
}
console.log('Cloudflare archive check passed: ' + count + ' Rangers across ' + manifest.chunks.length + ' files; all files under 25 MiB.')
