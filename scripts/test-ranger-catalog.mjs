import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const catalog = JSON.parse(await readFile('public/ranger-catalog/index.json', 'utf8'))
assert.equal(catalog.schemaVersion, 1, 'catalog schema must be versioned')
assert.ok(Array.isArray(catalog.entries), 'catalog entries must be an array')
assert.ok(catalog.entries.length >= 400, 'catalog must include the complete base roster, not a small hand-picked sample')
assert.equal(catalog.count, catalog.entries.length, 'catalog count must match the entry list')
const ids = new Set()
for (const entry of catalog.entries) {
  assert.ok(entry.id && typeof entry.id === 'string', 'every entry needs a stable source ID')
  assert.ok(!ids.has(entry.id), 'duplicate Ranger ID: ' + entry.id)
  ids.add(entry.id)
  assert.equal(entry.status, 'unreleased', entry.id + ' must remain unreleased')
  assert.equal(entry.enabled, false, entry.id + ' must remain disabled')
  assert.ok(entry.name && typeof entry.name === 'object', entry.id + ' needs localized names')
  assert.ok(entry.stats && typeof entry.stats === 'object', entry.id + ' needs a stats record')
  assert.ok(Array.isArray(entry.skills), entry.id + ' needs a skills array')
  assert.ok(Array.isArray(entry.abilities), entry.id + ' needs an abilities array')
}
assert.match(String(catalog.note || ''), /not connected|not in game/i, 'catalog must document its isolation')
console.log('✓ Ranger archive: ' + catalog.entries.length + ' unique entries; every entry remains unreleased and disabled')
