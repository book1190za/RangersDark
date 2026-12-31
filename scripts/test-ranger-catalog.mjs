import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const catalog = JSON.parse(await readFile('public/ranger-catalog/index.json', 'utf8'))
const readiness = JSON.parse(await readFile('public/ranger-catalog/readiness.json', 'utf8'))
assert.equal(catalog.schemaVersion, 1)
assert.ok(Array.isArray(catalog.entries))
assert.ok(catalog.entries.length >= 400)
assert.equal(catalog.count, catalog.entries.length)
assert.equal(readiness.sourceCount, catalog.entries.length)
assert.equal(readiness.entries.length, catalog.entries.length)
assert.equal(readiness.uniqueUnitVariants, new Set(readiness.entries.map(x => x.id)).size)
const ids = new Set()
for (const entry of catalog.entries) {
  assert.ok(entry.id && typeof entry.id === 'string')
  assert.ok(!ids.has(entry.id), 'duplicate Ranger ID: ' + entry.id)
  ids.add(entry.id)
  assert.equal(entry.status, 'unreleased', entry.id + ' must remain unreleased')
  assert.equal(entry.enabled, false, entry.id + ' must remain disabled')
  assert.ok(entry.name && typeof entry.name === 'object')
  assert.ok(entry.stats && typeof entry.stats === 'object')
  assert.ok(Array.isArray(entry.skills))\n  for (const skill of entry.skills) {\n    assert.ok(skill.code, entry.id + ' skill must preserve its source code')\n    assert.ok(skill.source && typeof skill.source === 'object', entry.id + ' skill must preserve its upstream mechanics record')\n  }
  assert.ok(Array.isArray(entry.abilities))
}
for (const row of readiness.entries) {
  assert.equal(row.release, 'unreleased')
  assert.equal(row.enabled, false)
  if (row.gameplayReady) {
    assert.ok(row.artworkReady && row.animationReady)
    assert.ok(row.gameplayClassIds.length > 0)
  }
}
assert.equal(readiness.gameplayReady, readiness.entries.filter(x => x.gameplayReady).length)
assert.equal(readiness.artworkReady, readiness.entries.filter(x => x.artworkReady).length)
assert.equal(readiness.animationReady, readiness.entries.filter(x => x.animationReady).length)
assert.match(String(catalog.note || ''), /not connected|not in game/i)
console.log('✓ Ranger archive: ' + catalog.entries.length + ' unique unreleased unit variants')
console.log('✓ Readiness audit: ' + readiness.gameplayReady + ' complete gameplay integrations; ' + readiness.missingGameplay + ' still need assets/gameplay authoring')
