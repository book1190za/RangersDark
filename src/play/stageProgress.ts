import { useEffect, useState } from 'react'

const KEY = 'rangerepic:stage-clears'
const LEGACY_KEY = 'rangerepic:stage-stars'
export type StageClears = Record<string, boolean>

function load(): StageClears {
  try {
    // Migrate old star scores into simple clear flags so existing stage unlocks remain intact.
    const raw = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY) ?? '{}') as Record<string, unknown>
    return Object.fromEntries(Object.entries(raw).flatMap(([id, value]) =>
      (value === true || (typeof value === 'number' && Number.isFinite(value) && value > 0)) ? [[id, true]] : []))
  } catch {
    return {}
  }
}

let state: StageClears = load()
const listeners = new Set<(clears: StageClears) => void>()

function publish(next: StageClears): void {
  state = next
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* persistence is optional */ }
  for (const listener of listeners) listener(next)
}

export function useStageClears(): StageClears {
  const [clears, setClears] = useState(state)
  useEffect(() => {
    listeners.add(setClears)
    setClears(state)
    return () => { listeners.delete(setClears) }
  }, [])
  return clears
}

/** Mark a stage as cleared. A clear is binary; there is no star rating. */
export function recordStageClear(stageId: string): void {
  if (state[stageId]) return
  publish({ ...state, [stageId]: true })
}

/** Replace the local cache with the authenticated server-owned campaign clear list. */
export function syncStageClears(stageIds: string[]): void {
  try {
    const backupKey = 'rangerepic:legacy-stage-clears-before-server'
    const existing = localStorage.getItem(KEY)
    const legacy = localStorage.getItem(LEGACY_KEY)
    if ((existing || legacy) && !localStorage.getItem(backupKey)) localStorage.setItem(backupKey, JSON.stringify({ clears: existing, stars: legacy }))
  } catch { /* preserve the ability to play if local backup storage is unavailable */ }
  const next = Object.fromEntries([...new Set(stageIds.filter(id => typeof id === 'string' && id.length > 0))].map(id => [id, true]))
  publish(next)
}
