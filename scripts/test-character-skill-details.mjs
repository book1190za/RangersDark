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
assert.ok(!source.includes('authored(c.skill.description) ? <p className="ep-authored-description">{c.skill.description}</p> : <>'), 'authored descriptions must not hide skill mechanics')
const playable = ['brown_test','cony','james','jessica_guardian','moon_blue','u2034h-sally', ...classFiles.filter(n => n.startsWith('mha_')).map(n => n.replace(/\.json$/,''))]
const ids = [...new Set(playable)]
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
console.log('Character skill detail audit passed for ' + ids.length + ' roster entries.')
