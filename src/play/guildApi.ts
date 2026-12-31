import { accountConfigured, currentSession, validSession, syncPlayerSave, type AccountSession } from './account'

declare global {
  interface Window { RANGERSDARK_SUPABASE?: { url?: string; anonKey?: string } }
}
const BASE = (window.RANGERSDARK_SUPABASE?.url ?? '').replace(/\/$/, '')
const KEY = window.RANGERSDARK_SUPABASE?.anonKey ?? ''

export type Guild = { id: string; name: string; description: string; leader_id: string; member_count: number; raid_points: number; created_at: string }
export type GuildMember = { guild_id: string; user_id: string; display_name: string; role: 'leader' | 'officer' | 'member'; joined_at: string; last_active_at: string }
export type RaidBoss = { id: string; name: string; asset_variant_id: string; description: string; base_hp: number }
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
export async function attackGuildBoss(_clientDamage?: number): Promise<{ damage: number; remaining_hp: number; boss_hp: number; daily_attempts: number; daily_limit: number }> {
  // Never trust damage calculated in the browser. The database RPC is revoked
  // until a server-side deterministic replay validates the actual battle.
  throw new Error('SERVER_AUTHORITATIVE_RAID_DISABLED: ระบบกิลเรดจะเปิดอีกครั้งเมื่อเซิร์ฟเวอร์ตรวจสอบผลการต่อสู้ได้')
}

/** Merge newly paid server-side raid diamonds into the local profile exactly once. */
export async function reconcileGuildRewards(rewards: RaidReward[]): Promise<void> {
  if (!currentSession()) return
  const pending = rewards.filter(item => !localStorage.getItem('rd:guild-reward:' + item.id))
  if (!pending.length) return
  const session = await validSession()
  if (!session) return
  const saved = await rows<{ save_data: Record<string, string> }>('player_saves?select=save_data&user_id=eq.' + encodeURIComponent(session.user.id) + '&limit=1')
  const rawRemote = saved[0]?.save_data?.['lr:profile']
  if (!rawRemote) return
  const remoteProfile = JSON.parse(rawRemote) as { gem?: number }
  const localProfile = JSON.parse(localStorage.getItem('lr:profile') ?? '{}') as { gem?: number }
  const remoteGem = Math.max(0, Number(remoteProfile.gem) || 0)
  const localGem = Math.max(0, Number(localProfile.gem) || 0)
  const rewardTotal = pending.reduce((sum, item) => sum + Math.max(0, Number(item.diamonds) || 0), 0)
  const alreadySynced = Math.max(0, remoteGem - localGem)
  const stillDue = Math.max(0, rewardTotal - alreadySynced)
  const mergedGem = Math.max(localGem, remoteGem) + stillDue
  localStorage.setItem('lr:profile', JSON.stringify({ ...localProfile, gem: mergedGem }))
  pending.forEach(item => localStorage.setItem('rd:guild-reward:' + item.id, '1'))
  // If the network is temporarily unavailable, the normal account cloud-sync loop will retry.
  await syncPlayerSave('push').catch(() => undefined)
}

export async function transferGuildLeadership(userId: string): Promise<void> {
  await rpc('guild_transfer_leadership', { p_target: userId })
}
export async function disbandGuild(): Promise<void> { await rpc('guild_disband') }
