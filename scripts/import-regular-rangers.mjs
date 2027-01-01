// Import normal-gacha, non-monster LINE Rangers with source-verified skills.
// Runs after catalog:sync in the Pages build. Collaboration units are never touched.
import fs from 'node:fs/promises'
import path from 'node:path'
import { fetchRanger } from './fetch-ranger.mjs'
import { IMPLEMENTED_EFFECT_TYPES, validateCharacter, validateClass } from './gameplay-schema.mjs'

const root = process.cwd()
const catalog = JSON.parse(await fs.readFile(path.join(root, 'public/ranger-catalog/index.json'), 'utf8'))
const rangerTemplate = JSON.parse(await fs.readFile(path.join(root, 'public/rangers/u1138h-james/ranger.json'), 'utf8'))
const characterTemplate = JSON.parse(await fs.readFile(path.join(root, 'data/game/characters/cony.json'), 'utf8'))
const classTemplate = JSON.parse(await fs.readFile(path.join(root, 'data/game/classes/cony.json'), 'utf8'))

// All eight picks are in LINE Rangers' Normal Gacha; every source skill is mapped to a supported turn-based effect.
// Do not substitute monsters, mascots, collaboration characters, or unevolved variants without skill data.
const picks = [
  { en: 'Hero Duncan', th: 'ฮีโร่ดันแคน', role: 'mage' },
  { en: 'Biker gang Xan', th: 'แซนแก๊งมอเตอร์ไซค์', role: 'fighter' },
  { en: 'Karate CHICHI', th: 'ชิชินักคาราเต้', role: 'fighter' },
  { en: 'Ice CHERINA', th: 'เชริน่าน้ำแข็ง', role: 'mage' },
  { en: 'Freelancer Dwight', th: 'ดไวท์ฟรีแลนซ์', role: 'support' },
  { en: 'Rocker ALICE', th: 'อลิซร็อกเกอร์', role: 'mage' },
  { en: 'Archangel Luke', th: 'ลุคอัครทูตสวรรค์', role: 'mage' },
  { en: 'Lifeguard Bernard', th: 'เบอร์นาร์ดไลฟ์การ์ด', role: 'fighter' },

]
const roleCategory = { fighter: 'str', shooter: 'agi', assassin: 'agi', mage: 'int', support: 'int', tank: 'str' }
const roleNames = { fighter: 'Fighter', shooter: 'Shooter', assassin: 'Assassin', mage: 'Mage', support: 'Support', tank: 'Tank' }
const elementMap = { wood: 'wood', fire: 'fire', water: 'water', light: 'light', dark: 'dark' }
const safeId = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
const findEntry = name => catalog.entries.find(e => String(e.name?.en || '').trim().toLowerCase() === name.toLowerCase())

function sourceSkillToGameplay(skill, rangerName) {
  if (!skill?.code || !skill?.name?.en || !skill?.description?.en) {
    throw new Error(rangerName + ' has no complete source skill record; refusing to invent one')
  }
  const description = String(skill.description.en)
  const effects = []
  const heal = description.match(/HP\s+recovers\s+([\d.]+)%\/sec\s+for\s+(\d+)\s*sec/i)
  const damage = description.match(/ATK\s*[×x]\s*([\d.]+)%\s*(?:Area\s*)?Damage(?:\s*per\s*sec)?/i)
  const dot = /Area\s+Damage\s+per\s+sec/i.test(description)
  const dotDuration = description.match(/per\s+sec\s*\((\d+)\s*sec\)/i)
  const stun = description.match(/Stun\s*\((\d+)\s*sec\)/i)
  const slow = description.match(/Move Speed\s+([\d.]+)%\s+Down,(?:\\n|\s)*Attack Speed\s+([\d.]+)%\s+Down\s*\((\d+)\s*sec\)/i)

  if (heal) {
    effects.push({ type: 'heal', value: Number(heal[1]), duration: Number(heal[2]), targetSide: 'ally' })
  }
  if (damage) {
    effects.push({
      type: dot ? 'damageOverTime' : 'damage',
      value: Number(damage[1]),
      ...(dot ? { duration: Number(dotDuration?.[1] || 1) } : {}),
      targetSide: 'enemy',
    })
  }
  if (stun) effects.push({ type: 'stun', value: 100, duration: Number(stun[1]), targetSide: 'enemy' })
  if (slow) {
    // RangerEpic is turn-based: the original move-speed and attack-speed reductions
    // are represented by its single turn-speed debuff; the full source text stays attached.
    effects.push({ type: 'speedDown', value: Number(slow[1]), duration: Number(slow[3]), targetSide: 'enemy' })
  }

  // These eight selected source records are deliberately restricted to effects supported by the battle engine.
  // Unknown source effects fail the build instead of being silently replaced with generic damage or buffs.
  const bulletLines = description.match(/\*/g) || []
  const expectedEffectCount = bulletLines.length
  if (!effects.length || effects.length !== expectedEffectCount) {
    throw new Error(rangerName + ' source skill contains unsupported or unmapped mechanics: ' + description)
  }
  const targetSide = heal ? 'ally' : 'enemy'
  const isArea = /Area\s+Damage/i.test(description)
  return {
    name: skill.name.en,
    description: skill.description.th || skill.description.en,
    animation: 'skill1',
    target: {
      side: targetSide,
      count: isArea ? 'all' : 1,
      selector: targetSide === 'ally' ? 'lowestHp' : 'random',
    },
    effects,
    source: {
      provider: 'LINE Rangers reference catalog',
      code: skill.code,
      name: skill.name,
      cooldownSec: skill.cooldownSec ?? null,
      probability: skill.probability ?? null,
      range: skill.range ?? null,
      description: skill.description,
      raw: skill.source ?? null,
    },
  }
}

