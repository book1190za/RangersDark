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
  const { loadProfile, DEFAULT_PROFILE } = await import(pathToFileURL(output))
  assert.equal(DEFAULT_PROFILE.gem, 0, 'new local profiles must not mint test gems')
  assert.equal(loadProfile().gem, 0, 'fresh local profile starts with no unbacked gems')

  localStorage.setItem('lr:profile', JSON.stringify({
    name: 'Returning Commander', level: 8, accountTier: 0, exp: 12, gold: 7654,
    gem: 150, energy: 20, energyMax: 78, energyUpdatedAt: Date.now(),
    testGemGrantVersion: '2026-12-31-test-gems-v1',
  }))
  const migrated = loadProfile()
  assert.equal(migrated.gem, 150, 'existing local balance is preserved without adding a test grant')
  assert.equal(migrated.gold, 7654, 'existing gold is preserved')
  assert.equal(migrated.level, 8, 'existing progression is preserved')
  assert.equal(loadProfile().gem, 150, 'reload does not create additional currency')
  console.log('✓ Test wallet: no fake gems are minted; existing local values remain untouched')
} finally {
  await rm(output, { force: true })
}
