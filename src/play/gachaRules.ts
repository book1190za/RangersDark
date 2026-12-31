/** Shared summon odds and consolation payouts. */
export const GACHA_GOLD_CHANCE = 0.60
export const RANGER_GOLD_PAYOUT = 500
export const GEAR_GOLD_PAYOUT = 100
export const gachaItemChance = (poolSize: number): number => poolSize > 0 ? (1-GACHA_GOLD_CHANCE)/poolSize : 0
export const rollGachaGold = (random: number = Math.random()): boolean => random >= 0 && random < GACHA_GOLD_CHANCE
