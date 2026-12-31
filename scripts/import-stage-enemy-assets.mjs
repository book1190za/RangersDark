import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fetchRanger } from './fetch-ranger.mjs'

const root = process.cwd()
const catalog = JSON.parse(await fs.readFile(path.join(root, 'data/reference/stage-enemy-catalog.json'), 'utf8'))
const rangerRoot = path.join(root, 'public/rangers')
const classesDir = path.join(root, 'data/game/classes')
const template = JSON.parse(await fs.readFile(path.join(rangerRoot, 'u91003-bomby/ranger.json'), 'utf8'))
const nonPlayerClassIds = new Set(['baal', 'bomby', 'della', 'jane', 'nut', 'paul', 'thor'])
const playerAssets = new Set()
for (const file of await fs.readdir(classesDir)) {
  if (!file.endsWith('.json')) continue
  const cls = JSON.parse(await fs.readFile(path.join(classesDir, file), 'utf8'))
  if (!nonPlayerClassIds.has(cls.id) && !nonPlayerClassIds.has(cls.characterId) && cls.assetVariantId) playerAssets.add(cls.assetVariantId)
}
const manifest = JSON.parse(await fs.readFile(path.join(root, 'data/game/stage-enemy-assets.json'), 'utf8'))
if (!Array.isArray(manifest) || manifest.length !== 80 || new Set(manifest).size !== 80) throw new Error('Pinned stage enemy manifest must contain exactly 80 unique IDs')
const candidates = manifest.map(id => catalog.entries.find(row => row.id === id))
if (candidates.some(row => !row)) throw new Error('Pinned stage enemy manifest contains an ID missing from the source reference catalog')
if (candidates.some(row => playerAssets.has(row.id))) throw new Error('Pinned stage enemy manifest overlaps a playable Ranger asset')

