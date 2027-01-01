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
export type StageServerProfile = {
  user_id: string; display_name: string; level: number; account_tier: number; exp: number
  gold: number; gems: number; energy: number; energy_max: number; energy_updated_at: string
}
export type StageBattleStart = {
  battle_id: string; seed: number; stage_id: string; energy: number; energy_max: number
  energy_updated_at: string; profile: StageServerProfile; characters: StageServerCharacter[]
  inventory: StageServerInventory[]; stage_clears: StageServerClear[]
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
async function request<T>(body: Record<string, unknown>): Promise<T> {
  if (!accountConfigured || !BASE || !KEY) throw new Error('ระบบสมาชิกยังไม่ได้ตั้งค่า')
  const session = await validSession()
  if (!session) throw new Error('กรุณาเข้าสู่ระบบก่อนเล่นด่าน')
  const response = await fetch(BASE + '/functions/v1/player-stage-battle', {
    method: 'POST',
    headers: { apikey: KEY, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const result = await response.json().catch(() => null)
  if (!response.ok) throw new Error(result?.error || result?.message || ('HTTP ' + response.status))
  return result as T
}

export async function startPlayerStageBattle(stage: { id: string }, team: StageTeamSlot[], requestId = crypto.randomUUID()): Promise<StageBattleStart> {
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
export async function failPlayerStageBattle(battleId: string): Promise<void> {
  await request({ action: 'fail', battle_id: battleId })
}
export async function cancelPlayerStageBattle(battleId: string): Promise<void> {
  await request({ action: 'cancel', battle_id: battleId })
}
export type { PlayerBattleAction, StageWaveActionLog, StageTeamSlot }
