/** Shared summon odds and consolation payouts. */
export const GACHA_GOLD_CHANCE = 0.60
export const RANGER_GOLD_PAYOUT = 500
export const GEAR_GOLD_PAYOUT = 20
export const gachaItemChance = (poolSize: number): number => poolSize > 0 ? (1-GACHA_GOLD_CHANCE)/poolSize : 0
export const rollGachaGold = (random: number = Math.random()): boolean => random >= 0 && random < GACHA_GOLD_CHANCE

/** Collaboration character IDs are kept in their own summon pool. */
export const isCollabGachaCharacter = (characterId: string): boolean => characterId.startsWith('mha_')

/** Mascot/monster Rangers are intentionally not eligible for the normal character summon pool. */
const NON_HUMAN_NORMAL_GACHA_IDS = new Set([
  'bomby', 'nut', 'della', 'jane', 'thor', 'paul', 'baal',
  'brown', 'cony', 'sally', 'leonard', 'frog',
])
export const isNormalGachaEligible = (characterId: string): boolean =>
  !isCollabGachaCharacter(characterId) && !NON_HUMAN_NORMAL_GACHA_IDS.has(characterId.toLowerCase())
