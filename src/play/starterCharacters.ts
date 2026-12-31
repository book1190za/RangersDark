export const STARTER_CHARACTER_IDS = ['brown', 'cony', 'james'] as const

/**
 * Return only missing starter IDs, and only when all three have a playable
 * catalog entry. Existing collection ownership is preserved.
 */
export function starterCharactersToGrant(availableIds: string[], ownedIds: string[] = []): string[] {
  const available = new Set(availableIds)
  if (!STARTER_CHARACTER_IDS.every(id => available.has(id))) return []
  const owned = new Set(ownedIds)
  return STARTER_CHARACTER_IDS.filter(id => !owned.has(id))
}
