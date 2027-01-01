import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const out = path.join(process.cwd(), 'node_modules', '.tmp-stage-drops.mjs')
await build({ entryPoints: ['src/play/stageDrops.ts'], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent', alias: { '@': path.join(process.cwd(), 'src') } })
const D = await import(pathToFileURL(out).href)
const stages = Array.from({ length: 100 }, (_, i) => ({ id: 'stage-' + (i + 1), chapter: Math.floor(i / 10) + 1, order: (i % 10) + 1 }))
const chances = stages.map(s => D.stageDropFor(s).chance)
const rewards = stages.map(s => D.stageRewardsFor(s))
const pools = stages.map(s => D.stageDropFor(s).pool)
const assert = (ok, label) => { console.log((ok ? '✓ ' : '✗ ') + label); if (!ok) process.exitCode = 1 }
assert(D.validateStageDropCatalog(stages), '100 stages have valid consumable loot pools and stage-specific rates')
assert(new Set(chances).size === 100, 'all 100 stages have a distinct replay bonus-drop chance')
assert(pools.every(pool => pool.length >= 2 && pool.every(id => Object.hasOwn(D.STAGE_DROP_ITEMS, id))), 'every stage previews at least two usable item drops')
assert(pools.flat().every(id => !['katana_blaze','blade_frost','coat_crimson','haori_tide'].includes(id)), 'stage loot never contains gear')
assert(stages.every(s => !!D.rollStageDrop(s, true, () => 0.999)), 'first clear guarantees one bonus consumable')
assert(rewards.every(r => r.gold > 0 && r.firstClearGems > 0), 'every stage previews positive gold and first-clear gem rewards')
assert(rewards.every((r, i) => r.gold === 400 + stages[i].chapter * 100 + stages[i].order * 50), 'gold is granted on every clear using the stage reward formula')
assert(rewards.every((r, i) => r.firstClearGems === 5 + stages[i].chapter + (stages[i].order % 5 === 0 ? 5 : 0)), 'first-clear gems scale by chapter with boss milestone bonus')
assert(stages.every(s => D.rollStageDrop(s, false, () => 0.999) === null), 'replay can miss when roll is above stage rate')
assert(stages.every(s => !!D.rollStageDrop(s, false, () => 0)), 'replay can award a consumable when roll succeeds')
assert(stages.filter(s => s.order % 5 === 0).every(s => D.stageDropFor(s).pool.includes('advanced_stone')), 'boss milestone stages include advanced stones')
const stageSelection = await readFile('src/play/StageSelection.tsx', 'utf8')
assert(stageSelection.includes("'exp_tome', 'basic_stone'"), 'stage reward preview shows both guaranteed EXP Tome and Basic Enhance Stone')
assert(stageSelection.includes("detailStage.order % 5 === 0 ? ['advanced_stone'] : []"), 'boss milestone preview shows its guaranteed Advanced Enhance Stone')
if (process.exitCode) process.exit(1)
