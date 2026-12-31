/** Shared summon odds and consolation payouts. */
export const GACHA_GOLD_CHANCE = 0.60
export const RANGER_GOLD_PAYOUT = 500
export const GEAR_GOLD_PAYOUT = 20
export const gachaItemChance = (poolSize: number): number => poolSize > 0 ? (1-GACHA_GOLD_CHANCE)/poolSize : 0
export const rollGachaGold = (random: number = Math.random()): boolean => random >= 0 && random < GACHA_GOLD_CHANCE

/** Collaboration character IDs are kept in their own summon pool. */
export const isCollabGachaCharacter = (characterId: string): boolean => characterId.startsWith('mha_')

/**
 * Normal summons use a positive allowlist, not a monster blacklist.
 * The three named core Rangers are regular LINE characters; the free starters
 * are removed separately by GachaPage. Additional curated normal Rangers are
 * generated with the regular_ prefix by import-regular-rangers.mjs.
 * Unknown, mascot, monster, frog, and future archive-only IDs stay excluded.
 */
const CORE_NORMAL_GACHA_IDS = new Set(['jessica', 'moon', 'sally'])
export const isNormalGachaEligible = (characterId: string): boolean =>
  !isCollabGachaCharacter(characterId) &&
  (CORE_NORMAL_GACHA_IDS.has(characterId.toLowerCase()) || characterId.toLowerCase().startsWith('regular_'))
