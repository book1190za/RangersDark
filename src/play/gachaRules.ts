/** Shared summon odds and consolation payouts. */
export const GACHA_GOLD_CHANCE = 0.60
export const RANGER_GOLD_PAYOUT = 500
export const GEAR_GOLD_PAYOUT = 20
export const gachaItemChance = (poolSize: number): number => poolSize > 0 ? (1-GACHA_GOLD_CHANCE)/poolSize : 0
export const hasSummonPool = (poolSize: number): boolean => Number.isInteger(poolSize) && poolSize > 0
export const rollGachaGold = (random: number = Math.random()): boolean => random >= 0 && random < GACHA_GOLD_CHANCE

/** Collaboration character IDs are kept in their own summon pool. */
export const isCollabGachaCharacter = (characterId: string): boolean => characterId.toLowerCase().startsWith('mha_')

/**
 * Normal summons use an exact positive allowlist.
 * Only the three core normal LINE Rangers and the eight curated, source-verified
 * Normal Gacha Rangers imported by import-regular-rangers.mjs may appear.
 * A "regular_" prefix alone is never proof that an ID is a playable Ranger:
 * monsters, mascots, archived units, and unknown future IDs remain excluded.
 */
const CORE_NORMAL_GACHA_IDS = new Set(['jessica', 'moon', 'sally'])
const CURATED_NORMAL_GACHA_IDS = new Set([
  'regular_hero_duncan',
  'regular_biker_gang_xan',
  'regular_karate_chichi',
  'regular_ice_cherina',
  'regular_freelancer_dwight',
  'regular_rocker_alice',
  'regular_archangel_luke',
  'regular_lifeguard_bernard',
])
export const isNormalGachaEligible = (characterId: string): boolean => {
  const id = characterId.toLowerCase()
  return !isCollabGachaCharacter(id) && (CORE_NORMAL_GACHA_IDS.has(id) || CURATED_NORMAL_GACHA_IDS.has(id))
}