function parseClips(buf) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  let p = 0
  const u8 = () => v.getUint8(p++)
  const u16 = () => { const x = v.getUint16(p, true); p += 2; return x }
  const i16 = () => { const x = v.getInt16(p, true); p += 2; return x }
  const i32 = () => { const x = v.getInt32(p, true); p += 4; return x }
  const str = () => { const length = u16(); const value = Buffer.from(buf.buffer, buf.byteOffset + p, length).toString('ascii'); p += length; return value }
  if (i32() !== 0x2E53414D || i32() !== 1) throw new Error('invalid SAM header')
  const fps = u8()
  i32(); i32(); i32(); i32()
  const imageCount = i16()
  for (let k = 0; k < imageCount; k++) { str(); i16(); i16(); i32(); i32(); i32(); i32(); i16(); i16() }
  const REMOVE = 1, ADD = 2, MOVE = 4, NAME = 8
  const ROT = 0x4000, COLOR = 0x2000, MATRIX = 0x1000, LONG = 0x0800
  const frameCount = i16()
  const clips = {}
  let current = '_intro', count = 0
  const flush = () => { if (count) clips[current] = (clips[current] || 0) + count }
  for (let frame = 0; frame < frameCount; frame++) {
    const flags = u8()
    if (flags & REMOVE) { const n = u8(); for (let i = 0; i < n; i++) i16() }
    if (flags & ADD) { const n = u8(); for (let i = 0; i < n; i++) { i16(); u8() } }
    if (flags & MOVE) {
      const n = u8()
      for (let i = 0; i < n; i++) {
        const mf = u16() & 0xF800
        if (mf & MATRIX) { i32(); i32(); i32(); i32() } else if (mf & ROT) i16()
        if (mf & LONG) { i32(); i32() } else { i16(); i16() }
        if (mf & COLOR) { u8(); u8(); u8(); u8() }
      }
    }
    if (flags & NAME) { flush(); current = str(); count = 0 }
    count++
  }
  flush()
  return { fps, clips }
}
const exists = file => fs.access(file).then(() => true).catch(() => false)
const choose = (clips, names, fallback = null) => names.find(name => clips[name]) || fallback
const elementOf = raw => ({ '火': 'fire', '水': 'water', '木': 'wood', '暗': 'dark', '光': 'light' })[raw] || 'fire'
const categoryOf = raw => ({ '力量型': 'str', '敏捷型': 'agi', '智慧型': 'int' })[raw] || 'int'
const roleOf = category => category === 'str' ? 'tank' : category === 'agi' ? 'shooter' : 'mage'
function actionFrom(base, clips, castNames, releaseNames) {
  const release = choose(clips, releaseNames, choose(clips, ['attack', 'walk', 'idle'], 'idle'))
  const cast = choose(clips, castNames)
  const frameCount = clips[release] || 2
  return { ...structuredClone(base), cast, release, releaseFrame: Math.max(1, Math.min(frameCount - 1, Math.floor(frameCount / 2))) }
}
async function prepare(row) {
  const dir = path.join(rangerRoot, row.id)
  const required = ['body.sam', 'body.png', 'body.plist', 'thumb.png']
  let complete = (await Promise.all(required.map(name => exists(path.join(dir, name))))).every(Boolean)
  if (!complete) {
    let lastError = 'missing required sprite/animation files'
    for (let attempt = 1; attempt <= 2 && !complete; attempt++) {
      const fetched = await fetchRanger(row.id, rangerRoot)
      if (!fetched.ok) lastError = fetched.error
      complete = (await Promise.all(required.map(name => exists(path.join(dir, name))))).every(Boolean)
      if (!complete && attempt < 2) await new Promise(resolve => setTimeout(resolve, 900))
    }
    if (!complete) return { ok: false, id: row.id, reason: lastError }
  }
  try {
    const parsed = parseClips(await fs.readFile(path.join(dir, 'body.sam')))
    const attack = choose(parsed.clips, ['attack', 'normal_attack', 'n_attack', 'atk', 's_attack', 'skill1'])
    const idle = choose(parsed.clips, ['idle', 'stand', 'wait'], '_intro')
    if (!attack || !idle) return { ok: false, id: row.id, reason: 'missing idle or attack animation clip' }
    const cfg = structuredClone(template)
    cfg.id = row.id
    cfg.name = row.name || row.id
    cfg.form = 'body'
    cfg.fps = parsed.fps || 30
    cfg.element = elementOf(row.element)
    cfg.category = categoryOf(row.category)
    cfg.role = roleOf(cfg.category)
    cfg.enemyOnly = true
    cfg.approved = false
    cfg.clips = {
      idle,
      walk: choose(parsed.clips, ['walk', 'run'], idle),
      hitLight: choose(parsed.clips, ['target', 'hit', 'damage'], idle),
      hitHeavy: choose(parsed.clips, ['knockback', 'hit_heavy', 'damage'], idle),
      stun: choose(parsed.clips, ['target', 'stun', 'hit'], idle),
      die: choose(parsed.clips, ['knockback', 'die', 'dead'], idle),
    }
    cfg.actions = {
      attack: actionFrom(template.actions.attack, parsed.clips, ['attack_ready', 'normal_ready'], [attack]),
      skill1: actionFrom(template.actions.skill1, parsed.clips, ['s_attack_ready', 'skill1_ready', 'attack_ready'], ['s_attack', 'skill1', 's_attack_1', attack]),
      skill2: actionFrom(template.actions.skill2, parsed.clips, ['s2_attack_ready', 'skill2_ready', 's_attack_ready'], ['s2_attack', 'skill2', 's2_attack_1', 's_attack', attack]),
    }
    await fs.writeFile(path.join(dir, 'ranger.json'), JSON.stringify(cfg, null, 2) + '\n', 'utf8')
    const thumbHash = createHash('sha256').update(await fs.readFile(path.join(dir, 'thumb.png'))).digest('hex')
    return { ok: true, id: row.id, mode: row.sourceMode || 'hard', clips: Object.keys(parsed.clips).length, thumbHash }
  } catch (error) {
    return { ok: false, id: row.id, reason: error instanceof Error ? error.message : String(error) }
  }
}
let cursor = 0
const results = []
const seenThumbHashes = new Set()
const workers = Array.from({ length: 4 }, async () => {
  while (cursor < candidates.length && results.filter(row => row.ok).length < 80) {
    const row = candidates[cursor++]
    let result = await prepare(row)
    if (result.ok && seenThumbHashes.has(result.thumbHash)) result = { ok: false, id: row.id, reason: 'duplicate monster thumbnail; looking for a visually distinct model' }
    if (result.ok) seenThumbHashes.add(result.thumbHash)
    results.push(result)
    if (results.length % 10 === 0 || result.ok) {
      const ok = results.filter(x => x.ok).length
      console.log((result.ok ? '✓ ' : '· ') + result.id + (result.ok ? ' (' + result.clips + ' clips)' : ' — ' + result.reason) + ' [' + ok + '/80]')
    }
  }
})
await Promise.all(workers)
const selected = results.filter(row => row.ok).slice(0, 80)
if (selected.length < 80) {
  console.error('Imported only ' + selected.length + ' usable enemy assets. Failures: ' + JSON.stringify(results.filter(row => !row.ok)))
  throw new Error('Need 80 visually distinct source enemy assets; only ' + selected.length + ' have complete sprite and animation files')
}
const ids = selected.map(row => row.id)
if (new Set(ids).size !== 80) throw new Error('Enemy asset manifest contains duplicate IDs')
await fs.writeFile(path.join(root, 'data/game/stage-enemy-assets.json'), JSON.stringify(ids, null, 2) + '\n', 'utf8')
await fs.writeFile(path.join(root, 'src/lib/stageEnemyAssets.generated.ts'), '/** Generated by scripts/import-stage-enemy-assets.mjs before campaign builds. */\nexport const STAGE_ENEMY_ASSET_IDS = ' + JSON.stringify(ids) + ' as const\n', 'utf8')
console.log('Imported 80 unique official Hard/Extreme stage enemy assets; every asset is marked enemyOnly=true and approved=false.')
