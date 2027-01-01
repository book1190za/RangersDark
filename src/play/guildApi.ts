import { accountConfigured, validSession, type AccountSession } from './account'
import { loadProfile, saveProfile, applyServerProfile } from './profile'
import { initializeServerProgress } from './account'
import type { StageTeamSlot, StageWaveActionLog } from './stageBattleApi'

declare global {
  interface Window { RANGERSDARK_SUPABASE?: { url?: string; anonKey?: string } }
}
const BASE = (window.RANGERSDARK_SUPABASE?.url ?? '').replace(/\/$/, '')
const KEY = window.RANGERSDARK_SUPABASE?.anonKey ?? ''

export type Guild = { id: string; name: string; description: string; leader_id: string; member_count: number; raid_points: number; created_at: string }
export type GuildMember = { guild_id: string; user_id: string; display_name: string; role: 'leader' | 'officer' | 'member'; joined_at: string; last_active_at: string }
export type RaidBoss = { id: string; name: string; asset_variant_id: string; description: string; base_hp: number; hp_remaining?: number; hp_total?: number }
export type RaidCycle = { id: string; boss_id: string; starts_at: string; ends_at: string; status: string }
export type RaidScore = { cycle_id: string; guild_id: string; damage: number; boss_hp_remaining: number; boss_hp_total: number; attacks: number; updated_at: string; first_attack_at: string }
export type RaidContribution = { cycle_id: string; guild_id: string; user_id: string; damage: number; attacks: number; daily_attempts: number; daily_date: string }
export type RaidReward = { id: string; cycle_id: string; guild_id: string; guild_rank: number; diamonds: number; created_at: string }

export type GuildSnapshot = {
  session: AccountSession
  guild: Guild | null
  members: GuildMember[]
  guilds: Guild[]
  cycle: RaidCycle
  boss: RaidBoss
  scores: RaidScore[]
  contribution: RaidContribution | null
  rewards: RaidReward[]
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!accountConfigured || !BASE || !KEY) throw new Error('ระบบสมาชิกยังไม่ได้ตั้งค่า')
  const session = await validSession()
  if (!session) throw new Error('กรุณาเข้าสู่ระบบก่อนใช้ระบบกิล')
  const response = await fetch(BASE + path, {
    ...init,
    headers: { apikey: KEY, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  })
  const body = await response.json().catch(() => null)
  if (!response.ok) throw new Error(body?.message || body?.msg || body?.details || body?.hint || body?.error || ('HTTP ' + response.status))
  return body as T
}
const rows = <T,>(path: string) => request<T[]>('/rest/v1/' + path)
const rpc = <T,>(name: string, args: Record<string, unknown> = {}) => request<T>('/rest/v1/rpc/' + name, { method: 'POST', body: JSON.stringify(args) })

export async function loadGuildSnapshot(): Promise<GuildSnapshot> {
  const session = await validSession()
  if (!session) throw new Error('LOGIN_REQUIRED')
  const cycleData = await rpc<{ cycle: RaidCycle; boss: RaidBoss }>('guild_raid_sync')
  const result = await Promise.all([
    rows<Guild>('guilds?select=*&order=raid_points.desc,created_at.asc&limit=100'),
    rows<GuildMember>('guild_members?select=*&user_id=eq.' + encodeURIComponent(session.user.id) + '&limit=1'),
    rows<RaidReward>('guild_raid_rewards?select=*&user_id=eq.' + encodeURIComponent(session.user.id) + '&order=created_at.desc&limit=10'),
  ])
  const guilds = result[0], memberships = result[1], rewards = result[2]
  const membership = memberships[0] ?? null
  const [members, scores, contributions] = await Promise.all([
    membership ? rows<GuildMember>('guild_members?select=*&guild_id=eq.' + membership.guild_id + '&order=role.asc,joined_at.asc') : Promise.resolve([]),
    rows<RaidScore>('guild_raid_scores?select=*&cycle_id=eq.' + cycleData.cycle.id + '&order=damage.desc,first_attack_at.asc&limit=1000'),
    membership ? rows<RaidContribution>('guild_raid_contributions?select=*&cycle_id=eq.' + cycleData.cycle.id + '&guild_id=eq.' + membership.guild_id + '&user_id=eq.' + encodeURIComponent(session.user.id) + '&limit=1') : Promise.resolve([]),
  ])
  const guild = membership
    ? guilds.find(item => item.id === membership.guild_id) ?? (await rows<Guild>('guilds?select=*&id=eq.' + membership.guild_id + '&limit=1'))[0] ?? null
    : null
  return { session, guild, members, guilds, cycle: cycleData.cycle, boss: cycleData.boss, scores, contribution: contributions[0] ?? null, rewards }
}

