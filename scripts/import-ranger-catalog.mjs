// Import the LINE Rangers reference catalog into an isolated dataset.
import fs from 'node:fs/promises'
import path from 'node:path'
const API = 'https://rangers.lerico.net'
const OUT = path.join(process.cwd(), 'public', 'ranger-catalog')
const headers = { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' }
const routes = {
  basics: '/api/getRangersBasics', skills: '/api/getSkills', abilities: '/api/v2/abilities',
  en_UNIT: '/api/v2/translate?keys=en:UNIT', th_UNIT: '/api/v2/translate?keys=th:UNIT', zh_UNIT: '/api/v2/translate?keys=zh:UNIT',
  en_SKILL: '/api/v2/translate?keys=en:SKILL', th_SKILL: '/api/v2/translate?keys=th:SKILL', zh_SKILL: '/api/v2/translate?keys=zh:SKILL',
  en_ABILITY: '/api/v2/translate?keys=en:ABILITY', th_ABILITY: '/api/v2/translate?keys=th:ABILITY', zh_ABILITY: '/api/v2/translate?keys=zh:ABILITY',
}
const asArray = v => Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []
const byKey = (list, key) => new Map(asArray(list).filter(x => x && x[key]).map(x => [String(x[key]), x]))
const dict = (raw, key) => raw && raw[key] && typeof raw[key] === 'object' ? raw[key] : raw || {}
const nameOf = (map, code) => map[code + '_nm'] || map[code] || null
const tierOf = u => u.isHyperUnit ? 'hyper' : u.isTranscendentUnit ? 'ultra' : Number(u.grade) === 9 ? 'base9' : 'base8'
const elementOf = raw => {
  const e = String(raw || '').toLowerCase()
  if (['tree','nature','earth','plant','wood'].includes(e)) return 'wood'
  if (['holy','light'].includes(e)) return 'light'
  if (['shadow','dark'].includes(e)) return 'dark'
  return ['fire','water'].includes(e) ? e : null
}
const categoryOf = raw => {
  const c = String(raw || '').toUpperCase()
  return c.includes('STR') ? 'str' : c.includes('AGI') ? 'agi' : c.includes('INT') ? 'int' : null
}
async function getJson(name, route) {
  const response = await fetch(API + route, { headers })
  if (!response.ok) throw new Error(name + ': HTTP ' + response.status)
  return response.json()
}
const raw = Object.fromEntries(await Promise.all(Object.entries(routes).map(async ([name, route]) => [name, await getJson(name, route)])))
const basics = byKey(raw.basics, 'unitCode')
const skills = byKey(raw.skills, 'skillCode')
const abilityRoot = raw.abilities || {}
const abilities = byKey([...asArray(abilityRoot.abilities), ...asArray(abilityRoot.groupBuffs)], 'abilityCode')
const names = Object.fromEntries(['en','th','zh'].map(lang => [lang, dict(raw[lang + '_UNIT'], lang + ':UNIT')]))
const skillNames = Object.fromEntries(['en','th','zh'].map(lang => [lang, dict(raw[lang + '_SKILL'], lang + ':SKILL')]))
const abilityNames = Object.fromEntries(['en','th','zh'].map(lang => [lang, dict(raw[lang + '_ABILITY'], lang + ':ABILITY')]))
const entries = [...basics.entries()].map(([id, u]) => {
  const skill = code => {
    if (!code) return null
    const source = skills.get(String(code)) || {}
    return { code: String(code),
      name: Object.fromEntries(['en','th','zh'].map(lang => [lang, nameOf(skillNames[lang], String(code))])),
      description: Object.fromEntries(['en','th','zh'].map(lang => [lang, skillNames[lang][code + '_desc'] || null])),
      cooldownSec: source.skillDelayTime || null, probability: source.probability || null,
      range: source.attackScope || source.skillScope || source.range || null,
      // Preserve the upstream skill mechanics fields verbatim for source-accurate battle mapping.
      source }
  }
  const ability = code => {
    if (!code) return null
    return { code: String(code),
      name: Object.fromEntries(['en','th','zh'].map(lang => [lang, nameOf(abilityNames[lang], String(code))])),
      description: Object.fromEntries(['en','th','zh'].map(lang => [lang, abilityNames[lang][code + '_desc'] || null])) }
  }
  return {
    id, name: Object.fromEntries(['en','th','zh'].map(lang => [lang, nameOf(names[lang], id) || (lang === 'en' ? id : null)])),
    grade: u.grade || null, tier: tierOf(u), maxLevel: u.maxLevel || null,
    unitType: u.unitType || null, category: categoryOf(u.unitCategoryType),
    element: elementOf(u.unitElement), originalElement: u.unitElement || null,
    stats: { hp: u.initialHp || null, atk: u.initialAttack || null, specialAtk: u.specialAttack || null,
      def: u.defence || null, specialDef: u.specialDefence || null,
      hpPerLevel: u.hpIncreaseAmount || null, atkPerLevel: u.attackIncreaseAmount || null },
    combat: { attackRange: u.attackRange || null, attackDelay: u.attackDelay || null,
      movingSpeed: u.movingSpeed || null, summonEnergy: u.summonEnergy || null, productionSpeed: u.productionSpeed || null },
    skills: [skill(u.skillCode), skill(u.skillCode2), skill(u.skillCode3), skill(u.passiveSkillCode)].filter(Boolean),
    abilities: [u.abilityCode, u.abilityCode2, u.abilityCode3].map(ability).filter(Boolean),
    raw: u, status: 'unreleased', enabled: false,
  }
}).sort((a, b) => (b.grade || 0) - (a.grade || 0) || String(a.name.en).localeCompare(String(b.name.en)))
await fs.mkdir(OUT, { recursive: true })
const payload = { schemaVersion: 1, source: API, referenceDatabase: 'https://rangerbook.warmycat.com/ranger/ranger/',
  importedAt: new Date().toISOString(), count: entries.length,
  note: 'Reference metadata only. Skill source records are preserved verbatim for audited mechanics mapping. All entries are unreleased and disabled; not connected to player roster, gacha, drops, or battle.', entries }
await fs.writeFile(path.join(OUT, 'index.json'), JSON.stringify(payload, null, 2) + '\n', 'utf8')
const unitTypes = [...new Set(entries.map(entry => String(entry.unitType || 'unknown')))].sort()
const nonStandardCandidates = entries.filter(entry => /monster|enemy|boss|pet|animal|creature|npc/i.test(String(entry.unitType || '') + ' ' + String(entry.name.en || '')))
console.log('LINE Rangers catalog unit types: ' + JSON.stringify(unitTypes))
console.log('Monster/enemy-like source candidates: ' + JSON.stringify(nonStandardCandidates.map(entry => ({ id: entry.id, name: entry.name.en, unitType: entry.unitType }))))
const stageEnemyCandidates = entries.filter(entry => /^u9[12]\\d{3}-/i.test(entry.id))
console.log('Hard/Extreme stage enemy source candidates (' + stageEnemyCandidates.length + '): ' + JSON.stringify(stageEnemyCandidates.map(entry => ({ id: entry.id, name: entry.name.en, unitType: entry.unitType }))))
console.log('Imported ' + entries.length + ' Rangers into public/ranger-catalog/index.json (all unreleased).')
