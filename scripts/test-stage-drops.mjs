import { build } from 'esbuild'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const out = path.join(process.cwd(), 'node_modules', '.tmp-stage-drops.mjs')
await build({ entryPoints: ['src/play/stageDrops.ts'], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent', alias: { '@': path.join(process.cwd(), 'src') } })
const D = await import(pathToFileURL(out).href)
const stages = Array.from({ length: 30 }, (_, i) => ({ id: 'stage-' + (i + 1), chapter: Math.floor(i / 10) + 1, order: (i % 10) + 1 }))
const chances = stages.map(s => D.stageDropFor(s).chance)
const pools = stages.map(s => D.stageDropFor(s).pool)
const assert = (ok, label) => { console.log((ok ? '✓ ' : '✗ ') + label); if (!ok) process.exitCode = 1 }
assert(D.validateStageDropCatalog(stages), '30 stages have valid gear pools and stage-specific rates')
assert(new Set(chances).size === 30, 'every stage has a different replay drop chance')
assert(pools.every((pool, i) => pool.length >= 2 && pool.every(id => D.stageDropFor(stages[i]).pool.includes(id))), 'every stage previews at least two valid gear drops')
assert(stages.every(s => !!D.rollStageGearDrop(s, true, () => 0.999)), 'first clear guarantees one gear drop')
assert(stages.every(s => D.rollStageGearDrop(s, false, () => 0.999) === null), 'replay can correctly miss when roll is above stage rate')
assert(stages.every(s => !!D.rollStageGearDrop(s, false, () => 0)), 'replay can drop gear when roll succeeds')
if (process.exitCode) process.exit(1)
