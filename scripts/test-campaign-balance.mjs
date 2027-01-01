import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = async path => JSON.parse(await readFile(path, 'utf8'))
const source = await read('data/game/enemies/training_boss.json')
const adventure = await read('public/gameplay/adventure.json')
const enemies = new Map(adventure.enemies.map(enemy => [enemy.id, enemy]))
assert.equal(adventure.enemies.length, 80, 'campaign must publish 8 balanced enemies per chapter')
for (const enemy of adventure.enemies) {
  assert.ok(Number.isFinite(enemy.stats.hp) && enemy.stats.hp > 0, enemy.id + ': HP must be positive')
  assert.ok(Number.isFinite(enemy.stats.attack) && enemy.stats.attack > 0, enemy.id + ': ATK must be positive')
  assert.ok(enemy.stats.critDamage <= 2, enemy.id + ': critical damage must be capped')
}
for (let chapter = 1; chapter <= 10; chapter++) {
  const prefix = 'ch' + String(chapter).padStart(2, '0') + '_'
  const mob = enemies.get(prefix + 'mob')
  const elite = enemies.get(prefix + 'elite')
  const mid = enemies.get(prefix + 'boss_mid')
  const final = enemies.get(prefix + 'boss_final')
  for (const enemy of [mob, elite, mid, final]) {
    assert.ok(enemy, 'missing enemy in chapter ' + chapter)
    assert.ok(Number.isFinite(enemy.stats.hp) && enemy.stats.hp > 0, enemy.id + ': HP must be positive')
    assert.ok(Number.isFinite(enemy.stats.attack) && enemy.stats.attack > 0, enemy.id + ': ATK must be positive')
    assert.ok(enemy.stats.critDamage <= 2, enemy.id + ': enemy critical damage must be capped')
  }
  assert.ok(elite.stats.hp > mob.stats.hp, 'elite must have more HP than a regular mob')
  assert.ok(mid.stats.hp > mob.stats.hp, 'mid boss must have more HP than a regular mob')
  assert.ok(final.stats.hp > mid.stats.hp, 'final boss must be the toughest enemy in the chapter')
  assert.ok(final.stats.attack <= 400, 'final boss area attack must not exceed 400 base damage')
  assert.ok(final.stats.hp <= 6500, 'final boss HP must stay within the progression budget')
}
const c1 = enemies.get('ch01_boss_final')
const c10 = enemies.get('ch10_boss_final')
assert.equal(c1.stats.hp, Math.round(source.stats.hp * 2.35), 'chapter 1 final boss HP multiplier changed unexpectedly')
assert.equal(c1.stats.attack, Math.round(source.stats.attack * 0.35), 'chapter 1 final boss ATK multiplier changed unexpectedly')
assert.ok(c10.stats.hp > c1.stats.hp && c10.stats.attack > c1.stats.attack, 'boss stats must scale progressively across chapters')
assert.ok(c10.stats.attack < 400 && c10.stats.critDamage === 1.5, 'chapter 10 boss must remain survivable at max campaign difficulty')
console.log('Campaign HP/ATK balance passed: 80 enemies across 10 chapters.')
