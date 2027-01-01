import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const ROOT = process.cwd()
const ENEMY_DIR = path.join(ROOT, 'data/game/enemies')
const PUBLIC_DATA = path.join(ROOT, 'public/gameplay/adventure.json')
const readJson = async file => JSON.parse(await readFile(file, 'utf8'))
const writeJson = async (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n', 'utf8')
const round = value => Math.round(value)

const sourceFiles = {
  mob: 'training_croc.json',
  elite: 'training_croc.json',
  sniper: 'u91005-nut.json',
  healer: 'u91011-della.json',
  control: 'u91022-thor.json',
  poison: 'u91028-paul.json',
  boss: 'training_boss.json',
}
const source = Object.fromEntries(await Promise.all(Object.entries(sourceFiles).map(async ([key, file]) => [
  key, await readJson(path.join(ENEMY_DIR, file)),
])))

const enemies = []
for (let chapter = 1; chapter <= 10; chapter++) {
  const scale = 1 + (chapter - 1) * 0.18
  const prefix = 'ch' + String(chapter).padStart(2, '0') + '_'
  for (const type of Object.keys(sourceFiles).filter(type => type !== 'boss')) {
    const id = prefix + type
    const file = path.join(ENEMY_DIR, id + '.json')
    const enemy = await readJson(file)
    const base = source[type].stats
    const elite = type === 'elite'
    enemy.stats = {
      ...enemy.stats,
      hp: round(base.hp * scale * (elite ? 1.5 : 1)),
      attack: round(base.attack * scale * (elite ? 1.1 : 1)),
      critRate: Math.min(30, base.critRate + (chapter - 1) * 0.7),
      critDamage: 2,
    }
    await writeJson(file, enemy)
    enemies.push(enemy)
  }

  for (const type of ['boss_mid', 'boss_final']) {
    const id = prefix + type
    const file = path.join(ENEMY_DIR, id + '.json')
    const enemy = await readJson(file)
    const base = source.boss.stats
    const final = type === 'boss_final'
    enemy.stats = {
      ...enemy.stats,
      hp: round(base.hp * scale * (final ? 2.35 : 1.65)),
      attack: round(base.attack * scale * (final ? 0.35 : 0.30)),
      critRate: Math.min(26, base.critRate - (final ? 2 : 5) + (chapter - 1) * 0.6),
      critDamage: 1.5,
    }
    await writeJson(file, enemy)
    enemies.push(enemy)
  }
}

const adventure = await readJson(PUBLIC_DATA)
const byId = new Map(enemies.map(enemy => [enemy.id, enemy]))
adventure.enemies = adventure.enemies.map(enemy => byId.get(enemy.id) ?? enemy)
await writeJson(PUBLIC_DATA, adventure)

const chapterOneBoss = enemies.find(enemy => enemy.id === 'ch01_boss_final')
const chapterTenBoss = enemies.find(enemy => enemy.id === 'ch10_boss_final')
console.log('ปรับสมดุลเลือดและพลังโจมตีศัตรูแล้ว: ' + enemies.length + ' ตัว')
console.log('บอสบท 1: HP ' + chapterOneBoss.stats.hp + ' · ATK ' + chapterOneBoss.stats.attack)
console.log('บอสบท 10: HP ' + chapterTenBoss.stats.hp + ' · ATK ' + chapterTenBoss.stats.attack)
