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
    const tolerance = name.includes('simulation') ? 0.001 : 1e-9
    const ok = Math.abs(got - expected) < tolerance
    console.log((ok ? '✓ ' : '✗ ') + name + ': ' + got + (ok ? '' : ' (expected ' + expected + ')'))
    if (!ok) failed++
  }
  check('Gold consolation chance is exactly 70%', rules.GACHA_GOLD_CHANCE, 0.70)
  check('Item pool chance is exactly 30%', rules.GACHA_ITEM_POOL_CHANCE, 0.30)
  check('Ten pulls expect seven Gold rewards on average', rules.gachaExpectedCount(rules.GACHA_GOLD_CHANCE, 10), 7)
  check('Ten-pull chance of at least one Gold is 99.9994%', rules.gachaAtLeastOneChance(0.70, 10), 1 - Math.pow(0.3, 10))
  check('Zero pulls have zero chance of a reward', rules.gachaAtLeastOneChance(0.30, 0), 0)
  check('Conditional star rates sum to 100%', rules.GACHA_RARITY_RATES.reduce((sum, row) => sum + row.chance, 0), 1)
  check('5-star overall chance is exactly 1.5%', rules.GACHA_ITEM_POOL_CHANCE * 0.05, 0.015)
  check('4-star overall chance is exactly 6%', rules.GACHA_ITEM_POOL_CHANCE * 0.20, 0.06)
  check('3-star overall chance is exactly 22.5%', rules.GACHA_ITEM_POOL_CHANCE * 0.75, 0.225)
  check('Normal Ranger 5-star chance is 0.1%', rules.gachaRarityChance(15, 5), 0.3 / 15 * 0.05)
  check('Normal Ranger 4-star chance is 0.4%', rules.gachaRarityChance(15, 4), 0.3 / 15 * 0.20)
  check('Normal Ranger 3-star chance is 1.5%', rules.gachaRarityChance(15, 3), 0.3 / 15 * 0.75)
  check('Collab Ranger 5-star chance is 0.25%', rules.gachaRarityChance(6, 5), 0.3 / 6 * 0.05)
  check('Rarity roll at 4.99% gives 5-star', rules.rollGachaRarity(0.0499), 5)
  check('Rarity roll at 5% gives 4-star', rules.rollGachaRarity(0.05), 4)
  check('Rarity roll at 25% gives 3-star', rules.rollGachaRarity(0.25), 3)
  check('Hatsune Miku is eligible in the normal banner', rules.isNormalGachaEligible('miku_hatsune') ? 1 : 0, 1)
  check('Snow Miku is eligible in the normal banner', rules.isNormalGachaEligible('miku_snow') ? 1 : 0, 1)
  check('Megurine Luka is eligible in the normal banner', rules.isNormalGachaEligible('miku_luka') ? 1 : 0, 1)
  check('Kagamine Rin is eligible in the normal banner', rules.isNormalGachaEligible('miku_rin') ? 1 : 0, 1)
  check('Normal banner allowlist contains fifteen Rangers', rules.NORMAL_GACHA_CHARACTER_IDS.length, 15)
  check('Normal banner allowlist contains no duplicate IDs', new Set(rules.NORMAL_GACHA_CHARACTER_IDS).size, 15)
  check('Every normal banner allowlist ID is eligible', rules.NORMAL_GACHA_CHARACTER_IDS.every(rules.isNormalGachaEligible) ? 1 : 0, 1)
  check('Collaboration banner has six eligible Rangers', rules.COLLAB_GACHA_CHARACTER_IDS.length, 6)
  check('Each normal Ranger gets an equal share of the 30% pool', rules.gachaItemChance(rules.NORMAL_GACHA_CHARACTER_IDS.length), 0.3 / 15)
  check('Each collaboration Ranger gets 30% / 6', rules.gachaItemChance(6), 0.3 / 6)
  check('Gear banner gold chance stays at 60%', rules.GEAR_GACHA_GOLD_CHANCE, 0.60)
  check('Gear banner item pool stays at 40%', rules.GEAR_GACHA_ITEM_POOL_CHANCE, 0.40)
  check('Each gear template keeps 40% / 18', rules.gearGachaItemChance(18), 0.4 / 18)

  // Deterministic one-million-pull simulation of the exact 70/30 character-banner decision.
  let seed = 0x5eed1234
  const seeded = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  let gold = 0, five = 0, four = 0, three = 0, firstRanger = 0
  const samples = 1_000_000
  for (let i = 0; i < samples; i++) {
    if (rules.rollGachaGold(seeded())) gold++
    else {
      const rarity = rules.rollGachaRarity(seeded())
      if (rarity === 5) five++
      else if (rarity === 4) four++
      else three++
      if (Math.floor(seeded() * 15) === 0) firstRanger++
    }
  }
  check('One-million-pull simulation Gold remains at 70%', gold / samples, 0.70)
  check('One-million-pull simulation 5-star overall remains at 1.5%', five / samples, 0.015)
  check('One-million-pull simulation 4-star overall remains at 6%', four / samples, 0.06)
  check('One-million-pull simulation 3-star overall remains at 22.5%', three / samples, 0.225)
  check('One-million-pull simulation first normal Ranger remains at 2%', firstRanger / samples, 0.3 / 15)
  check('Ranger individual odds share the remaining pool', rules.gachaItemChance(3), 0.30 / 3)
  check('Gear individual odds share the remaining pool', rules.gearGachaItemChance(18), 0.40 / 18)
  check('Empty summon pool is blocked', rules.hasSummonPool(0) ? 1 : 0, 0)
  check('Negative summon pool is blocked', rules.hasSummonPool(-1) ? 1 : 0, 0)
  check('Non-integer summon pool is blocked', rules.hasSummonPool(1.5) ? 1 : 0, 0)
  check('Non-empty summon pool is allowed', rules.hasSummonPool(1) ? 1 : 0, 1)
  check('Gold roll at 69.99% awards currency', rules.rollGachaGold(0.699) ? 1 : 0, 1)
  check('Gold roll at 70% selects an item', rules.rollGachaGold(0.70) ? 1 : 0, 0)
  check('Ranger odds sum to 100%', rules.GACHA_GOLD_CHANCE + 3 * rules.gachaItemChance(3), 1)
  check('Gear odds sum to 100%', rules.GEAR_GACHA_GOLD_CHANCE + 18 * rules.gearGachaItemChance(18), 1)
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
