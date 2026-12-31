import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const reset = await readFile('src/play/testReset.ts', 'utf8')
const profile = await readFile('src/play/profile.ts', 'utf8')
assert.match(reset, /export function resetCurrentTestPlayerSave/, 'explicit test reset helper remains available')
assert.doesNotMatch(reset, /if\s*\(typeof window[^\n]*resetCurrentTestPlayerSave\(/, 'test reset must not auto-run at module load')
assert.doesNotMatch(profile, /import ['"]\.\/testReset['"]/, 'production profile must not import the test reset side effect')
console.log('✓ Player saves are no longer wiped automatically by a test-build reset')
