import type { GameplayStage } from '@/lib/adventureSchema'

export type StageDropId = 'exp_tome' | 'basic_stone' | 'advanced_stone'

export interface StageDropItem {
  id: StageDropId
  name: Record<'en' | 'th' | 'zh' | 'jp', string>
  icon: string
  amount: number
  description: Record<'en' | 'th' | 'zh' | 'jp', string>
}

export const STAGE_DROP_ITEMS: Record<StageDropId, StageDropItem> = {
  exp_tome: {
    id: 'exp_tome', name: { en: 'EXP Tome', th: 'ตำรา EXP', zh: '經驗秘典', jp: '経験の魔導書' },
    icon: '/gear/exp_tome.svg', amount: 1,
    description: { en: 'Adds 250 Hero EXP when used.', th: 'ใช้แล้วเพิ่ม EXP ให้ฮีโร่ 250 หน่วย', zh: '使用後增加 250 英雄經驗。', jp: '使用するとヒーローEXPを250獲得。' },
  },
  basic_stone: {
    id: 'basic_stone', name: { en: 'Basic Enhance Stone', th: 'หินตีบวกพื้นฐาน', zh: '基礎強化石', jp: '基本強化石' },
    icon: '/items/basic_stone.svg', amount: 2,
    description: { en: 'Used to enhance gear from +1 to +10.', th: 'ใช้ตีบวกอุปกรณ์ระดับ +1 ถึง +10', zh: '用於強化 +1 至 +10 裝備。', jp: '+1～+10の装備強化に使用。' },
  },
  advanced_stone: {
    id: 'advanced_stone', name: { en: 'Advanced Enhance Stone', th: 'หินตีบวกชั้นสูง', zh: '高級強化石', jp: '上級強化石' },
    icon: '/items/advanced_stone.svg', amount: 1,
    description: { en: 'Used to enhance gear from +11 to +20.', th: 'ใช้ตีบวกอุปกรณ์ระดับ +11 ถึง +20', zh: '用於強化 +11 至 +20 裝備。', jp: '+11～+20の装備強化に使用。' },
  },
}

const CHAPTER_POOLS: StageDropId[][] = [
  ['exp_tome', 'basic_stone'], ['basic_stone', 'exp_tome'], ['exp_tome', 'basic_stone'],
  ['basic_stone', 'exp_tome'], ['exp_tome', 'basic_stone'], ['basic_stone', 'exp_tome'],
  ['exp_tome', 'basic_stone'], ['basic_stone', 'exp_tome'], ['exp_tome', 'basic_stone'], ['basic_stone', 'exp_tome'],
]

/** Currency rewards are shown before battle and granted only after a successful clear. */
export function stageRewardsFor(stage: Pick<GameplayStage, 'chapter' | 'order'>) {
  const chapter = Math.max(1, Math.floor(stage.chapter || 1))
  const order = Math.max(1, Math.floor(stage.order || 1))
  return {
    gold: 400 + chapter * 100 + order * 50,
    // First-clear gems scale gently by chapter; boss milestones add a small bonus.
    firstClearGems: 5 + chapter + (order % 5 === 0 ? 5 : 0),
  }
}

/** Story stages drop usable progression materials, never equipment. Boss stages have a wider pool. */
export function stageDropFor(stage: Pick<GameplayStage, 'id' | 'chapter' | 'order'>) {
  const chapter = Math.max(1, Math.floor(stage.chapter || 1))
  const order = Math.max(1, Math.floor(stage.order || 1))
  const base = CHAPTER_POOLS[(chapter - 1) % CHAPTER_POOLS.length]
  const pool: StageDropId[] = order % 5 === 0
    ? [...base, 'advanced_stone']
    : base.filter(id => id !== 'advanced_stone')
  const stageIndex = (chapter - 1) * 10 + (order - 1)
  const chance = 0.06 + stageIndex * 0.005
  return { id: stage.id, chance: Math.min(0.58, Math.round(chance * 1000) / 1000), firstClearGuaranteed: true, pool }
}

export function stageGuaranteedItemsFor(stage: Pick<GameplayStage, 'order'>): StageDropId[] {
  return ['exp_tome', 'basic_stone', ...(stage.order % 5 === 0 ? ['advanced_stone' as const] : [])]
}

export function rollStageDrop(
  stage: Pick<GameplayStage, 'id' | 'chapter' | 'order'>,
  firstClear: boolean,
  random: () => number = Math.random,
): StageDropId | null {
  const drop = stageDropFor(stage)
  if (!drop.pool.length || (!firstClear && random() >= drop.chance)) return null
  return drop.pool[Math.min(drop.pool.length - 1, Math.floor(random() * drop.pool.length))]
}

export function validateStageDropCatalog(stages: Pick<GameplayStage, 'id' | 'chapter' | 'order'>[]): boolean {
  return stages.length > 0
    && stages.every(stage => {
      const drop = stageDropFor(stage)
      return drop.pool.length > 0
        && drop.pool.every(id => Object.prototype.hasOwnProperty.call(STAGE_DROP_ITEMS, id))
        && drop.chance > 0 && drop.chance < 1
        && (stage.order % 5 === 0 || !drop.pool.includes('advanced_stone'))
    })
    && new Set(stages.map(stage => stageDropFor(stage).chance)).size > 1
}
