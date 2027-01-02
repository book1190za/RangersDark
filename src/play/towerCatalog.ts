import type { GameplayEnemy, GameplayStage } from '@/lib/adventureSchema'
import monsterAssetManifest from '../../data/game/stage-enemy-assets.json'

export const TOWER_ZONES = [
  { name: 'ป่ากระซิบ', en: 'Whispering Woods', boss: 'ป่ากระซิบ · เทรนต์โบราณ' },
  { name: 'หุบเขาเพลิง', en: 'Ember Canyon', boss: 'หุบเขาเพลิง · ทรราชแมกมา' },
  { name: 'อาณาจักรจมบาดาล', en: 'Sunken Kingdom', boss: 'อาณาจักรจมบาดาล · ราชาเลวีอาธาน' },
  { name: 'ยอดเขาน้ำแข็ง', en: 'Frostbound Peaks', boss: 'ยอดเขาน้ำแข็ง · ยักษ์ธารน้ำแข็ง' },
  { name: 'ดินแดนต้องสาป', en: 'Cursed Wastes', boss: 'ดินแดนต้องสาป · จ้าวซากศพ' },
  { name: 'ป้อมช่างฟ้า', en: 'Skyforge Citadel', boss: 'ป้อมช่างฟ้า · ไททันช่างฟ้า' },
  { name: 'หุบเหวพฤกษา', en: 'Verdant Abyss', boss: 'หุบเหวพฤกษา · อสุรกายรากโลก' },
  { name: 'จันทราโลหิต', en: 'Crimson Moon', boss: 'จันทราโลหิต · อาร์คอนสีชาด' },
  { name: 'รอยแยกดารา', en: 'Astral Rift', boss: 'รอยแยกดารา · ผู้กลืนสุริยคราส' },
  { name: 'บัลลังก์สุริยคราส', en: 'Eclipse Throne', boss: 'บัลลังก์สุริยคราส · สุริยคราสนิรันดร์' },
] as const

const MONSTER_ASSET_IDS = new Set<string>(monsterAssetManifest)
const slots = ['front-0', 'front-1', 'back-0', 'back-1', 'back-2']

export type TowerReward = {
  gold: number
  gems: number
  accountExp: number
  heroExpEach: number
  itemId: 'exp_tome' | 'basic_stone' | 'advanced_stone'
  itemQuantity: number
  bossFloor: boolean
  finalFloor: boolean
}

export function towerRewardForFloor(floor: number): TowerReward {
  if (!Number.isInteger(floor) || floor < 1 || floor > 100) throw new Error('ชั้นหอคอยไม่ถูกต้อง')
  const bossFloor = floor % 10 === 0
  const itemId = bossFloor ? 'advanced_stone' : floor % 5 === 0 ? 'basic_stone' : 'exp_tome'
  return {
    gold: 150 + floor * 35,
    gems: floor === 100 ? 300 : bossFloor ? 20 + (floor / 10) * 8 : floor % 5 === 0 ? 5 + (floor / 5) * 2 : 0,
    accountExp: 80 + floor * 15,
    heroExpEach: 120,
    itemId,
    itemQuantity: bossFloor ? 2 + Math.floor(floor / 20) : floor % 5 === 0 ? 1 + Math.floor(floor / 25) : 1,
    bossFloor,
    finalFloor: floor === 100,
  }
}

export function buildTowerFloor(floor: number, sourceEnemies: GameplayEnemy[]): { stage: GameplayStage; enemies: GameplayEnemy[] } {
  if (!Number.isInteger(floor) || floor < 1 || floor > 100) throw new Error('ชั้นหอคอยต้องอยู่ระหว่าง 1–100')
  const zoneIndex = Math.ceil(floor / 10)
  const localFloor = ((floor - 1) % 10) + 1
  const prefix = 'ch' + String(zoneIndex).padStart(2, '0') + '_'
  const layouts: string[][] = localFloor <= 3
    ? [['mob']]
    : localFloor <= 6
      ? [['mob', 'control'], ['elite', 'poison']]
      : localFloor <= 9
        ? [['elite', 'sniper', 'healer'], ['control', 'poison', 'mob'], ['elite', 'sniper']]
        : [['boss_mid', 'elite'], ['boss_final']]
  const waves = layouts.map((types, index) => ({
    id: 'tower-' + floor + '-wave-' + (index + 1),
    name: 'Floor ' + floor + ' · Wave ' + (index + 1),
    enemies: types.map((type, i) => {
      const enemyId = prefix + type
      const enemy = sourceEnemies.find(row => row.id === enemyId)
      if (!enemy) throw new Error('ไม่พบมอนสเตอร์หอคอย ' + enemyId)
      if (!MONSTER_ASSET_IDS.has(enemy.assetVariantId)) throw new Error('มอนสเตอร์หอคอยต้องใช้ Enemy-only Asset เท่านั้น: ' + enemy.assetVariantId)
      return { enemyId, slot: slots[i] }
    }),
  }))
  const stage = {
    id: 'tower-' + floor,
    chapter: 1,
    order: floor,
    names: { th: 'หอคอย · ชั้น ' + floor, en: 'Tower · Floor ' + floor, zh: '高塔 · 第 ' + floor + ' 層', jp: 'タワー · ' + floor + '階' },
    description: 'หอคอยถาวร · ' + TOWER_ZONES[zoneIndex - 1].name,
    mapImage: '/maps/chapter_' + String(zoneIndex).padStart(2, '0') + '.svg',
    waves,
  } as GameplayStage
  const scaleHp = 1 + floor * 0.115 + (localFloor === 10 ? 0.25 : 0)
  const scaleAttack = 1 + floor * 0.075 + (localFloor === 10 ? 0.2 : 0)
  const selected = new Set(waves.flatMap(wave => wave.enemies.map(row => row.enemyId)))
  const enemies = sourceEnemies.map(enemy => selected.has(enemy.id) ? {
    ...enemy,
    stats: {
      ...enemy.stats,
      hp: Math.max(1, Math.round(enemy.stats.hp * scaleHp)),
      attack: Math.max(1, Math.round(enemy.stats.attack * scaleAttack)),
    },
  } : enemy)
  return { stage, enemies }
}

export function towerFloorLabel(floor: number): string {
  const zone = TOWER_ZONES[Math.ceil(floor / 10) - 1]
  return floor % 10 === 0 ? zone.boss : zone.name
}
