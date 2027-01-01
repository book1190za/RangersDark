import { accountConfigured, validSession } from './account'
import type { GearItem, GearSlot } from '@/lib/gear'

declare global {
  interface Window { RANGERSDARK_SUPABASE?: { url?: string; anonKey?: string } }
}
const BASE = (window.RANGERSDARK_SUPABASE?.url ?? '').replace(/\/$/, '')
const KEY = window.RANGERSDARK_SUPABASE?.anonKey ?? ''

export type ServerGearProfile = {
  user_id: string
  display_name: string
  level: number
  account_tier: number
  exp: number
  gold: number
  gems: number
  energy: number
  energy_max: number
  energy_updated_at: string
}
export type ServerGearInventory = { item_id: 'exp_tome' | 'basic_stone' | 'advanced_stone'; quantity: number }
export type ServerEquipment = { character_id: string; slot: GearSlot; gear_uid: string }
export type GearSnapshot = {
  gear: GearItem[]
  equipment: ServerEquipment[]
  inventory: ServerGearInventory[]
  profile: ServerGearProfile
}
export type GearSummonResult =
  | { kind: 'gold'; amount: number }
  | ({ kind: 'gear' } & GearItem)
export type GearSummonResponse = GearSnapshot & { results: GearSummonResult[]; cost: number }
export type GearEnhanceResponse = GearSnapshot & {
  success: boolean
  level: number
  quote: { currentLevel: number; targetLevel: number; gold: number; basicStones: number; advancedStones: number; successRate: number }
}
export type HeroExpResponse = {
  character: { character_id: string; level: number; exp: number }
  inventory: ServerGearInventory[]
}

async function request<T>(body: Record<string, unknown>): Promise<T> {
  if (!accountConfigured || !BASE || !KEY) throw new Error('ระบบสมาชิกยังไม่ได้ตั้งค่า')
  const session = await validSession()
  if (!session) throw new Error('กรุณาเข้าสู่ระบบก่อนใช้งานคลังเกียร์')
  const response = await fetch(BASE + '/functions/v1/player-stage-battle', {
    method: 'POST',
    headers: { apikey: KEY, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const result = await response.json().catch(() => null)
  if (!response.ok) throw new Error(result?.error || result?.message || ('HTTP ' + response.status))
  return result as T
}

const pendingMemory = new Map<string, { id: string; context: string }>()
async function pendingKey(scope: string): Promise<string> {
  const session = await validSession()
  if (!session?.user?.id) throw new Error('กรุณาเข้าสู่ระบบก่อนทำรายการ')
  return 'rangersdark:pending-gear:' + session.user.id + ':' + scope
}
export async function getPendingGearRequestId(scope: string, context: string): Promise<string> {
  const key = await pendingKey(scope)
  let saved: { id: string; context: string } | undefined
  try {
    const raw = localStorage.getItem(key)
    if (raw) saved = JSON.parse(raw)
  } catch { saved = pendingMemory.get(key) }
  if (saved) {
    if (saved.context !== context) throw new Error('มีคำขอเดิมที่ยังไม่ยืนยัน กรุณาส่งรายการเดิมให้สำเร็จก่อน')
    pendingMemory.set(key, saved)
    return saved.id
  }
  const next = { id: crypto.randomUUID(), context }
  pendingMemory.set(key, next)
  try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* in-memory retry remains available for this page */ }
  return next.id
}
export async function clearPendingGearRequestId(scope: string): Promise<void> {
  const key = await pendingKey(scope)
  pendingMemory.delete(key)
  try { localStorage.removeItem(key) } catch { /* ignore unavailable storage */ }
}

export function syncPlayerGear(): Promise<GearSnapshot> {
  return request<GearSnapshot>({ action: 'gear_sync' })
}
export function summonServerGear(count: 1 | 10, requestId: string = crypto.randomUUID()): Promise<GearSummonResponse> {
  return request<GearSummonResponse>({ action: 'gear_summon', count, request_id: requestId })
}
export function equipServerGear(characterId: string, gearUid: string): Promise<GearSnapshot> {
  return request<GearSnapshot>({ action: 'gear_equip', character_id: characterId, gear_uid: gearUid })
}
export function unequipServerGear(characterId: string, slot: GearSlot): Promise<GearSnapshot> {
  return request<GearSnapshot>({ action: 'gear_unequip', character_id: characterId, slot })
}
export function enhanceServerGear(gearUid: string, requestId: string = crypto.randomUUID()): Promise<GearEnhanceResponse> {
  return request<GearEnhanceResponse>({ action: 'gear_enhance', gear_uid: gearUid, request_id: requestId })
}
export function useServerHeroExp(characterId: string, requestId: string = crypto.randomUUID()): Promise<HeroExpResponse> {
  return request<HeroExpResponse>({ action: 'hero_exp_use', character_id: characterId, request_id: requestId })
}
