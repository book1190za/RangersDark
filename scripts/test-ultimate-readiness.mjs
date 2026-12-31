// Verifies that every authored player class has a real, usable character Ultimate.
// The runtime maps GameplayClass.skill to the shared-gauge skill1 action; normalSupport
// remains the separate support action. This catches empty or disabled Ultimate data.
import assert from 'node:assert/strict'
import { readdir, readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'

const root = process.cwd()
const temp = path.join(root, 'node_modules', '.tmp-ultimate-readiness.mjs')
try {
  await build({
    entryPoints: ['src/lib/gameplayAdapter.ts'],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: temp,
    logLevel: 'silent',
    alias: { '@': path.join(root, 'src') },
  })
  const adapter = await import(pathToFileURL(temp).href + '?v=' + Date.now())
  const files = (await readdir('data/game/classes')).filter(name => name.endsWith('.json')).sort()
  assert.ok(files.length > 0, 'Gameplay class catalog must not be empty')

  const failures = []
  for (const file of files) {
    const cls = JSON.parse(await readFile(path.join('data/game/classes', file), 'utf8'))
    const id = cls.id || file
    if (cls.skillEnabled === false) failures.push(id + ': player Ultimate is disabled')
    if (!cls.skill || !cls.skill.target || !Array.isArray(cls.skill.effects) || cls.skill.effects.length === 0) {
      failures.push(id + ': missing authored Ultimate target/effects')
      continue
    }
    if (!['enemy', 'ally'].includes(cls.skill.target.side)) failures.push(id + ': invalid Ultimate target side')
    if (!(cls.skill.target.count === 'all' || (Number.isInteger(cls.skill.target.count) && cls.skill.target.count > 0))) {
      failures.push(id + ': invalid Ultimate target count')
    }
    if (!Array.isArray(cls.normalSupport?.effects)) failures.push(id + ': missing separate normal-support definition')
    const runtimeUltimate = adapter.gameplaySkillToLegacy(cls.skill)
    if (!runtimeUltimate.effects.length) failures.push(id + ': Ultimate is lost during runtime adaptation')
    if (runtimeUltimate.cost !== 0) failures.push(id + ': shared gauge, not legacy energy, must control Ultimate cost')
  }
  assert.deepEqual(failures, [], 'Every playable class must expose a working character-specific Ultimate')
  console.log('✓ ' + files.length + ' Gameplay classes have an enabled, authored Ultimate mapped to the runtime skill action')
  console.log('✓ Every class retains a separate normal-support action')
} finally {
  await rm(temp, { force: true })
}
