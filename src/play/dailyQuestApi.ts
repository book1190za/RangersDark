import { accountConfigured, validSession } from './account'

declare global {
  interface Window { RANGERSDARK_SUPABASE?: { url?: string; anonKey?: string } }
}
const BASE = (window.RANGERSDARK_SUPABASE?.url ?? '').replace(/\/$/, '')
const KEY = window.RANGERSDARK_SUPABASE?.anonKey ?? ''

export type DailyQuest = {
  id: 'stage_clear' | 'character_summon' | 'gear_summon' | 'gear_enhance'
  title: string
  description: string
  progress: number
  target: number
  reward: { gems: number; gold: number }
  claimed: boolean
}
export type DailyQuestSnapshot = {
  quest_date: string
  resets_at: string
  quests: DailyQuest[]
}
export type DailyQuestClaim = {
  claimed: boolean
  already_claimed?: boolean
  quest_id: DailyQuest['id']
  reward?: { gems: number; gold: number }
  profile: { gold: number; gems: number }
}

async function request<T>(body: Record<string, unknown>): Promise<T> {
  if (!accountConfigured || !BASE || !KEY) throw new Error('ระบบสมาชิกยังไม่ได้ตั้งค่า')
  const session = await validSession()
  if (!session) throw new Error('กรุณาเข้าสู่ระบบก่อนใช้งานเควสรายวัน')
  const response = await fetch(BASE + '/functions/v1/player-stage-battle', {
    method: 'POST',
    headers: { apikey: KEY, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const result = await response.json().catch(() => null)
  if (!response.ok) throw new Error(result?.error || result?.message || ('HTTP ' + response.status))
  return result as T
}

export function loadDailyQuests(): Promise<DailyQuestSnapshot> {
  return request<DailyQuestSnapshot>({ action: 'daily_quests' })
}
export function claimDailyQuest(questId: DailyQuest['id']): Promise<DailyQuestClaim> {
  return request<DailyQuestClaim>({ action: 'daily_quest_claim', quest_id: questId })
}
