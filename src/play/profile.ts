
// Persistent local player profile: currencies, account progression and timed feather recovery.
export interface Profile {
  name: string
  level: number
  accountTier: number
  exp: number
  gold: number
  gem: number
  energy: number
  energyMax: number
  energyUpdatedAt: number
  /** Reward IDs atomically credited into this local profile. */
  processedGuildRewardIds: string[]
}

const KEY = 'lr:profile'
export const BASE_ENERGY_MAX = 64
export const ENERGY_PER_LEVEL = 2
export const LEVELS_PER_TIER = 100
export const FEATHER_MILESTONE_LEVEL = 10
export const FEATHER_MILESTONE_REWARD = 5
export const FEATHER_TIER_UP_REWARD = 20
export const ACCOUNT_RANKS = ['มือใหม่', 'ฝึกหัด', 'นักสู้', 'นักรบ', 'ผู้กล้า', 'ยอดฝีมือ', 'อัศวิน', 'จอมยุทธ์', 'วีรชน', 'ตำนาน'] as const

export function accountRank(tier: number): { name: string; index: number } {
  const index = Math.max(0, Math.floor(tier))
  if (index < ACCOUNT_RANKS.length) return { name: ACCOUNT_RANKS[index], index }
  return { name: `ตำนาน ★${index - ACCOUNT_RANKS.length + 1}`, index }
}
export const ENERGY_REGEN_INTERVAL_MS = 10 * 60 * 1000

export const DEFAULT_PROFILE: Profile = {
  name: 'Commander',
  level: 1,
  accountTier: 0,
  exp: 0,
  gold: 5000,
  gem: 0,
  energy: BASE_ENERGY_MAX,
  energyMax: BASE_ENERGY_MAX,
  energyUpdatedAt: Date.now(),
  processedGuildRewardIds: [],
}

export const expToNext = (level: number): number => 100 + Math.max(0, level - 1) * 80
export const totalAccountLevel = (level: number, tier = 0): number => Math.max(1, Math.floor(level)) + Math.max(0, Math.floor(tier)) * LEVELS_PER_TIER
export const energyMaxForLevel = (level: number, tier = 0): number =>
  BASE_ENERGY_MAX + (totalAccountLevel(level, tier) - 1) * ENERGY_PER_LEVEL

/** Apply elapsed wall-clock time; recovery continues while the browser is closed. */
export function recoverEnergy(profile: Profile, now = Date.now()): Profile {
  const max = energyMaxForLevel(profile.level, profile.accountTier)
  const current = Math.max(0, Math.min(max, Math.floor(profile.energy || 0)))
  if (current >= max) return { ...profile, energy: max, energyMax: max, energyUpdatedAt: now }
  const last = Math.min(now, Math.max(0, Number(profile.energyUpdatedAt) || now))
  const elapsed = Math.max(0, now - last)
  const gained = Math.floor(elapsed / ENERGY_REGEN_INTERVAL_MS)
  if (gained <= 0) return { ...profile, energy: current, energyMax: max }
  const energy = Math.min(max, current + gained)
  const energyUpdatedAt = energy >= max ? now : last + gained * ENERGY_REGEN_INTERVAL_MS
  return { ...profile, energy, energyMax: max, energyUpdatedAt }
}

export function loadProfile(): Profile {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Profile> | null
    if (raw && typeof raw === 'object') {
      const level = Math.max(1, Math.floor(Number(raw.level) || 1))
      const accountTier = Math.max(0, Math.floor(Number(raw.accountTier) || 0))
      const max = energyMaxForLevel(level, accountTier)
      const migrated: Profile = {
        ...DEFAULT_PROFILE,
        ...raw,
        level,
        accountTier,
        exp: Math.max(0, Math.floor(Number(raw.exp) || 0)),
        gold: Math.max(0, Math.floor(Number(raw.gold) || 0)),
        gem: Math.max(0, Math.floor(Number(raw.gem) || 0)),
        energy: Math.max(0, Math.min(max, Math.floor(Number(raw.energy ?? max)))),
        energyMax: max,
        energyUpdatedAt: Number(raw.energyUpdatedAt) || Date.now(),
        processedGuildRewardIds: Array.isArray(raw.processedGuildRewardIds)
          ? [...new Set(raw.processedGuildRewardIds.filter((id): id is string => typeof id === 'string' && id.length > 0))].slice(-5000)
          : [],
      }
      const recovered = recoverEnergy(migrated)
      return recovered
    }
  } catch { /* invalid local save: use a fresh profile */ }
  return { ...DEFAULT_PROFILE }
}

