/** First public roster: core, non-collaboration Rangers only. */
export const RELEASED_CHARACTER_IDS = [
  'brown',
  'cony',
  'james',
  'moon',
  'jessica',
  'sally',
] as const

const RELEASED = new Set<string>(RELEASED_CHARACTER_IDS)

export function isReleasedCharacter(characterId: string): boolean {
  return RELEASED.has(characterId)
}
