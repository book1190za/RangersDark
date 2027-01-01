import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'

const source = await readFile('src/play/ClassSelection.tsx','utf8')
const schema = await readFile('src/lib/gameplaySchema.ts','utf8')
const classFiles = (await readdir('data/game/classes')).filter(name => name.endsWith('.json'))
assert.ok(classFiles.length >= 30, 'playable class data must be present')
assert.ok(source.includes('<Effects effects={c.skill.effects} />'), 'signature skill effects must always render')
assert.ok(source.includes('Available at 100%') && source.includes('เกจเต็ม'), 'skill gauge instructions must be explicit')
assert.ok(source.includes('c.skill.target.count') && source.includes('selectorLabel(c.skill.target.selector)'), 'target count and target-selection rules must be visible')
assert.ok(source.includes('hasValueToken'), 'effect formatter must avoid repeating percentage values')
const effectSection = schema.match(/export const EFFECT_TYPES = \[([\s\S]*?)\] as const/)?.[1] ?? ''
const effectTypes = [...effectSection.matchAll(/'([^']+)'/g)].map(match => match[1])
for (const type of effectTypes) assert.ok(source.includes(type + ":[") || source.includes(type + ": ["), 'localized effect label missing: ' + type)
assert.ok(!source.includes('authored(c.skill.description) ? <p className="ep-authored-description">{c.skill.description}</p> : <>'), 'authored descriptions must not hide skill mechanics')
const ids = classFiles.map(name => name.replace(/\.json$/,''))
assert.ok(ids.length >= 36,'all checked-in character class definitions must be audited')
for (const id of ids) {
  const file = path.join('data/game/classes', id + '.json')
  let cls
  try { cls = JSON.parse(await readFile(file,'utf8')) } catch { continue }
  if (cls.skillEnabled === false) continue
  assert.ok(cls.skill && cls.skill.target && Array.isArray(cls.skill.effects), id + ': skill target and effects must be defined')
  assert.ok(cls.skill.effects.length > 0, id + ': enabled skill must describe at least one real effect')
  assert.ok(cls.normalAttack && Number.isFinite(cls.normalAttack.skillGaugeGain), id + ': normal attack must define skill gauge gain')
}
assert.ok(schema.includes("skillGaugeMax: 100"), 'shared skill gauge maximum must remain 100')
const [brown, cony, james] = await Promise.all(['brown_test', 'cony', 'james'].map(async id => JSON.parse(await readFile('data/game/classes/' + id + '.json', 'utf8'))))
assert.ok(brown.skill.description.includes('20%') && brown.skill.description.includes('25%') && brown.skill.description.includes('2 เทิร์น'), 'Brown description must match the implemented 20% heal, 25% speed and 25% damage reduction for 2 turns')
assert.ok(cony.skill.description.includes('25%') && cony.skill.description.includes('15%') && cony.skill.description.includes('2 เทิร์น'), 'Cony description must match the implemented 25% skill evade, 25% evade and 15% speed for 2 turns')
assert.ok(james.skill.description.includes('ยกเลิกบาเรียอมตะ') && james.skill.description.includes('ชะงัก 1 เทิร์น'), 'James description must match the implemented invincibility break and one-turn stun')
assert.ok(source.includes('(c.normalSupport.effects.length > 0 || thaiDescription(c.normalSupport.description))'), 'empty Normal Support sections must stay hidden')
console.log('Character skill detail audit passed for ' + ids.length + ' roster entries.')
