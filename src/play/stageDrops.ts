import type { GameplayStage } from '@/lib/adventureSchema'
import { GEAR_BY_ID, GEAR } from '@/lib/gear'

export interface StageDrop {
  id: string
  chance: number
  firstClearGuaranteed: boolean
  pool: string[]
}

const CHAPTER_POOLS = [
  ['bouquet_spring', 'bandana_star', 'katana_breeze', 'brush_flame', 'cookie_brown', 'tux_masque', 'boots_gale', 'chime_frost'],
  ['brush_flame', 'coat_crimson', 'katana_blaze', 'chime_frost', 'sword_dawn', 'boots_gale', 'blade_frost', 'haori_tide'],
  ['tux_masque', 'katana_shade', 'plate_dawn', 'sword_dawn', 'boots_gale', 'blade_frost', 'haori_tide', 'katana_blaze'],
] as const

/** Each chapter/order gets its own pool and replay chance; boss milestones are more rewarding. */
export function stageDropFor(stage: Pick<GameplayStage, 'id' | 'chapter' | 'order'>): StageDrop {
  const chapter = Math.max(1, Math.min(3, Math.floor(stage.chapter || 1)))
  const order = Math.max(1, Math.floor(stage.order || 1))
  const pool = CHAPTER_POOLS[chapter - 1]
  const offset = (order - 1) % pool.length
  const rotated = [...pool.slice(offset), ...pool.slice(0, offset)]
  const size = order % 5 === 0 ? 4 : order >= 8 ? 3 : 2
  const chance = Math.min(0.72, 0.08 + (chapter - 1) * 0.12 + (order - 1) * 0.025 + (order % 5 === 0 ? 0.12 : 0))
  return {
    id: stage.id,
    chance: Math.round(chance * 100) / 100,
    firstClearGuaranteed: true,
    pool: rotated.slice(0, size).filter(id => !!GEAR_BY_ID[id]),
  }
}

export function rollStageGearDrop(
  stage: Pick<GameplayStage, 'id' | 'chapter' | 'order'>,
  firstClear: boolean,
  random: () => number = Math.random,
): string | null {
  const drop = stageDropFor(stage)
  if (!drop.pool.length) return null
  if (!firstClear && random() >= drop.chance) return null
  return drop.pool[Math.min(drop.pool.length - 1, Math.floor(random() * drop.pool.length))]
}

export function validateStageDropCatalog(stages: Pick<GameplayStage, 'id' | 'chapter' | 'order'>[]): boolean {
  return stages.every(stage => {
    const drop = stageDropFor(stage)
    return drop.pool.length > 0 && drop.pool.every(id => !!GEAR_BY_ID[id]) && drop.chance > 0 && drop.chance < 1
  }) && new Set(stages.map(stage => stageDropFor(stage).chance)).size > 1 && GEAR.length === 15
}
