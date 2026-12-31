// Import a curated set of NORMAL, non-monster LINE Rangers as playable heroes.
// Runs after catalog:sync in the Pages build. Collaboration units are never touched.
import fs from 'node:fs/promises'
import path from 'node:path'
import { fetchRanger } from './fetch-ranger.mjs'
import { validateCharacter, validateClass } from './gameplay-schema.mjs'

const root = process.cwd()
const catalog = JSON.parse(await fs.readFile(path.join(root, 'public/ranger-catalog/index.json'), 'utf8'))
const rangerTemplate = JSON.parse(await fs.readFile(path.join(root, 'public/rangers/u1138h-james/ranger.json'), 'utf8'))
const characterTemplate = JSON.parse(await fs.readFile(path.join(root, 'data/game/characters/cony.json'), 'utf8'))
const classTemplate = JSON.parse(await fs.readFile(path.join(root, 'data/game/classes/cony.json'), 'utf8'))

// These are regular LINE Rangers from the normal roster: human/hero-costume characters,
// not creatures, monsters, pets, or collaboration IP.
const picks = [
  { en: 'Biker gang Xan', th: 'แซนแก๊งมอเตอร์ไซค์', role: 'fighter' },
  { en: 'Power Girl Renee', th: 'เรเน่สาวพลัง', role: 'fighter' },
  { en: 'Karate CHICHI', th: 'ชิชินักคาราเต้', role: 'fighter' },
  { en: 'Ice CHERINA', th: 'เชริน่าน้ำแข็ง', role: 'mage' },
  { en: 'Freelancer Dwight', th: 'ดไวท์ฟรีแลนซ์', role: 'shooter' },
  { en: 'Native American Jessica', th: 'เจสสิก้าชนพื้นเมือง', role: 'support' },
  { en: 'Martial Artist Simon', th: 'ไซมอนนักสู้', role: 'assassin' },
  { en: 'Sakura Ninja Luis', th: 'หลุยส์นินจาซากุระ', role: 'assassin' },
]
const roleCategory = { fighter: 'str', shooter: 'agi', assassin: 'agi', mage: 'int', support: 'int', tank: 'str' }
const roleNames = { fighter: 'Fighter', shooter: 'Shooter', assassin: 'Assassin', mage: 'Mage', support: 'Support', tank: 'Tank' }
const elementMap = { wood: 'wood', fire: 'fire', water: 'water', light: 'light', dark: 'dark' }
const safeId = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
const findEntry = name => catalog.entries.find(e => String(e.name?.en || '').trim().toLowerCase() === name.toLowerCase())
const results = []

for (const pick of picks) {
  const entry = findEntry(pick.en)
  if (!entry) throw new Error('Normal Ranger not found in current catalog: ' + pick.en)
  const id = entry.id
  if (/mha|collab|collaboration/i.test(id)) throw new Error('Refusing collaboration unit: ' + id)
  const fetched = await fetchRanger(id, path.join(root, 'public/rangers'))
  if (!fetched.ok) throw new Error('Could not import original sprite for ' + pick.en + ' (' + id + '): ' + fetched.error)
  const dir = path.join(root, 'public/rangers', id)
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
    description: 'Regular LINE Rangers hero. Original character sprite and animation assets; not a monster or collaboration unit.',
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
  const sourceSkill = (entry.skills || []).find(s => s && (s.name?.en || s.description?.en)) || {}
  const desc = sourceSkill.description?.en || 'A signature Ranger attack.'
  const skillName = sourceSkill.name?.en || 'Hero Signature'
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
      attack: attack,
      critRate: ['assassin', 'shooter'].includes(pick.role) ? 18 : 10,
      critDamage: 3,
      hitRate: 100,
    },
    normalAttack: { target: 'single', hits: 1, description: 'โจมตีศัตรู 1 ตัว', animation: 'attack', skillGaugeGain: 5 },
    normalSupport: { target: 'singleAlly', description: 'ช่วยป้องกันเพื่อนร่วมทีม', animation: 'skill2', effects: [{ type: 'shield', value: 5, duration: 1 }] },
    skill: {
      name: skillName,
      description: desc,
      animation: 'skill1',
      target: { side: 'enemy', count: 'all', selector: 'random' },
      effects: [{ type: 'damage', value: attack, hits: 1 }],
    },
    abilities: [],
  }
  const classErrors = validateClass(classDoc, classId)
  if (classErrors.length) throw new Error(classId + ': ' + classErrors.join('; '))
  await fs.writeFile(path.join(root, 'data/game/classes', classId + '.json'), JSON.stringify(classDoc, null, 2) + '\n')
  results.push({ id, characterId, classId, name: pick.en, element, role: pick.role, grade: entry.grade })
}

const manifest = {
  schemaVersion: 1,
  status: 'playable',
  source: 'LINE Rangers normal roster',
  generatedAt: new Date().toISOString(),
  count: results.length,
  characters: results,
}
await fs.writeFile(path.join(root, 'public/ranger-catalog/regular-playable.json'), JSON.stringify(manifest, null, 2) + '\n')
console.log('Imported ' + results.length + ' normal human/hero-style LINE Rangers with original sprite animations.')