async function saveSkillIcon(skill, rangerId, rangerDir) {
  const iconFile = path.basename(String(skill.source?.iconResourcePath || `skill_icon_${skill.code}.png`))
  if (!iconFile.toLowerCase().endsWith('.png')) return null
  const iconDir = path.join(rangerDir, 'icons')
  const iconPath = path.join(iconDir, iconFile)
  try {
    await fs.access(iconPath)
    return `rangers/${rangerId}/icons/${iconFile}`
  } catch { /* download the source skill icon */ }
  try {
    const response = await fetch(`https://rangers.lerico.net/res/skill_icon/${iconFile}`)
    if (!response.ok) return null
    await fs.mkdir(iconDir, { recursive: true })
    await fs.writeFile(iconPath, Buffer.from(await response.arrayBuffer()))
    return `rangers/${rangerId}/icons/${iconFile}`
  } catch {
    return null
  }
}

const results = []
for (const pick of picks) {
  const entry = findEntry(pick.en)
  if (!entry) throw new Error('Normal Gacha Ranger not found in current catalog: ' + pick.en)
  const id = entry.id
  if (/mha|collab|collaboration/i.test(id)) throw new Error('Refusing collaboration unit: ' + id)
  const sourceSkill = (entry.skills || []).find(s => s && s.code && s.name?.en && s.description?.en)
  const gameplaySkill = sourceSkillToGameplay(sourceSkill, pick.en)

  const fetched = await fetchRanger(id, path.join(root, 'public/rangers'))
  if (!fetched.ok) throw new Error('Could not import original sprite for ' + pick.en + ' (' + id + '): ' + fetched.error)
  const dir = path.join(root, 'public/rangers', id)
  const skillIcon = await saveSkillIcon(sourceSkill, id, dir)
  if (skillIcon) gameplaySkill.icon = skillIcon
  const files = await fs.readdir(dir)
  const required = ['body.sam', 'body.png', 'body.plist', 'thumb.png']
  const missing = required.filter(f => !files.includes(f))
  if (missing.length) throw new Error(id + ' is missing original animation files: ' + missing.join(', '))

  const characterId = 'regular_' + safeId(pick.en)
  const element = elementMap[entry.element] || 'wood'
  const category = entry.category || roleCategory[pick.role]
  const names = {
    en: pick.en,
    th: pick.th,
    zh: entry.name?.zh || pick.en,
    jp: entry.name?.zh || pick.en,
  }
  const characterDoc = {
    ...characterTemplate,
    id: characterId,
    names,
    description: 'Normal Gacha LINE Ranger. Original character sprite, animation, and source-documented skill mechanics.',
  }
  const characterErrors = validateCharacter(characterDoc, characterId)
  if (characterErrors.length) throw new Error(characterId + ': ' + characterErrors.join('; '))
  await fs.writeFile(path.join(root, 'data/game/characters', characterId + '.json'), JSON.stringify(characterDoc, null, 2) + '\n')

  const ranger = {
    ...rangerTemplate,
    id,
    name: pick.th,
    element,
    category,
    role: pick.role,
    approved: true,
  }
  await fs.writeFile(path.join(dir, 'ranger.json'), JSON.stringify(ranger, null, 2) + '\n')

  const attack = Math.max(120, Math.min(360, Math.round((Number(entry.stats?.atk || 30000) / 30000) * 180)))
  const classId = characterId
  const classDoc = {
    ...classTemplate,
    id: classId,
    characterId,
    assetVariantId: id,
    role: roleNames[pick.role],
    names,
    stats: {
      hp: Math.max(850, Math.min(2200, Math.round(900 + Math.log10(Math.max(1, Number(entry.stats?.hp || 100000))) * 220))),
      attack,
      critRate: pick.role === 'shooter' ? 18 : 10,
      critDamage: 3,
      hitRate: 100,
    },
    normalAttack: { target: 'single', hits: 1, description: 'โจมตีศัตรู 1 ตัว', animation: 'attack', skillGaugeGain: 5 },
    // The source forms here have one documented skill. Do not invent a second ally-shield skill.
    normalSupport: { target: 'singleAlly', description: '', animation: 'skill2', effects: [] },
    skill: gameplaySkill,
    skillEnabled: gameplaySkill.effects.length > 0 && gameplaySkill.effects.every(effect => IMPLEMENTED_EFFECT_TYPES.includes(effect.type)),
    abilities: [],
  }
  const classErrors = validateClass(classDoc, classId)
  if (classErrors.length) throw new Error(classId + ': ' + classErrors.join('; '))
  await fs.writeFile(path.join(root, 'data/game/classes', classId + '.json'), JSON.stringify(classDoc, null, 2) + '\n')
  results.push({
    id, characterId, classId, name: pick.en, element, role: pick.role, grade: entry.grade,
    skillCode: sourceSkill.code, skillName: sourceSkill.name.en,
  })
}

const manifest = {
  schemaVersion: 2,
  status: 'playable',
  source: 'LINE Rangers Normal Gacha roster',
  generatedAt: new Date().toISOString(),
  count: results.length,
  characters: results,
}
await fs.writeFile(path.join(root, 'public/ranger-catalog/regular-playable.json'), JSON.stringify(manifest, null, 2) + '\n')
console.log('Imported ' + results.length + ' Normal Gacha Rangers with source-mapped skills and original sprite animations.')
