import { gameplayEffectsSupported } from '../lib/gameplayAdapter'
import type { GameplayClass } from '../lib/gameplaySchema'

/** Shared summon odds and consolation payouts. */
export const GACHA_GOLD_CHANCE = 0.70
export const GACHA_ITEM_POOL_CHANCE = 1 - GACHA_GOLD_CHANCE
/** Gear banner keeps its existing independent 60% Gold / 40% gear odds. */
export const GEAR_GACHA_GOLD_CHANCE = 0.60
export const GEAR_GACHA_ITEM_POOL_CHANCE = 1 - GEAR_GACHA_GOLD_CHANCE
export const gearGachaItemChance = (poolSize: number): number => poolSize > 0 ? GEAR_GACHA_ITEM_POOL_CHANCE / poolSize : 0
/** Conditional star distribution for a Ranger after the 30% Ranger-pool roll. */
export const GACHA_RARITY_RATES = [
  { rarity: 5, chance: 0.05 },
  { rarity: 4, chance: 0.20 },
  { rarity: 3, chance: 0.75 },
] as const
export const gachaRarityChance = (poolSize: number, rarity: 3 | 4 | 5): number =>
  gachaItemChance(poolSize) * (GACHA_RARITY_RATES.find(row => row.rarity === rarity)?.chance ?? 0)
export const rollGachaRarity = (random: number = Math.random()): 3 | 4 | 5 =>
  random < 0.05 ? 5 : random < 0.25 ? 4 : 3
export const gachaExpectedCount = (chance: number, pulls: number): number => Math.max(0, pulls) * chance
export const gachaAtLeastOneChance = (chance: number, pulls: number): number => pulls > 0 ? 1 - Math.pow(1 - chance, pulls) : 0
export const RANGER_GOLD_PAYOUT = 500
export const GEAR_GOLD_PAYOUT = 20
export const gachaItemChance = (poolSize: number): number => poolSize > 0 ? GACHA_ITEM_POOL_CHANCE/poolSize : 0
export const hasSummonPool = (poolSize: number): boolean => Number.isInteger(poolSize) && poolSize > 0
export const rollGachaGold = (random: number = Math.random()): boolean => random >= 0 && random < GACHA_GOLD_CHANCE

/** Exact playable MHA characters are kept in their own summon pool. */
export const COLLAB_GACHA_CHARACTER_IDS = [
  'mha_deku', 'mha_bakugo', 'mha_todoroki', 'mha_ochaco', 'mha_shigaraki', 'mha_all-might',
] as const
const COLLAB_GACHA_IDS = new Set<string>(COLLAB_GACHA_CHARACTER_IDS)
export const isCollabGachaCharacter = (characterId: string): boolean => COLLAB_GACHA_IDS.has(characterId.toLowerCase())

/**
 * Normal summons use an exact positive allowlist.
 * Only the three core normal LINE Rangers and the eight curated Normal Gacha Rangers
 * whose complete source skills are implemented may appear.
 * A "regular_" prefix alone is never proof that an ID is a playable Ranger:
 * monsters, mascots, archived units, and unknown future IDs remain excluded.
 */
export const MIKU_NORMAL_GACHA_CHARACTER_IDS = ['miku_hatsune', 'miku_snow', 'miku_luka', 'miku_rin'] as const
/** The normal banner currently contains 3 core, 8 curated and 4 Miku-collab Rangers. */
export const NORMAL_GACHA_CHARACTER_IDS = [
  'jessica',
  'moon',
  'sally',
  'regular_hero_duncan',
  'regular_biker_gang_xan',
  'regular_karate_chichi',
  'regular_ice_cherina',
  'regular_freelancer_dwight',
  'regular_rocker_alice',
  'regular_archangel_luke',
  'regular_lifeguard_bernard',
  ...MIKU_NORMAL_GACHA_CHARACTER_IDS,
] as const
const NORMAL_GACHA_IDS = new Set<string>(NORMAL_GACHA_CHARACTER_IDS)
export const isNormalGachaEligible = (characterId: string): boolean => {
  const id = characterId.toLowerCase()
  return !isCollabGachaCharacter(id) && NORMAL_GACHA_IDS.has(id)
}

/** A summonable Ranger must have a non-empty skill whose every effect is implemented. */
export const isGachaSkillReady = (cls: Pick<GameplayClass, 'skillEnabled' | 'skill'>): boolean =>
  cls.skillEnabled !== false && gameplayEffectsSupported(cls.skill.effects)
