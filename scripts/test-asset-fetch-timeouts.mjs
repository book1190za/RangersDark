import fs from 'node:fs/promises'
import assert from 'node:assert/strict'

const checks = [
  { path: 'scripts/fetch-ranger.mjs', minimumTimeoutGuards: 2 },
  { path: 'scripts/fetch-gamedata.mjs', minimumTimeoutGuards: 1 },
]

for (const check of checks) {
  const source = await fs.readFile(new URL('../' + check.path, import.meta.url), 'utf8')
  assert.match(source, /const REQUEST_TIMEOUT_MS = 15_000/, check.path + ' must define a bounded request timeout')
  const guards = source.match(/AbortSignal\\.timeout\\(REQUEST_TIMEOUT_MS\\)/g) ?? []
  assert.ok(guards.length >= check.minimumTimeoutGuards, check.path + ' must apply timeout to every remote fetch path')
}

console.log('✓ Ranger asset and source game-data requests have bounded network timeouts')
