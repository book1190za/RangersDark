// Import the MHA collaboration as real RangerEpic gameplay characters.
// Run after fetch-mha-assets.mjs has downloaded the original SAM resources.
import fs from 'node:fs/promises'
import path from 'node:path'
import { validateCharacter, validateClass } from './gameplay-schema.mjs'

const root = process.cwd()
const catalog = JSON.parse(await fs.readFile(path.join(root, 'public/mha-collab/catalog.json'), 'utf8'))
const rangerTemplate = JSON.parse(await fs.readFile(path.join(root, 'public/rangers/u1137h-cony/ranger.json'), 'utf8'))
const characterTemplate = JSON.parse(await fs.readFile(path.join(root, 'data/game/characters/cony.json'), 'utf8'))
const classTemplate = JSON.parse(await fs.readFile(path.join(root, 'data/game/classes/cony.json'), 'utf8'))
const roleByKey = { deku: 'fighter', bakugo: 'shooter', todoroki: 'mage', ochaco: 'support', shigaraki: 'assassin', 'all-might': 'tank' }
const thNames = { deku: 'มิโดริยะ อิซึคุ', bakugo: 'บาคุโก คัตสึกิ', todoroki: 'โทโดโรกิ โชโตะ', ochaco: 'อุรารากะ โอชาโกะ', shigaraki: 'ชิการาคิ โทมุระ', 'all-might': 'ออลไมท์' }
const jpNames = { deku: '緑谷出久', bakugo: '爆豪勝己', todoroki: '轟焦凍', ochaco: '麗日お茶子', shigaraki: '死柄木弔', 'all-might': 'オールマイト' }
const elementMap = { 木: 'wood', 火: 'fire', 水: 'water', 光: 'light', 暗: 'dark', wood: 'wood', fire: 'fire', water: 'water', light: 'light', dark: 'dark' }
const categoryMap = { 力量型: 'str', 敏捷型: 'agi', 智慧型: 'int', STR: 'str', AGI: 'agi', INT: 'int' }
const roleCategory = { tank: 'str', fighter: 'str', shooter: 'agi', assassin: 'agi', mage: 'int', support: 'int' }
const roleNames = { tank: 'Tank', fighter: 'Fighter', shooter: 'Shooter', assassin: 'Assassin', mage: 'Mage', support: 'Support' }
const safeId = value => value.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-|-$/g, '')
const localized = (character, unit) => ({
  zh: unit.name || character.jp,
  en: character.en + (unit.grade ? ' · ' + unit.grade : ''),
  th: thNames[character.key] + (unit.grade ? ' · ' + unit.grade : ''),
  jp: jpNames[character.key] + (unit.grade ? ' · ' + unit.grade : ''),
})
const damagePct = unit => Math.max(140, Math.min(320, Math.round((Number(unit.physicalAttack || unit.magicAttack || 30000) / 30000) * 180)))
const toEffect = (unit, key) => {
  const skill = unit.skills?.find(s => s['觸發基準'] !== '自身') || unit.skills?.[0]
  const effects = skill?.['技能組'] || []
  const has = term => effects.some(e => String(e['效果'] || '').includes(term))
  const out = [{ type: 'damage', value: damagePct(unit), hits: 1 }]
  if (has('擊暈') || has('恐懼')) out.push({ type: 'stun', value: 100, duration: 1 })
  if (has('降低攻擊') || has('攻擊力下降')) out.push({ type: 'attackDown', value: 12, duration: 2 })
  if (has('清除增益')) out.push({ type: 'dispelBuffs' })
  return out
}
const results = []
for (const character of catalog.characters) {
  const role = roleByKey[character.key] || 'fighter'
  const characterId = 'mha_' + safeId(character.key)
  const characterDoc = {
    ...characterTemplate,
    id: characterId,
    names: { zh: character.jp, en: character.en, th: thNames[character.key], jp: jpNames[character.key] },
    description: 'My Hero Academia collaboration Ranger. Original sprite animation and battle data are imported from the catalogued unit variants.',
  }
  const characterErrors = validateCharacter(characterDoc, characterId)
  if (characterErrors.length) throw new Error(characterId + ': ' + characterErrors.join('; '))
  await fs.writeFile(path.join(root, 'data/game/characters', characterId + '.json'), JSON.stringify(characterDoc, null, 2) + '\n')

  for (const unit of character.units || []) {
    const id = unit.id
    const dir = path.join(root, 'public/rangers', id)
    const required = ['body.sam', 'body.png', 'body.plist', 'thumb.png']
    const present = await fs.readdir(dir).catch(() => [])
    const missing = required.filter(file => !present.includes(file))
    if (missing.length) throw new Error(id + ' missing assets: ' + missing.join(', '))
    const names = localized(character, unit)
    const element = elementMap[unit.element] || elementMap[character.element] || 'wood'
    const category = categoryMap[unit.role] || roleCategory[role]
    const ranger = {
      ...rangerTemplate,
      id,
      name: names.th,
      element,
      category,
      role,
      approved: true,
    }
    await fs.writeFile(path.join(dir, 'ranger.json'), JSON.stringify(ranger, null, 2) + '\n')
    const numericGrade = Number(String(unit.grade || '').match(/[0-9]+/)?.[0] || 8)
    const stats = {
      id,
      name: { en: character.en, th: thNames[character.key], zh: unit.name || character.jp, jp: jpNames[character.key] },
      grade: Math.min(9, Math.max(1, numericGrade)),
      tier: String(unit.grade || '').includes('終極') ? 'ultra' : String(unit.grade || '').includes('超進化') ? 'hyper' : 'base8',
      suggest: { element, category, role },
      stats: { hp: { initial: Number(unit.hp || 100000) }, atk: { initial: Number(unit.physicalAttack || unit.magicAttack || 30000) } },
    }
    await fs.writeFile(path.join(dir, 'stats.json'), JSON.stringify(stats, null, 2) + '\n')
    const classId = 'mha_' + safeId(character.key + '_' + id)
    const hp = Math.round(900 + Math.log10(Math.max(1, Number(unit.hp || 100000))) * 220)
    const attack = Math.round(100 + Math.log10(Math.max(1, Number(unit.physicalAttack || unit.magicAttack || 30000))) * 48)
    const classDoc = {
      ...classTemplate,
      id: classId,
      characterId,
      assetVariantId: id,
      role: roleNames[role],
      names,
      stats: { hp, attack, critRate: role === 'assassin' || role === 'shooter' ? 22 : 10, critDamage: 3, hitRate: 95 },
      normalAttack: { target: 'single', hits: 1, description: 'Deal a basic attack to one enemy.', animation: 'attack', skillGaugeGain: 5 },
      normalSupport: { target: 'singleAlly', description: 'A quick tactical assist.', animation: 'skill2', effects: [{ type: 'shield', value: 4, duration: 1 }] },
      skill: {
        name: unit.skills?.[0]?.['技能名稱'] || character.en + ' Signature Move',
        description: unit.skills?.map(s => s['技能敘述']).filter(Boolean).join('\n\n') || character.en + ' signature attack.',
        animation: 'skill1',
        target: { side: 'enemy', count: 'all', selector: 'random' },
        effects: toEffect(unit, character.key),
      },
      abilities: [],
    }
    const errors = validateClass(classDoc, classId)
    if (errors.length) throw new Error(classId + ': ' + errors.join('; '))
    await fs.writeFile(path.join(root, 'data/game/classes', classId + '.json'), JSON.stringify(classDoc, null, 2) + '\n')
    results.push({ character: character.key, id, classId, element, role, grade: numericGrade })
  }
}
const manifest = {
  schemaVersion: 1,
  status: 'gameplay-integrated',
  characterCount: catalog.characters.length,
  playableClassCount: results.length,
  generatedAt: new Date().toISOString(),
  playableClasses: results,
}
await fs.writeFile(path.join(root, 'public/mha-collab/gameplay-manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
console.log('MHA gameplay integration ready: ' + catalog.characters.length + ' characters, ' + results.length + ' playable classes.')
