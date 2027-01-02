import { accountConfigured, validSession } from './account'
import type { StageWaveActionLog, StageTeamSlot } from './stageBattleSimulation'

declare global {
  interface Window { RANGERSDARK_SUPABASE?: { url?: string; anonKey?: string } }
}
const BASE = (window.RANGERSDARK_SUPABASE?.url ?? '').replace(/\/$/, '')
const KEY = window.RANGERSDARK_SUPABASE?.anonKey ?? ''

export type StageServerCharacter = { character_id: string; level: number; exp: number }
export type StageServerInventory = { item_id: 'exp_tome' | 'basic_stone' | 'advanced_stone'; quantity: number }
export type StageServerClear = { stage_id: string; chapter: number; stage_order: number; cleared_at: string }
export type TowerClear = { floor_no: number; cleared_at: string }
export type TowerServerTeamSlot = { class_id: string; character_id: string; row: 'front' | 'back'; lane: number }
export type TowerSync = { highest_floor: number; clears: Array<{ floor: number; cleared_at: string }>; active_battle: { battle_id: string; floor: number; expires_at: string; request_id: string; team: TowerServerTeamSlot[] } | null }
export type TowerBattleStart = { battle_id: string; seed: number; floor: number; expires_at: string }
export type TowerBattleFinish = { won: boolean; first_clear: boolean; highest_floor: number; rewards: null | { gold: number; gems: number; account_exp: number; hero_exp_each: number; item_id: string; item_quantity: number; floor: number; boss_floor: boolean; final_floor: boolean }; profile?: StageServerProfile; inventory?: StageServerInventory[]; characters?: StageServerCharacter[]; clears?: TowerClear[]; battle?: StageBattleFinish['battle'] }
export type StageServerProfile = {
  user_id: string; display_name: string; level: number; account_tier: number; exp: number
  gold: number; gems: number; energy: number; energy_max: number; energy_updated_at: string
}
export type StageBattleStart = {
  battle_id: string; seed: number; stage_id: string; energy: number; energy_max: number
  energy_updated_at: string; profile: StageServerProfile; characters: StageServerCharacter[]
  inventory: StageServerInventory[]; stage_clears: StageServerClear[]
}
export type GuildRaidBattleStart = {
  battle_id: string
  seed: number
  boss_id: string
  cycle_id: string
  daily_attempts: number
  daily_limit: number
}
export type GuildRaidBattleFinish = {
  battle_id: string
  won: boolean
  damage: number
  remaining_hp: number | null
  boss_hp: number | null
  cycle_id: string
  daily_attempts: number
  daily_limit: number
  battle?: { winner: number; damageDealt: number; waves: Array<{ waveIndex: number; turns: number; playerHp: number; playerMaxHp: number; enemyHp: number; enemyMaxHp: number; actionsUsed: number }> }
}
export type RedeemCodeResult = {
  success: true; code: string; rewards: { gold: number; gems: number }
  profile: StageServerProfile
}
export type StageBattleFinish = {
  battle_id: string; stage_id: string; won: boolean; first_clear?: boolean
  rewards: null | { gold: number; gems: number; account_exp: number; hero_exp_each: number; drop_id: string | null; drop_amount: number }
  profile?: StageServerProfile
  characters?: StageServerCharacter[]
  inventory?: StageServerInventory[]
  stage_clears?: StageServerClear[]
  battle?: { winner: number; damageDealt: number; waves: Array<{ waveIndex: number; turns: number; playerHp: number; playerMaxHp: number; enemyHp: number; enemyMaxHp: number; actionsUsed: number }> }
}
type PendingBattleRecord = { requestId: string; context: string }
const pendingBattleMemory = new Map<string, PendingBattleRecord>()

async function pendingBattleStorageKey(scope: 'campaign' | 'guild-raid' | 'tower', identity: string): Promise<string> {
  const session = await validSession()
  if (!session?.user?.id) throw new Error('กรุณาเข้าสู่ระบบก่อนเริ่มการต่อสู้')
  return 'rangersdark:pending-battle:' + session.user.id + ':' + scope + ':' + encodeURIComponent(identity)
}

/** Reuse the original request and payload after reloads or network timeouts. */
export async function getPendingBattleRequest(scope: 'campaign' | 'guild-raid' | 'tower', identity: string, context: string, preferredRequestId?: string): Promise<PendingBattleRecord & { contextMatches: boolean }> {
  const key = await pendingBattleStorageKey(scope, identity)
  let saved = pendingBattleMemory.get(key)
  if (!saved) {
    try {
      const raw = localStorage.getItem(key)
      if (raw) saved = JSON.parse(raw) as PendingBattleRecord
    } catch { /* fall back to this page's memory */ }
  }
  if (!saved && preferredRequestId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(preferredRequestId)) {
    saved = { requestId: preferredRequestId, context }
    pendingBattleMemory.set(key, saved)
    try { localStorage.setItem(key, JSON.stringify(saved)) } catch { /* memory remains valid */ }
  }
  if (saved?.requestId && typeof saved.context === 'string') {
    // Local storage is only a hint. Ask the authenticated server whether this
    // request still owns an unfinished challenge before restoring its team.
    const remote = await request<{ active: boolean; context?: string }>({
      action: 'pending',
      scope,
      identity,
      request_id: saved.requestId,
    })
    if (remote.active && typeof remote.context === 'string') {
      const authoritative = { requestId: saved.requestId, context: remote.context }
      pendingBattleMemory.set(key, authoritative)
      try { localStorage.setItem(key, JSON.stringify(authoritative)) } catch { /* memory remains valid */ }
      return { ...authoritative, contextMatches: authoritative.context === context }
    }
    // The browser had an orphaned request ID with no live server challenge.
    // Replace only this stage/boss lock; never touch the player's roster or wallet.
    pendingBattleMemory.delete(key)
    try { localStorage.removeItem(key) } catch { /* continue with a fresh in-memory key */ }
  }
  const next = { requestId: crypto.randomUUID(), context }
  pendingBattleMemory.set(key, next)
  try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* same-page retries remain protected */ }
  return { ...next, contextMatches: true }
}

