import fs from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const catalogPath = path.join(root, 'public/ranger-catalog/index.json')
const rangerRoot = path.join(root, 'public/rangers')
const classRoot = path.join(root, 'data/game/classes')
const characterRoot = path.join(root, 'data/game/characters')
const readJson = async file => JSON.parse(await fs.readFile(file, 'utf8'))
const exists = async file => fs.access(file).then(() => true).catch(() => false)
const catalog = await readJson(catalogPath)
const classFiles = (await fs.readdir(classRoot)).filter(f => f.endsWith('.json'))
const characterFiles = new Set((await fs.readdir(characterRoot)).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)))
const classes = []
for (const file of classFiles) {
  const row = await readJson(path.join(classRoot, file))
  classes.push({ id: row.id, characterId: row.characterId, assetVariantId: row.assetVariantId })
}
const classesByAsset = new Map()
for (const row of classes) {
  const list = classesByAsset.get(row.assetVariantId) || []
  list.push(row)
  classesByAsset.set(row.assetVariantId, list)
}
const assetDirs = (await fs.readdir(rangerRoot, { withFileTypes: true })).filter(x => x.isDirectory()).map(x => x.name)
const rows = []
for (const entry of catalog.entries) {
  const dir = path.join(rangerRoot, entry.id)
  const files = {
    bodyPng: await exists(path.join(dir, 'body.png')),
    bodyPlist: await exists(path.join(dir, 'body.plist')),
    bodySam: await exists(path.join(dir, 'body.sam')),
    thumbnail: await exists(path.join(dir, 'thumb.png')),
    gameData: await exists(path.join(dir, 'gamedata.json')),
  }
  const variants = classesByAsset.get(entry.id) || []
  const gameplayClasses = variants.filter(v => characterFiles.has(v.characterId))
  const artworkReady = files.bodyPng && files.thumbnail
  const animationReady = files.bodyPlist && files.bodySam
  const gameplayReady = artworkReady && animationReady && gameplayClasses.length > 0
  const status = gameplayReady ? 'playable-reference' : artworkReady || animationReady ? 'assets-partial' : 'data-only'
  rows.push({
    id: entry.id, name: entry.name, grade: entry.grade, element: entry.element, category: entry.category,
    dataReady: Boolean(entry.stats && (entry.stats.hp || entry.stats.atk) && Array.isArray(entry.skills)),
    artworkReady, animationReady, gameDataReady: files.gameData, gameplayReady,
    gameplayClassIds: gameplayClasses.map(v => v.id), files, status, release: 'unreleased', enabled: false,
  })
}
const summary = {
  schemaVersion: 1, generatedAt: new Date().toISOString(), sourceCount: catalog.entries.length,
  uniqueUnitVariants: new Set(rows.map(r => r.id)).size, assetFolders: assetDirs.length,
  gameplayClassDefinitions: classes.length, gameplayCharacterDefinitions: characterFiles.size,
  dataReady: rows.filter(r => r.dataReady).length, artworkReady: rows.filter(r => r.artworkReady).length,
  animationReady: rows.filter(r => r.animationReady).length, gameplayReady: rows.filter(r => r.gameplayReady).length,
  missingArtwork: rows.filter(r => !r.artworkReady).length, missingAnimation: rows.filter(r => !r.animationReady).length,
  missingGameplay: rows.filter(r => !r.gameplayReady).length,
  note: 'Readiness audit only. Every source Ranger remains unreleased and disabled. Gameplay-ready means a complete local sprite/animation asset set and an authored gameplay class/character definition; it does not authorize release.',
  entries: rows,
}
await fs.writeFile(path.join(path.dirname(catalogPath), 'readiness.json'), JSON.stringify(summary, null, 2) + '\n')
console.log('Ranger readiness: ' + summary.gameplayReady + '/' + summary.sourceCount + ' gameplay-ready; ' + summary.artworkReady + ' with artwork; ' + summary.animationReady + ' with animation; ' + summary.missingGameplay + ' still missing gameplay integration.')
