// Character artwork frame variant lookup. Star grades and star-rating UI were removed.
export type Evolution = 'normal' | 'ultra' | 'hyper'

/** Keep the source artwork's frame variant without exposing a star rating. */
export function evolutionOf(id: string): Evolution {
  const match = id.match(/^u\d+([euh])/i)
  const code = match?.[1].toLowerCase()
  return code === 'h' ? 'hyper' : code === 'u' ? 'ultra' : 'normal'
}