export async function createGuild(name: string, description: string, displayName: string): Promise<void> {
  await rpc('guild_create', { p_name: name, p_description: description, p_display_name: displayName })
}
export async function joinGuild(guildId: string, displayName: string): Promise<void> {
  await rpc('guild_join', { p_guild_id: guildId, p_display_name: displayName })
}
export async function leaveGuild(): Promise<void> { await rpc('guild_leave') }
export async function manageGuildMember(userId: string, action: 'promote' | 'demote' | 'kick'): Promise<void> {
  await rpc('guild_manage_member', { p_target: userId, p_action: action })
}
export type GuildRaidBattleStart = {
  battle_id: string; seed: number; boss_id: string; guild_id: string; cycle_id: string
  boss_hp_remaining: number; boss_hp_total: number; daily_attempts: number; daily_limit: number
}
export type GuildRaidBattleResult = {
  status: string; damage: number; remaining_hp: number; boss_hp: number
  cycle_id: string; daily_attempts: number; daily_limit: number
}
export async function startGuildRaidBattle(boss: RaidBoss, team: StageTeamSlot[], requestId: string = crypto.randomUUID()): Promise<GuildRaidBattleStart> {
  return request<GuildRaidBattleStart>('/functions/v1/player-stage-battle', {
    method: 'POST', body: JSON.stringify({ action: 'raid_start', boss_id: boss.id, team, request_id: requestId }),
  })
}
export async function finishGuildRaidBattle(battleId: string, actionLogs: StageWaveActionLog[]): Promise<GuildRaidBattleResult> {
  const result = await request<GuildRaidBattleResult>('/functions/v1/player-stage-battle', {
    method: 'POST', body: JSON.stringify({ action: 'raid_finish', battle_id: battleId, action_logs: actionLogs }),
  })
  if (result.status !== 'completed') throw new Error('การต่อสู้กิลเรดหมดอายุหรือถูกยกเลิก')
  return result
}
export async function cancelGuildRaidBattle(battleId: string): Promise<GuildRaidBattleResult> {
  return request<GuildRaidBattleResult>('/functions/v1/player-stage-battle', {
    method: 'POST', body: JSON.stringify({ action: 'raid_cancel', battle_id: battleId }),
  })
}

/**
 * Apply already-paid guild rewards to this device's profile exactly once.
 * Currency and processed reward IDs are committed in the same localStorage
 * write, so a reload between the credit and a separate marker cannot double-pay.
 */
export async function reconcileGuildRewards(rewards: RaidReward[]): Promise<void> {
  const session = await validSession()
  if (!session) return
  const profile = loadProfile()
  const processed = new Set(profile.processedGuildRewardIds)
  const pending = rewards.filter(item => !processed.has(item.id) && Number(item.diamonds) > 0)
  if (!pending.length) return
  const snapshot = await initializeServerProgress()
  applyServerProfile(snapshot.profile)
  const current = loadProfile()
  if (!saveProfile({
    ...current,
    processedGuildRewardIds: [...processed, ...pending.map(item => item.id)].slice(-5000),
  })) throw new Error('บันทึกสถานะรางวัลกิลไม่สำเร็จ')
}

export async function transferGuildLeadership(userId: string): Promise<void> {
  await rpc('guild_transfer_leadership', { p_target: userId })
}
export async function disbandGuild(): Promise<void> { await rpc('guild_disband') }