/** Keep a one-time copy of the pre-server local wallet before applying the account snapshot. */
export function backupLegacyProfile(): void {
  try {
    const backupKey = 'lr:legacy-profile-before-server'
    const raw = localStorage.getItem(KEY)
    if (raw && !localStorage.getItem(backupKey)) localStorage.setItem(backupKey, raw)
  } catch { /* backups are best-effort; server data remains authoritative */ }
}

/** Apply a verified server profile without discarding the player's previous local save. */
export function applyServerProfile(profile: {
  display_name?: string | null; level: number; account_tier: number; exp: number
  gold: number; gems: number; energy: number; energy_max: number; energy_updated_at: string
}): Profile {
  backupLegacyProfile()
  const current = loadProfile()
  return saveProfile({
    ...current,
    name: profile.display_name || current.name,
    level: profile.level,
    accountTier: profile.account_tier,
    exp: profile.exp,
    gold: profile.gold,
    gem: profile.gems,
    energy: profile.energy,
    energyMax: profile.energy_max,
    energyUpdatedAt: Date.parse(profile.energy_updated_at) || Date.now(),
  }) ? loadProfile() : current
}

export function saveProfile(profile: Profile): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(profile)); return true } catch { return false }
}

export function addAccountExp(profile: Profile, amount: number): Profile {
  let level = Math.max(1, profile.level)
  let accountTier = Math.max(0, profile.accountTier || 0)
  let exp = Math.max(0, profile.exp) + Math.max(0, Math.floor(amount))
  let bonusFeathers = 0
  while (exp >= expToNext(level)) {
    exp -= expToNext(level)
    level += 1
    if (level > LEVELS_PER_TIER) {
      accountTier += 1
      level = 1
      bonusFeathers += FEATHER_TIER_UP_REWARD
    } else if (level % FEATHER_MILESTONE_LEVEL === 0) {
      bonusFeathers += FEATHER_MILESTONE_REWARD
    }
  }
  const energyMax = energyMaxForLevel(level, accountTier)
  const capacityIncrease = Math.max(0, energyMax - profile.energyMax)
  return { ...profile, level, accountTier, exp, energyMax, energy: Math.min(energyMax, profile.energy + capacityIncrease + bonusFeathers) }
}

export function energyCostForStage(chapter: number): number {
  return 1 + Math.floor(Math.max(0, chapter - 1) / 3)
}

export function spendEnergy(profile: Profile, amount: number, now = Date.now()): Profile | null {
  const current = recoverEnergy(profile, now)
  const cost = Math.max(0, Math.floor(amount))
  if (current.energy < cost) return null
  return { ...current, energy: current.energy - cost, energyUpdatedAt: current.energy >= current.energyMax ? now : current.energyUpdatedAt }
}

export function energyTimeToNext(profile: Profile, now = Date.now()): number {
  const current = recoverEnergy(profile, now)
  if (current.energy >= current.energyMax) return 0
  const elapsed = Math.max(0, now - current.energyUpdatedAt)
  return Math.max(0, ENERGY_REGEN_INTERVAL_MS - (elapsed % ENERGY_REGEN_INTERVAL_MS))
}

export function fmtNum(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(/\\.0$/, '') + 'M'
  if (n >= 100_000) return Math.round(n / 1000) + 'K'
  return n.toLocaleString('en-US')
}