export async function clearPendingBattleRequestId(scope: 'campaign' | 'guild-raid' | 'tower', identity: string): Promise<void> {
  const key = await pendingBattleStorageKey(scope, identity)
  pendingBattleMemory.delete(key)
  try { localStorage.removeItem(key) } catch { /* ignore unavailable storage */ }
}

async function request<T>(body: Record<string, unknown>): Promise<T> {
  if (!accountConfigured || !BASE || !KEY) throw new Error('ระบบสมาชิกยังไม่ได้ตั้งค่า')
  const session = await validSession()
  if (!session) throw new Error('กรุณาเข้าสู่ระบบก่อนเล่นด่าน')
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 30_000)
  try {
    const response = await fetch(BASE + '/functions/v1/player-stage-battle', {
      method: 'POST',
      headers: { apikey: KEY, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    const result = await response.json().catch(() => null)
    if (!response.ok) throw new Error(result?.error || result?.message || ('HTTP ' + response.status))
    return result as T
  } catch (error) {
    if (controller.signal.aborted) throw new Error('เซิร์ฟเวอร์ใช้เวลาตรวจสอบผลนานเกินไป กรุณากดส่งผลอีกครั้ง')
    throw error
  } finally {
    window.clearTimeout(timeout)
  }
}

export async function startPlayerStageBattle(stage: { id: string }, team: StageTeamSlot[], requestId: string = crypto.randomUUID()): Promise<StageBattleStart> {
  return request<StageBattleStart>({
    action: 'start',
    request_id: requestId,
    stage_id: stage.id,
    team: team.map(slot => ({ class_id: slot.classId, character_id: slot.characterId, row: slot.row, lane: slot.lane })),
  })
}
export async function finishPlayerStageBattle(battleId: string, actionLogs: StageWaveActionLog[]): Promise<StageBattleFinish> {
  return request<StageBattleFinish>({ action: 'finish', battle_id: battleId, action_logs: actionLogs })
}
export async function redeemPlayerCode(code: string): Promise<RedeemCodeResult> {
  return request<RedeemCodeResult>({ action: 'redeem_code', code })
}
export async function failPlayerStageBattle(battleId: string): Promise<void> {
  await request({ action: 'fail', battle_id: battleId })
}
export async function cancelPlayerStageBattle(battleId: string): Promise<void> {
  await request({ action: 'cancel', battle_id: battleId })
}
export async function startPlayerGuildRaidBattle(bossId: string, team: StageTeamSlot[], requestId: string = crypto.randomUUID()): Promise<GuildRaidBattleStart> {
  return request<GuildRaidBattleStart>({
    action: 'raid_start',
    request_id: requestId,
    boss_id: bossId,
    team: team.map(slot => ({ class_id: slot.classId, character_id: slot.characterId, row: slot.row, lane: slot.lane })),
  })
}
export async function finishPlayerGuildRaidBattle(battleId: string, actionLogs: StageWaveActionLog[], timedOut = false): Promise<GuildRaidBattleFinish> {
  return request<GuildRaidBattleFinish>({ action: 'raid_finish', battle_id: battleId, action_logs: actionLogs, timed_out: timedOut })
}
export async function cancelPlayerGuildRaidBattle(battleId: string): Promise<void> {
  await request({ action: 'raid_cancel', battle_id: battleId })
}


export async function syncPlayerTower(): Promise<TowerSync> {
  return request<TowerSync>({ action: 'tower_sync' })
}
export async function startPlayerTowerBattle(floor: number, team: StageTeamSlot[], requestId: string = crypto.randomUUID()): Promise<TowerBattleStart> {
  return request<TowerBattleStart>({
    action: 'tower_start',
    request_id: requestId,
    floor,
    team: team.map(slot => ({ class_id: slot.classId, character_id: slot.characterId, row: slot.row, lane: slot.lane })),
  })
}
export async function finishPlayerTowerBattle(battleId: string, actionLogs: StageWaveActionLog[]): Promise<TowerBattleFinish> {
  return request<TowerBattleFinish>({ action: 'tower_finish', battle_id: battleId, action_logs: actionLogs })
}
export async function failPlayerTowerBattle(battleId: string): Promise<void> {
  await request({ action: 'tower_fail', battle_id: battleId })
}
export async function cancelPlayerTowerBattle(battleId: string): Promise<void> {
  await request({ action: 'tower_cancel', battle_id: battleId })
}

export type { StageWaveActionLog, StageTeamSlot }
