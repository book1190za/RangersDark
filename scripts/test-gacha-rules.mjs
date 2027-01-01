import { build } from 'esbuild'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { rm } from 'node:fs/promises'

const outfile = path.join(process.cwd(), 'node_modules', '.tmp-gacha-rules.mjs')
try {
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
  check('Empty summon pool is blocked', rules.hasSummonPool(0) ? 1 : 0, 0)
  check('Negative summon pool is blocked', rules.hasSummonPool(-1) ? 1 : 0, 0)
  check('Non-integer summon pool is blocked', rules.hasSummonPool(1.5) ? 1 : 0, 0)
  check('Non-empty summon pool is allowed', rules.hasSummonPool(1) ? 1 : 0, 1)
  check('Gold roll at 59.99% awards currency', rules.rollGachaGold(0.599) ? 1 : 0, 1)
  check('Gold roll at 60% selects an item', rules.rollGachaGold(0.60) ? 1 : 0, 0)
  check('Ranger odds sum to 100%', rules.GACHA_GOLD_CHANCE + 3 * rules.gachaItemChance(3), 1)
  check('Gear odds sum to 100%', rules.GACHA_GOLD_CHANCE + 15 * rules.gachaItemChance(15), 1)
  check('MHA characters are routed to collaboration banner', rules.isCollabGachaCharacter('mha_deku') ? 1 : 0, 1)
  check('All six collaboration characters have exact banner eligibility', ['mha_deku','mha_bakugo','mha_todoroki','mha_ochaco','mha_shigaraki','mha_all-might'].every(rules.isCollabGachaCharacter) ? 1 : 0, 1)
  check('Collaboration banner matching ignores ID casing', rules.isCollabGachaCharacter('MHA_DEKU') ? 1 : 0, 1)
  check('Normal characters stay out of collaboration banner', rules.isCollabGachaCharacter('regular_hero_duncan') ? 1 : 0, 0)
  check('Fully implemented source skill can enter a summon pool', rules.isGachaSkillReady({ skillEnabled: true, skill: { effects: [{ type: 'damage', value: 100 }] } }) ? 1 : 0, 1)
  check('Disabled source skill cannot enter any summon pool', rules.isGachaSkillReady({ skillEnabled: false, skill: { effects: [{ type: 'damage', value: 100 }] } }) ? 1 : 0, 0)
  check('Mapped speed-down effect can enter a summon pool', rules.isGachaSkillReady({ skillEnabled: true, skill: { effects: [{ type: 'speedDown', value: 40 }] } }) ? 1 : 0, 1)
  check('Mapped speed-up effect can enter a summon pool', rules.isGachaSkillReady({ skillEnabled: true, skill: { effects: [{ type: 'speedUp', value: 40 }] } }) ? 1 : 0, 1)
  check('Unmapped skill-gauge modifier cannot enter a summon pool', rules.isGachaSkillReady({ skillEnabled: true, skill: { effects: [{ type: 'skillGaugeGainModifier', value: 40 }] } }) ? 1 : 0, 0)
  check('Empty source skill cannot enter any summon pool', rules.isGachaSkillReady({ skillEnabled: true, skill: { effects: [] } }) ? 1 : 0, 0)
  check('Collaboration pool matching is explicit', rules.isCollabGachaCharacter('deku') ? 1 : 0, 0)
  for (const id of ['jessica', 'moon', 'sally']) {
    check('Core normal LINE Ranger remains eligible: ' + id, rules.isNormalGachaEligible(id) ? 1 : 0, 1)
  }
  for (const id of [
    'regular_hero_duncan', 'regular_biker_gang_xan',
    'regular_karate_chichi',
    'regular_ice_cherina',
    'regular_freelancer_dwight',
    'regular_rocker_alice',
    'regular_archangel_luke',
    'regular_lifeguard_bernard',
  ]) {
    check('Curated normal Ranger with fully implemented source skill eligible: ' + id, rules.isNormalGachaEligible(id) ? 1 : 0, 1)
  }
  for (const id of [
    'brown', 'cony', 'james', 'bomby', 'nut', 'della', 'jane', 'thor', 'paul', 'baal',
    'leonard', 'frog', 'boss', 'mha_deku', 'unknown_future_unit',
    'regular_unknown_monster', 'regular_bomby', 'regular_leonard',
    'regular_power_girl_renee', 'regular_martial_artist_simon',
  ]) {
    check('Monster, mascot, starter, collab or unknown ID excluded: ' + id, rules.isNormalGachaEligible(id) ? 1 : 0, 0)
  }
  if (failed) process.exit(1)
  console.log('Gacha odds, skill-readiness, empty-pool guard, exact normal/collab allowlists, monster exclusion and banner separation checks passed')
} finally {
  await rm(outfile, { force: true })
}
