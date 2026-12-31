import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { rm } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const output = path.resolve('node_modules/.tmp-source-skill-gates.mjs')
try {
  await build({ entryPoints: ['src/lib/gameplayAdapter.ts'], bundle: true, format: 'esm', platform: 'node', outfile: output, logLevel: 'silent', alias: { '@': path.resolve('src') } })
  const adapter = await import(pathToFileURL(output).href + '?v=' + Date.now())
  assert.equal(adapter.gameplayEffectsSupported([{ type: 'damage', value: 100 }]), true, 'fully mapped source effects are usable')
  assert.equal(adapter.gameplayEffectsSupported([{ type: 'damage', value: 100 }, { type: 'skillGaugeGainModifier', value: 20 }]), false, 'partially unmapped skills must be blocked rather than silently losing effects')
  assert.equal(adapter.gameplayEffectsSupported([]), false, 'empty skills cannot be activated')
  console.log('✓ Source skill gates: mapped effects pass; partial and empty skills are blocked')
} finally {
  await rm(output, { force: true })
}
