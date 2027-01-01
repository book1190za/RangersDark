import { gameplayEffectsSupported } from '../lib/gameplayAdapter'
import type { GameplayClass } from '../lib/gameplaySchema'

/** Shared summon odds and consolation payouts. */
export const GACHA_GOLD_CHANCE = 0.60
export const GACHA_ITEM_POOL_CHANCE = 1 - GACHA_GOLD_CHANCE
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

/** A summonable Ranger must have a non-empty skill whose every effect is implemented. */
export const isGachaSkillReady = (cls: Pick<GameplayClass, 'skillEnabled' | 'skill'>): boolean =>
  cls.skillEnabled !== false && gameplayEffectsSupported(cls.skill.effects)
