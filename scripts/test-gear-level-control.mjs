import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const page = await readFile('src/play/GearPage.tsx', 'utf8')
assert.doesNotMatch(page, /setHeroLevel/, 'player-facing armory must not expose direct level mutation')
assert.doesNotMatch(page, /<input[^>]+type="number"[^>]*value=\{heroLevel/, 'player-facing armory must not allow typing a hero level')
assert.match(page, /useHeroExpItem/, 'hero progression must continue through earned EXP items')
console.log('✓ Armory: direct hero-level editing removed; earned EXP item progression remains')
