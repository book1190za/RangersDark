import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { rm } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import path from 'node:path'

class MemoryStorage {
  data = new Map()
  getItem(key) { return this.data.has(key) ? this.data.get(key) : null }
  setItem(key, value) { this.data.set(key, String(value)) }
  removeItem(key) { this.data.delete(key) }
}
globalThis.localStorage = new MemoryStorage()

const output = path.resolve('node_modules/.tmp-profile-gem-grant.mjs')
try {
  await build({ entryPoints: ['src/play/profile.ts'], bundle: true, format: 'esm', platform: 'node', outfile: output, logLevel: 'silent' })
  const { loadProfile, DEFAULT_PROFILE, TEST_GEM_GRANT, TEST_GEM_GRANT_VERSION } = await import(pathToFileURL(output))
  assert.equal(DEFAULT_PROFILE.gem, TEST_GEM_GRANT, 'new test players start with the test gem grant')
  assert.equal(loadProfile().gem, 10_000, 'fresh profile receives 10,000 gems')

  localStorage.setItem('lr:profile', JSON.stringify({
    name: 'Returning Commander', level: 8, accountTier: 0, exp: 12, gold: 7654,
    gem: 150, energy: 20, energyMax: 78, energyUpdatedAt: Date.now(),
  }))
  const migrated = loadProfile()
  assert.equal(migrated.gem, 10_150, 'existing player keeps their balance and receives 10,000 gems')
  assert.equal(migrated.gold, 7654, 'existing gold is preserved')
  assert.equal(migrated.level, 8, 'existing progression is preserved')
  assert.equal(migrated.testGemGrantVersion, TEST_GEM_GRANT_VERSION, 'grant marker is saved')
  assert.equal(loadProfile().gem, 10_150, 'reloading never duplicates the one-time grant')
  console.log('✓ Test gems: 10,000 granted once to new and existing browser profiles without resetting progress')
} finally {
  await rm(output, { force: true })
}
