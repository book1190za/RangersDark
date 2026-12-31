import fs from 'node:fs/promises'
import path from 'node:path'

const source = 'https://raw.githubusercontent.com/mti0224/rangerbook/main/res/'
async function load(name) {
  const response = await fetch(source + name)
  if (!response.ok) throw new Error('Could not load official enemy reference ' + name + ': HTTP ' + response.status)
  const rows = await response.json()
  if (!Array.isArray(rows)) throw new Error(name + ' is not an array')
  return rows
}
const [hard, extreme] = await Promise.all([load('hsEnemy_data.json'), load('extremeEnemy_data.json')])
const candidates = [...hard, ...extreme]
  .filter(row => /^u9[12]\\d{3}-/i.test(String(row.enemy_id || '')))
  .sort((a, b) => a.enemy_id.localeCompare(b.enemy_id))
const unique = [...new Map(candidates.map(row => [row.enemy_id, row])).values()]
const classesDir = path.join(process.cwd(), 'data/game/classes')
const nonPlayerClassIds = new Set(['baal', 'bomby', 'della', 'jane', 'nut', 'paul', 'thor'])
const playerAssets = new Set()
for (const file of await fs.readdir(classesDir)) {
  if (!file.endsWith('.json')) continue
  const cls = JSON.parse(await fs.readFile(path.join(classesDir, file), 'utf8'))
  if (!nonPlayerClassIds.has(cls.id) && !nonPlayerClassIds.has(cls.characterId) && cls.assetVariantId) playerAssets.add(cls.assetVariantId)
}
const safe = unique.filter(row => !playerAssets.has(row.enemy_id))
console.log('Official Hard-stage enemies: ' + hard.length)
console.log('Official Extreme-stage enemies: ' + extreme.length)
console.log('Unique source enemy IDs: ' + unique.length)
console.log('Not used by playable player classes: ' + safe.length)
console.log('Enemy candidates: ' + JSON.stringify(safe.map(row => ({ id: row.enemy_id, type: row['類型'], element: row['屬性'], hp: row['體力'], atk: Math.max(Number(row['物理攻擊力']) || 0, Number(row['魔法攻擊力']) || 0) }))))
if (safe.length < 80) throw new Error('Need at least 80 source-verified non-player enemy assets; found ' + safe.length)
