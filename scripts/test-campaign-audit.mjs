import assert from 'node:assert/strict'
import { readdir, readFile, access, mkdir, rm } from 'node:fs/promises'
import path from 'node:path'
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'

const clientGameplayAdapter=await readFile('src/lib/gameplayAdapter.ts','utf8')
const edgeGameplayAdapter=await readFile('supabase/functions/player-stage-battle/lib/gameplayAdapter.ts','utf8')
assert.equal(edgeGameplayAdapter.replace(/\.ts(?=['"])/g,''),clientGameplayAdapter,'Edge Gameplay adapter must stay identical to the client adapter')
const stageDir='data/game/stages'
const enemyDir='data/game/enemies'
const stageFiles=(await readdir(stageDir)).filter(f=>/^c\d+-\d+\.json$/.test(f))
const enemyFiles=(await readdir(enemyDir)).filter(f=>f.endsWith('.json'))
const enemies=new Map(await Promise.all(enemyFiles.map(async f=>{const x=JSON.parse(await readFile(path.join(enemyDir,f),'utf8'));return [x.id,x]})))
assert.equal(stageFiles.length,100,'campaign must contain all 10 chapters × 10 stages')
const ids=new Set()
let waveCount=0, encounterCount=0, bossCount=0
const stages=[]
for(const file of stageFiles){
 const stage=JSON.parse(await readFile(path.join(stageDir,file),'utf8'))
 stages.push(stage)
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

// Exercise the exact client/server replay simulator on every authored campaign stage.
// A high-power roster must clear every stage; a one-HP roster must lose every stage.
const tmp=path.resolve('node_modules/.tmp-campaign-battle-audit')
await mkdir(tmp,{recursive:true})
try {
 await build({
  entryPoints:{sim:'src/play/stageBattleSimulation.ts',edgeSim:'supabase/functions/player-stage-battle/stageBattleSimulation.ts',battle:'src/play/battle.ts',schema:'src/lib/gameplaySchema.ts'},

  bundle:true,format:'esm',platform:'node',outdir:tmp,logLevel:'silent',alias:{'@':path.resolve('src')}
 })
 const [{simulateStageBattle,enemyBattleStats},{simulateStageBattle:simulateEdgeStageBattle},{Battle},{DEFAULT_BATTLE_RULES}] = await Promise.all([
  import(pathToFileURL(path.join(tmp,'sim.js')).href+'?audit='+Date.now()),
  import(pathToFileURL(path.join(tmp,'edgeSim.js')).href+'?audit='+Date.now()),
  import(pathToFileURL(path.join(tmp,'battle.js')).href+'?audit='+Date.now()),
  import(pathToFileURL(path.join(tmp,'schema.js')).href+'?audit='+Date.now()),
 ])
 const enemyClassOf = enemy => ({
  schemaVersion:1,id:'enemy:'+enemy.id,characterId:'enemy:'+enemy.id,assetVariantId:enemy.assetVariantId,
  role:'enemy',names:enemy.names,stats:enemy.stats,
  normalAttack:{...enemy.normalAttack,skillGaugeGain:0},
  normalSupport:enemy.normalSupport??{target:'singleAlly',animation:'skill2',effects:[]},
  skillEnabled:!!enemy.skill,usesSkillGauge:false,skillActivationRate:enemy.skillActivationRate??20,
  skill:enemy.skill??{name:'',description:'',icon:'',target:{side:'enemy',count:1,selector:'random'},effects:[{type:'damage',value:100}]},
  abilities:enemy.abilities??[],
 })
 const makePlayerClass = (mode,index=0) => ({
  schemaVersion:1,id:'audit-player-class-'+index,characterId:'audit-player-'+index,assetVariantId:'audit-player-'+index,
  role:'fighter',names:{th:'ผู้ทดสอบ',en:'Audit Ranger',zh:'測試角色',jp:'監査レンジャー'},
  stats:{hp:mode==='win'?100000000:1,attack:mode==='win'?100000000:0,critRate:0,critDamage:3,hitRate:100},
  normalAttack:{target:'single',hits:1,skillGaugeGain:100,effects:[]},
  normalSupport:{target:'singleAlly',effects:[]},
  skillEnabled:true,skill:{name:'Audit Strike',description:'',icon:'',target:{side:'enemy',count:1,selector:'manual'},effects:[{type:'damage',value:100}]},
  abilities:[],
 })
 const makePlayerSetup = (cls,level,slot) => ({
  rangerId:cls.assetVariantId,characterId:cls.characterId,classId:cls.id,assetVariantId:cls.assetVariantId,
  gameplayClass:cls,gameplayRules:DEFAULT_BATTLE_RULES,row:slot.row,lane:slot.lane,
  stats:{hp:Math.round(cls.stats.hp*(1+2/59*(level-1))),atk:Math.round(cls.stats.attack*(1+2/59*(level-1))),def:0,spd:100,crit:cls.stats.critRate??0,critDmg:(cls.stats.critDamage??3)*100,evade:0,hit:cls.stats.hitRate??100,skillEvade:0,skillHit:cls.stats.hitRate??100,skillRes:Math.max(0,Number(cls.stats.skillRes)||0),skillDmgRes:0},
  passives:[],level,
 })
 function makeEnemySetup(enemy,slot){
  const cls=enemyClassOf(enemy),[row,laneText]=slot.split('-')
  return {rangerId:enemy.assetVariantId,characterId:cls.characterId,classId:cls.id,assetVariantId:enemy.assetVariantId,
   gameplayClass:cls,gameplayRules:DEFAULT_BATTLE_RULES,row,lane:Number(laneText),
   stats:enemyBattleStats(cls.stats,0),passives:[],level:1}
 }
 function buildLogs(stage,enemyMap,classes,level,seed,mixedManual=false){
  const slots=[{row:'front',lane:0},{row:'front',lane:1},{row:'back',lane:0},{row:'back',lane:1}]
  const players=classes.map((cls,index)=>makePlayerSetup(cls,level,slots[index])), logs=[]
  let carryHp=null,carryGauge=0
  for(let waveIndex=0;waveIndex<stage.waves.length;waveIndex++){
   const wave=stage.waves[waveIndex]
   const battle=new Battle([players,[...wave.enemies.map(e=>makeEnemySetup(enemyMap.get(e.enemyId),e.slot))]],(seed+waveIndex)>>>0)
   if(carryHp){for(const unit of battle.units.filter(u=>u.team===0)){const hp=carryHp.get(unit.uid);if(hp!==undefined){unit.hp=Math.max(0,Math.min(unit.maxHp,hp));unit.alive=unit.hp>0}}battle.gameplayGauge[0]=carryGauge}
   const actions=[],charges=new Map()
    let manualSkillUsed=false
   let guard=0
   while(!battle.over&&guard++<2000){
    let actor=battle.nextActor();if(!actor)break
    // Exercise valid non-default actor selection in every multi-Ranger campaign replay.
    if(actor.team===0&&battle.usesGameplayPhases){const choices=battle.gameplayActorChoices(0);actor=choices.at(-1)??actor}
    const start=battle.beginTurn(actor)
    if(battle.over)break
    if(start.killed||start.stunned||!actor.alive){battle.endTurn(actor);continue}
    if(actor.team===0){
     let plan,automated=true
     if(mixedManual&&!manualSkillUsed&&battle.canUse(actor,'skill1')){
      // Force one genuine manual skill per wave when the selected class supports it.
      const target=battle.selectableTargets(actor,'skill1')[0]
      assert.ok(target,stage.id+': manual skill has no legal target')
      plan={action:'skill1',target}
      automated=false
      manualSkillUsed=true
     }else if(mixedManual&&actions.length%2===1){
      // Alternate a manual basic attack with AUTO to cover both controller paths.
      const target=battle.selectableTargets(actor,'attack')[0]
      assert.ok(target,stage.id+': manual attack has no legal target')
      plan={action:'attack',target}
      automated=false
     }else{
      // Match the live AUTO controller: planAuto consumes RNG before the recorded action is replayed.
      plan=battle.planAuto(actor)
     }
     assert.ok(plan,stage.id+': player plan missing')
     assert.ok(!plan.caster,stage.id+': campaign audit fixture must not summon an unconfigured reserve')
     actions.push({actorUid:actor.uid,action:plan.action,targetUid:plan.target.uid,automated})
     battle.perform(actor,plan)
     battle.endTurn(actor);continue
    }
    const charge=charges.get(actor.uid)
    if(charge){
     const targets=battle.selectableTargets(actor,charge.action),locked=battle.unit(charge.targetUid)
     const target=locked?.alive&&targets.includes(locked)?locked:battle.autoPlanTarget(actor,charge.action)
     if(!target){charges.delete(actor.uid);battle.endTurn(actor);continue}
     charge.progress+=1
     if(charge.progress>=charge.required){charges.delete(actor.uid);battle.perform(actor,{action:charge.action,target})}
     battle.endTurn(actor);continue
    }
    const plan=battle.planAuto(actor)
    if(!plan){battle.endTurn(actor);continue}
    const chargeTurns=plan.caster?0:battle.enemyChargeTurns(actor,plan.action)
    if(chargeTurns>0){charges.set(actor.uid,{action:plan.action,targetUid:plan.target.uid,required:chargeTurns,progress:1});battle.endTurn(actor);continue}
    battle.perform(actor,plan);battle.endTurn(actor)
   }
   assert.ok(guard<2000&&battle.over,stage.id+': generated battle did not terminate')
   logs.push({waveIndex,actions})
   if(battle.winner!==0)break
   carryHp=new Map(battle.units.filter(u=>u.team===0).map(u=>[u.uid,u.hp]))
   carryGauge=battle.gameplayGauge[0]
  }
  while(logs.length<stage.waves.length)logs.push({waveIndex:logs.length,actions:[]})
  return logs
 }
 const sorted=[...stages].sort((a,b)=>a.chapter-b.chapter||a.order-b.order)
 let wins=0,losses=0,teamScenarios=0
 const slots=[{row:'front',lane:0},{row:'front',lane:1},{row:'back',lane:0},{row:'back',lane:1}]
 for(const stage of sorted){
  for(let teamSize=1;teamSize<=4;teamSize++){
   const teamSlots=slots.slice(0,teamSize)
   const high=Array.from({length:teamSize},(_,i)=>makePlayerClass('win',i))
   const highTeam=high.map((cls,i)=>({classId:cls.id,characterId:cls.characterId,...teamSlots[i]}))
   const highCharacters=high.map(cls=>({character_id:cls.characterId,level:60}))
   const highSeed=0xabc000+stage.chapter*100+stage.order*10+teamSize
   const highLogs=buildLogs(stage,enemies,high,60,highSeed)
   const highInput={stage,enemies:[...enemies.values()],classes:high,rules:DEFAULT_BATTLE_RULES,team:highTeam,characters:highCharacters,actionLogs:highLogs,seed:highSeed}
   const win=simulateStageBattle(highInput)
   assert.equal(win.winner,0,stage.id+': strong '+teamSize+'-Ranger team should win')
   const edgeWin=simulateEdgeStageBattle(highInput)
   assert.deepEqual(edgeWin,win,stage.id+': Edge replay must match client for '+teamSize+'-Ranger AUTO clear')
   wins++
   const low=Array.from({length:teamSize},(_,i)=>makePlayerClass('lose',i))
   const lowTeam=low.map((cls,i)=>({classId:cls.id,characterId:cls.characterId,...teamSlots[i]}))
   const lowCharacters=low.map(cls=>({character_id:cls.characterId,level:1}))
   const lowSeed=0xdef000+stage.chapter*100+stage.order*10+teamSize
   const lowLogs=buildLogs(stage,enemies,low,1,lowSeed)
   const lowInput={stage,enemies:[...enemies.values()],classes:low,rules:DEFAULT_BATTLE_RULES,team:lowTeam,characters:lowCharacters,actionLogs:lowLogs,seed:lowSeed}
   const loss=simulateStageBattle(lowInput)
   assert.equal(loss.winner,1,stage.id+': one-HP '+teamSize+'-Ranger team should lose')
   const edgeLoss=simulateEdgeStageBattle(lowInput)
   assert.deepEqual(edgeLoss,loss,stage.id+': Edge replay must match client for '+teamSize+'-Ranger loss')
   losses++;teamScenarios++
  }
 }
 console.log('Campaign battle replay verified: '+wins+' wins and '+losses+' losses across all 100 stages and 1–4 Ranger team sizes ('+teamScenarios+' team scenarios), including reversed actor selection.')
 let mixedScenarios=0
 for(const stage of sorted){
  const mixed=Array.from({length:4},(_,i)=>makePlayerClass('win',i))
  const mixedTeam=mixed.map((cls,i)=>({classId:cls.id,characterId:cls.characterId,...slots[i]}))
  const mixedCharacters=mixed.map(cls=>({character_id:cls.characterId,level:60}))
  const mixedSeed=0x135000+stage.chapter*100+stage.order
  const mixedLogs=buildLogs(stage,enemies,mixed,60,mixedSeed,true)
  assert.ok(mixedLogs.some(w=>w.actions.some(a=>a.automated===false&&a.action==='skill1')),stage.id+': mixed audit must execute a manual skill')
  const mixedInput={stage,enemies:[...enemies.values()],classes:mixed,rules:DEFAULT_BATTLE_RULES,team:mixedTeam,characters:mixedCharacters,actionLogs:mixedLogs,seed:mixedSeed}
  const mixedResult=simulateStageBattle(mixedInput)
  const mixedEdgeResult=simulateEdgeStageBattle(mixedInput)
  assert.deepEqual(mixedEdgeResult,mixedResult,stage.id+': Edge replay must match client for mixed manual/AUTO skill battle')
  mixedScenarios++
 }
 console.log('Campaign mixed-control replay verified: '+mixedScenarios+' four-Ranger stages with alternating manual skills and AUTO actions.')
 let realRosterScenarios=0
 const realTeamIds=[
  ['brown_test','mha_bakugo_u1653h-ba','mha_ochaco_u1658e-ur'],
  ['brown_test','mha_bakugo_u1653e-ba','mha_todoroki_u1655e-to'],
  ['mha_bakugo_u1653e-ba','mha_ochaco_u1658e-ur','mha_todoroki_u1655e-to'],
  ['brown_test','mha_bakugo_u1653e-ba','mha_ochaco_u1658e-ur','mha_todoroki_u1655e-to'],
 ]
 const realTeams=await Promise.all(realTeamIds.map(async ids=>Promise.all(ids.map(async id=>{
  const raw=JSON.parse(await readFile(path.join('data/game/classes',id+'.json'),'utf8'))
  return {...raw,skillEnabled:true,usesSkillGauge:false}
 }))))
 for(let teamIndex=0;teamIndex<realTeams.length;teamIndex++){
  const realClasses=realTeams[teamIndex]
  for(const stage of sorted){
   const realTeam=realClasses.map((cls,i)=>({classId:cls.id,characterId:cls.characterId,...slots[i]}))
   const realCharacters=realClasses.map(cls=>({character_id:cls.characterId,level:2}))
   const realSeed=0x246000+teamIndex*10000+stage.chapter*100+stage.order
   const realLogs=buildLogs(stage,enemies,realClasses,2,realSeed,true)
   assert.ok(realLogs.some(w=>w.actions.some(a=>a.automated===false&&a.action==='skill1')),stage.id+': real roster must execute a manual skill (team '+teamIndex+')')
   const realInput={stage,enemies:[...enemies.values()],classes:realClasses,rules:DEFAULT_BATTLE_RULES,team:realTeam,characters:realCharacters,actionLogs:realLogs,seed:realSeed}
   const realResult=simulateStageBattle(realInput)
   const realEdgeResult=simulateEdgeStageBattle(realInput)
   assert.deepEqual(realEdgeResult,realResult,stage.id+': real LINE Rangers/MHA skill replay must match Edge (team '+teamIndex+')')
   realRosterScenarios++
  }
 }
 console.log('Real roster replay verified: '+realRosterScenarios+' client/Edge scenarios across all 100 stages, using Brown, Bakugo, Ochaco and Todoroki skill sets.')} finally { await rm(tmp,{recursive:true,force:true}) }

console.log('Campaign audit passed: '+ids.size+' stages, '+waveCount+' waves, '+encounterCount+' enemy placements, '+bossCount+' boss stages.')
