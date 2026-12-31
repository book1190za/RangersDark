/** One-time reset for the current public test build. Player saves are browser-local, not server accounts. */
const RESET_KEY = 'rangerepic:test-save-reset'
const RESET_VERSION = '2026-12-31-gacha-rates'
const PLAYER_SAVE_KEYS = [
  'lr:profile',
  'lr:collection',
  'lr:formation',
  'rangerepic:classes:v1',
]

export function if (typeof window !== 'undefined') resetCurrentTestPlayerSave(): void {
  try {
    if (localStorage.getItem(RESET_KEY) === RESET_VERSION) return
    for (const key of PLAYER_SAVE_KEYS) localStorage.removeItem(key)
    localStorage.setItem(RESET_KEY, RESET_VERSION)
  } catch {
    // Storage may be unavailable (private browsing/quota restrictions); gameplay can still start fresh in memory.
  }
}

// Run before profile/collection modules read their stores.
resetCurrentTestPlayerSave()
