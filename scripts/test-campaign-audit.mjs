import assert from 'node:assert/strict'
import { readdir, readFile, access } from 'node:fs/promises'
import path from 'node:path'

const stageDir='data/game/stages'
const enemyDir='data/game/enemies'
const stageFiles=(await readdir(stageDir)).filter(f=>/^c\d+-\d+\.json$/.test(f))
const enemyFiles=(await readdir(enemyDir)).filter(f=>f.endsWith('.json'))
const enemies=new Map(await Promise.all(enemyFiles.map(async f=>{const x=JSON.parse(await readFile(path.join(enemyDir,f),'utf8'));return [x.id,x]})))
assert.equal(stageFiles.length,100,'campaign must contain all 10 chapters × 10 stages')
const ids=new Set()
let waveCount=0, encounterCount=0, bossCount=0
for(const file of stageFiles){
 const stage=JSON.parse(await readFile(path.join(stageDir,file),'utf8'))
 assert.ok(!ids.has(stage.id),'duplicate stage id '+stage.id);ids.add(stage.id)
 assert.deepEqual([stage.chapter,stage.order],[Number(file.match(/^c(\d+)-(\d+)\.json$/)[1]),Number(file.match(/^c\d+-(\d+)\.json$/)[1])],file+': chapter/order must match id')
 assert.ok(['th','en','zh','jp'].every(k=>stage.names?.[k]),file+': localized stage names missing')
 assert.ok(Array.isArray(stage.waves)&&stage.waves.length>0,file+': stage must contain waves')
 assert.ok(stage.mapImage?.startsWith('/maps/'),file+': map image missing')
 await access(path.join('public',stage.mapImage.slice(1)))
 for(const [wi,wave] of stage.waves.entries()){
  waveCount++
  assert.ok(Array.isArray(wave.enemies)&&wave.enemies.length>=1&&wave.enemies.length<=5,file+': wave '+wi+' enemy count invalid')
  const slots=new Set()
  for(const row of wave.enemies){
   encounterCount++
   assert.ok(!slots.has(row.slot),file+': duplicate enemy slot '+row.slot);slots.add(row.slot)
   assert.ok(['front-0','front-1','back-0','back-1','back-2'].includes(row.slot),file+': invalid slot '+row.slot)
   const enemy=enemies.get(row.enemyId);assert.ok(enemy,file+': missing enemy '+row.enemyId)
   assert.ok(['th','en','zh','jp'].every(k=>enemy.names?.[k]),row.enemyId+': localized enemy name missing')
   assert.ok(enemy.stats?.hp>0&&enemy.stats?.attack>=0,row.enemyId+': invalid combat stats')
   if(enemy.skill){assert.ok(enemy.skill.target&&Array.isArray(enemy.skill.effects),row.enemyId+': invalid skill data')}
  }
 }
 const bossStage=stage.order===5||stage.order===10
 const allIds=stage.waves.flatMap(w=>w.enemies.map(e=>e.enemyId))
 if(bossStage){assert.ok(allIds.some(id=>id.includes(stage.order===10?'boss_final':'boss_mid')),file+': required chapter boss missing');bossCount++}
}
assert.equal(ids.size,100)
assert.equal(bossCount,20,'each chapter must have mid-boss and final-boss stages')
console.log('Campaign audit passed: '+ids.size+' stages, '+waveCount+' waves, '+encounterCount+' enemy placements, '+bossCount+' boss stages.')
