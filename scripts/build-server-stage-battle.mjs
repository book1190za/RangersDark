import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const ELEMENTS = new Set(['fire', 'water', 'wood', 'light', 'dark'])

/**
 * Backfill legacy GameplayClass records from their linked Ranger asset metadata.
 * Explicitly authored elements always win; missing/unavailable assets remain neutral.
 * The Edge Function and browser both consume this same generated static catalog.
 */
async function backfillGameplayClassElements() {
  const catalogPath = path.resolve('public/gameplay/index.json')
  let catalog
  try {
    catalog = JSON.parse(await readFile(catalogPath, 'utf8'))
  } catch (error) {
    if (error?.code === 'ENOENT') {
      console.log('Gameplay element backfill skipped: static catalog is not present in this build.')
      return
    }
    throw error
  }
  if (!Array.isArray(catalog.classes)) {
    throw new Error('Gameplay catalog is missing its classes array; cannot backfill elements safely.')
  }

  let updated = 0
  const configs = new Map()
  await Promise.all(catalog.classes.map(async cls => {
    if (cls.element && ELEMENTS.has(cls.element)) return
    if (!cls.assetVariantId) return
    let element = configs.get(cls.assetVariantId)
    if (element === undefined) {
      try {
        const configPath = path.resolve('public/rangers', cls.assetVariantId, 'ranger.json')
        const config = JSON.parse(await readFile(configPath, 'utf8'))
        element = ELEMENTS.has(config.element) ? config.element : null
      } catch {
        element = null
      }
      configs.set(cls.assetVariantId, element)
    }
    if (element) {
      cls.element = element
      updated += 1
    }
  }))

  if (updated > 0) {
    await writeFile(catalogPath, JSON.stringify(catalog, null, 2) + '\\n', 'utf8')
  }
  console.log(`Gameplay element backfill: ${updated} existing classes updated; explicit elements preserved.`)
}

await backfillGameplayClassElements()

const outfile = path.resolve('public/engine/server-stage-battle.js')
await mkdir(path.dirname(outfile), { recursive: true })
await build({
  entryPoints: ['src/play/stageBattleSimulation.ts'],
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  minify: true,
  treeShaking: true,
  alias: { '@': path.resolve('src') },
  outfile,
})
console.log('Server campaign replay engine bundled for Edge Functions')
