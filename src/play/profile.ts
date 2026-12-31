// Persistent local player profile: currencies, account progression and timed feather recovery.
export interface Profile {
  name: string
  level: number
  exp: number
  gold: number
  gem: number
  energy: number
  energyMax: number
  energyUpdatedAt: number
}

const KEY = 'lr:profile'
export const BASE_ENERGY_MAX = 64
export const ENERGY_PER_LEVEL = 2
export const ENERGY_REGEN_INTERVAL_MS = 10 * 60 * 1000

export const DEFAULT_PROFILE: Profile = {
  name: 'Commander',
  level: 1,
  exp: 0,
  gold: 5000,
  gem: 100,
  energy: BASE_ENERGY_MAX,
  energyMax: BASE_ENERGY_MAX,
  energyUpdatedAt: Date.now(),
}

export const expToNext = (level: number): number => 100 + Math.max(0, level - 1) * 80
export const energyMaxForLevel = (level: number): number =>
  BASE_ENERGY_MAX + Math.max(0, Math.floor(level) - 1) * ENERGY_PER_LEVEL

/** Apply elapsed wall-clock time; recovery continues while the browser is closed. */
export function recoverEnergy(profile: Profile, now = Date.now()): Profile {
  const max = energyMaxForLevel(profile.level)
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
      const max = energyMaxForLevel(level)
      const migrated: Profile = {
        ...DEFAULT_PROFILE,
        ...raw,
        level,
        exp: Math.max(0, Math.floor(Number(raw.exp) || 0)),
        gold: Math.max(0, Math.floor(Number(raw.gold) || 0)),
        gem: Math.max(0, Math.floor(Number(raw.gem) || 0)),
        energy: Math.max(0, Math.min(max, Math.floor(Number(raw.energy ?? max)))),
        energyMax: max,
        energyUpdatedAt: Number(raw.energyUpdatedAt) || Date.now(),
      }
      return recoverEnergy(migrated)
    }
  } catch { /* invalid local save: use a fresh profile */ }
  return { ...DEFAULT_PROFILE }
}

export function saveProfile(profile: Profile): void {
  try { localStorage.setItem(KEY, JSON.stringify(profile)) } catch { /* local save may be unavailable */ }
}

export function addAccountExp(profile: Profile, amount: number): Profile {
  let level = Math.max(1, profile.level)
  let exp = Math.max(0, profile.exp) + Math.max(0, Math.floor(amount))
  while (exp >= expToNext(level)) {
    exp -= expToNext(level)
    level += 1
  }
  const energyMax = energyMaxForLevel(level)
  return { ...profile, level, exp, energyMax, energy: Math.min(energyMax, profile.energy + (energyMax - profile.energyMax)) }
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
