import { build } from 'esbuild'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const outfile = path.join(process.cwd(), 'node_modules', '.tmp-gacha-rules.mjs')
await build({ entryPoints: ['src/play/gachaRules.ts'], bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'silent' })
const rules = await import(pathToFileURL(outfile).href + '?v=' + Date.now())
let failed = 0
const check = (name, got, expected) => {
  const ok = Math.abs(got - expected) < 1e-9
  console.log((ok ? '✓ ' : '✗ ') + name + ': ' + got + (ok ? '' : ' (expected ' + expected + ')'))
  if (!ok) failed++
}
check('Gold consolation is the majority outcome', rules.GACHA_GOLD_CHANCE, 0.60)
check('Ranger individual odds share the remaining pool', rules.gachaItemChance(3), 0.40 / 3)
check('Gear individual odds share the remaining pool', rules.gachaItemChance(15), 0.40 / 15)
check('Gold roll at 59.99% awards currency', rules.rollGachaGold(0.599) ? 1 : 0, 1)
check('Gold roll at 60% selects an item', rules.rollGachaGold(0.60) ? 1 : 0, 0)
check('Ranger odds sum to 100%', rules.GACHA_GOLD_CHANCE + 3 * rules.gachaItemChance(3), 1)
check('Gear odds sum to 100%', rules.GACHA_GOLD_CHANCE + 15 * rules.gachaItemChance(15), 1)
check('MHA characters are routed to collaboration banner', rules.isCollabGachaCharacter('mha_deku') ? 1 : 0, 1)
check('Normal characters stay out of collaboration banner', rules.isCollabGachaCharacter('brown') ? 1 : 0, 0)
check('Collaboration pool matching is case-sensitive and explicit', rules.isCollabGachaCharacter('deku') ? 1 : 0, 0)
for (const id of ['bomby','nut','della','jane','thor','paul','baal','brown','cony','sally','leonard','frog']) {
  check('Mascot/monster excluded from normal gacha: ' + id, rules.isNormalGachaEligible(id) ? 1 : 0, 0)
}
check('Human Ranger remains eligible for normal gacha', rules.isNormalGachaEligible('regular_hero_duncan') ? 1 : 0, 1)
check('MHA hero stays out of normal gacha', rules.isNormalGachaEligible('mha_deku') ? 1 : 0, 0)
if (failed) process.exit(1)
console.log('24 gacha and banner separation checks passed')
