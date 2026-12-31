/** Explicit test-only reset helper. Never run automatically in a player session. */
const RESET_KEY = 'rangerepic:test-save-reset'
const RESET_VERSION = '2026-12-31-gacha-rates'
const PLAYER_SAVE_KEYS = [
  'lr:profile',
  'lr:collection',
  'lr:formation',
  'rangerepic:classes:v1',
]

export function resetCurrentTestPlayerSave(): void {
  try {
    if (localStorage.getItem(RESET_KEY) === RESET_VERSION) return
    for (const key of PLAYER_SAVE_KEYS) localStorage.removeItem(key)
    localStorage.setItem(RESET_KEY, RESET_VERSION)
  } catch {
    // Storage may be unavailable (private browsing/quota restrictions); gameplay can still start fresh in memory.
  }
}

