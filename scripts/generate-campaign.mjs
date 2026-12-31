import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),ED=path.join(ROOT,'data/game/enemies'),SD=path.join(ROOT,'data/game/stages'),MD=path.join(ROOT,'public/maps'),PD=path.join(ROOT,'public/gameplay')
const read=async f=>JSON.parse(await fs.readFile(f,'utf8')),write=async(f,v)=>{await fs.mkdir(path.dirname(f),{recursive:true});await fs.writeFile(f,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n','utf8')}
const T=[
['Whispering Woods','ป่ากระซิบ','細語森林','ささやきの森',['Mossfang','Root Stalker','Grove Warden','Ancient Treant'],['เขี้ยวมอส','ผู้ล่ารากไม้','ผู้พิทักษ์พฤกษา','เทรนต์โบราณ']],
['Ember Canyon','หุบเขาเพลิง','餘燼峽谷','残り火の峡谷',['Ash Raider','Cinder Hound','Flame Oracle','Magma Tyrant'],['โจรเถ้าถ่าน','สุนัขเพลิง','นักพยากรณ์เพลิง','ทรราชแมกมา']],
['Sunken Kingdom','อาณาจักรจมบาดาล','沉沒王國','沈没王国',['Reef Marauder','Tide Siren','Abyss Guard','Leviathan King'],['โจรแนวปะการัง','ไซเรนวารี','องครักษ์ห้วงลึก','ราชาเลวีอาธาน']],
['Frostbound Peaks','ยอดเขาน้ำแข็ง','霜縛群峰','氷結の峰',['Frost Brute','Glacier Scout','Snow Witch','Glacier Colossus'],['ยักษ์น้ำแข็ง','หน่วยลาดตระเวนธารน้ำแข็ง','แม่มดหิมะ','ยักษ์ธารน้ำแข็ง']],
['Cursed Wastes','ดินแดนต้องสาป','詛咒荒原','呪われた荒野',['Rot Walker','Dune Stalker','Plague Shaman','Carrion Overlord'],['ผู้เดินเน่าเปื่อย','ผู้ล่าเนินทราย','หมอผีโรคระบาด','จ้าวซากศพ']],
['Skyforge Citadel','ป้อมช่างฟ้า','天空鍛造要塞','天空鍛冶要塞',['Iron Vanguard','Aerial Lancer','Storm Engineer','Skyforge Titan'],['แนวหน้าศัสตราเหล็ก','หอกเวหา','วิศวกรพายุ','ไททันช่างฟ้า']],
['Verdant Abyss','หุบเหวพฤกษา','翠綠深淵','緑の深淵',['Thorn Reaper','Spore Hunter','Bloom Witch','Worldroot Horror'],['ยมทูตหนาม','พรานสปอร์','แม่มดบุปผา','อสุรกายรากโลก']],
['Crimson Moon','จันทราโลหิต','猩紅之月','紅き月',['Bloodbound','Moon Stalker','Scarlet Seer','Crimson Archon'],['ผู้ผูกพันโลหิต','ผู้ล่าจันทรา','ผู้หยั่งรู้สีชาด','อาร์คอนสีชาด']],
['Astral Rift','รอยแยกดารา','星界裂隙','星界の裂け目',['Void Drifter','Star Eater','Astral Keeper','Eclipse Devourer'],['ผู้เร่ร่อนสุญญะ','ผู้กลืนดวงดาว','ผู้พิทักษ์ดารา','ผู้กลืนสุริยคราส']],
['Eclipse Throne','บัลลังก์สุริยคราส','日蝕王座','蝕の玉座',['Dread Knight','Eclipse Wraith','Night Sovereign','The Eternal Eclipse'],['อัศวินหายนะ','วิญญาณคราส','จอมราชันรัตติกาล','สุริยคราสนิรันดร์']]
]
const N=[['Border Patrol','ด่านชายแดน','邊境巡邏','国境警備'],['Broken Trail','เส้นทางแตกหัก','破碎小徑','砕けた道'],['Ambush Point','จุดซุ่มโจมตี','伏擊點','待ち伏せ地点'],['Forgotten Camp','ค่ายที่สาบสูญ','遺忘營地','忘れられた野営地'],["Guardian's Trial",'บททดสอบผู้พิทักษ์','守護者試煉','守護者の試練'],["Warden's Path",'เส้นทางผู้คุม','守衛之路','番人の道'],['Shattered Gate','ประตูพังทลาย','破碎之門','砕けた門'],['Last Stronghold','ป้อมปราการสุดท้าย','最後堡壘','最後の砦'],["King's Approach",'ทางสู่ราชัน','王者之路','王への道'],['Chapter Finale','ศึกตัดสินบท','章末決戰','章の最終決戦']]
const A=['mob','sniper','healer','control','poison','elite'],assets=await read(path.join(ROOT,'data/game/stage-enemy-assets.json'))
if(!Array.isArray(assets)||assets.length<8||new Set(assets).size!==assets.length)throw new Error('Stage enemy asset manifest must contain at least 8 unique monster IDs')
const assetAt=(chapter,slot)=>assets.length>=80?assets[(chapter-1)*8+slot]:assets[(chapter-1+slot)%assets.length]
const base={mob:await read(path.join(ED,'training_croc.json')),sniper:await read(path.join(ED,'u91005-nut.json')),healer:await read(path.join(ED,'u91011-della.json')),control:await read(path.join(ED,'u91022-thor.json')),poison:await read(path.join(ED,'u91028-paul.json')),boss:await read(path.join(ED,'training_boss.json'))}
const P=[['#071b1b','#24553f','#b1a66a'],['#260f0a','#85391f','#f6a13a'],['#061b2b','#145b73','#75d7d0'],['#101b32','#52779c','#d8efff'],['#1b111b','#5b293d','#d18b59'],['#10182d','#315d7d','#7bd8ef'],['#0d2019','#286047','#9edb80'],['#260d20','#7d2146','#ff6f7d'],['#10112d','#393d8b','#a8b8ff'],['#130d20','#4b285d','#f3c76b']]
await fs.mkdir(MD,{recursive:true})
for(let i=0;i<10;i++){const p=P[i],n=String(i+1).padStart(2,'0'),a=p[0],b=p[1],c=p[2],h=Array.from({length:9},(_,j)=>'L'+j*200+' '+(390+(j*97+i*41)%180)).join(' '),dots=Array.from({length:22},(_,j)=>'<circle cx="'+((j*173+i*59)%1600)+'" cy="'+(430+(j*71)%340)+'" r="'+(18+(j*13)%55)+'"/>').join('');const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="'+a+'"/><stop offset="1" stop-color="'+b+'"/></linearGradient><radialGradient id="g"><stop stop-color="'+c+'" stop-opacity=".65"/><stop offset="1" stop-color="'+c+'" stop-opacity="0"/></radialGradient></defs><rect width="1600" height="900" fill="url(#s)"/><circle cx="'+(250+i*113%1100)+'" cy="230" r="300" fill="url(#g)"/><path d="M0 600 '+h+' L1600 620 V900 H0Z" fill="'+a+'" opacity=".7"/><path d="M0 720 Q300 '+(570+i*9)+' 600 710 T1200 690 T1600 700 V900 H0Z" fill="'+b+'"/><g fill="'+c+'" opacity=".18">'+dots+'</g><text x="70" y="110" fill="'+c+'" font-family="serif" font-size="42">RANGER EPIC · CHAPTER '+n+'</text></svg>';await fs.writeFile(path.join(MD,'chapter_'+n+'.svg'),svg,'utf8')}
const oldStages=await fs.readdir(SD).catch(()=>[]),count=oldStages.filter(f=>/^c\d+-\d+\.json$/.test(f)).length
if(count!==100){await fs.mkdir(ED,{recursive:true});await fs.mkdir(SD,{recursive:true})
for(let ch=1;ch<=10;ch++){const th=T[ch-1],ids={}
for(let i=0;i<A.length;i++){const type=A[i],src=type==='elite'?base.mob:base[type],id='ch'+String(ch).padStart(2,'0')+'_'+type,e=JSON.parse(JSON.stringify(src)),scale=1+(ch-1)*.31,mul=type==='elite'?1.75:1;e.id=id;e.assetVariantId=assetAt(ch,i);e.stats.hp=Math.round(src.stats.hp*scale*mul);e.stats.attack=Math.max(20,Math.round(src.stats.attack*scale*(type==='elite'?1.25:1)));e.stats.critRate=Math.min(45,src.stats.critRate+(ch-1)*1.2);const name=th[4][i%4],thName=th[5][i%4];e.names={zh:th[2]+' · '+name,en:th[0]+' '+['Raider','Marksman','Mender','Disruptor','Plaguebearer','Elite'][i],th:th[1]+' · '+thName,jp:th[3]+' · '+name};e.description='Chapter '+ch+' campaign enemy.';if(e.skill){e.skill.name=type==='healer'?'Field Mend':type==='control'?'Thunder Lock':type==='poison'?'Venom Burst':'Dark Pulse';e.skill.description='Chapter '+ch+' enemy skill.'}e.abilities=(e.abilities||[]).filter(x=>x.trigger!=='selfDied');if(type==='elite')e.skillActivationRate=Math.min(65,(e.skillActivationRate||20)+10);ids[type]=id;const f=path.join(ED,id+'.json');if(!await fs.access(f).then(()=>true).catch(()=>false))await write(f,e)}
for(const bt of ['boss_mid','boss_final']){const id='ch'+String(ch).padStart(2,'0')+'_'+bt,final=bt==='boss_final',e=JSON.parse(JSON.stringify(base.boss)),scale=1+(ch-1)*.31;e.id=id;e.assetVariantId=assetAt(ch,final?7:6);e.stats.hp=Math.round(base.boss.stats.hp*scale*(final?3.1:2.25));e.stats.attack=Math.round(base.boss.stats.attack*scale*(final?1.25:1.05));e.stats.critRate=Math.min(50,20+(ch-1)*1.5);const name=th[4][final?3:2],thName=th[5][final?3:2];e.names={zh:th[2]+' · '+name,en:th[0]+' '+(final?'Final Boss':'Guardian'),th:th[1]+' · '+thName,jp:th[3]+' · '+name};e.description=(final?'Final chapter boss':'Chapter guardian')+' of '+th[0]+'.';e.skill.name=final?'Cataclysm':"Guardian's Wrath";e.skill.description='A devastating area attack from '+e.names.en+'.';e.abilities=[];e.skillActivationRate=final?45:32;ids[bt]=id;const f=path.join(ED,id+'.json');if(!await fs.access(f).then(()=>true).catch(()=>false))await write(f,e)}
const slots=['front-0','front-1','back-0','back-1','back-2']
for(let order=1;order<=10;order++){const id='c'+ch+'-'+order,w=[];const add=(n,types)=>w.push({id:'wave_'+n,name:'Wave '+n,enemies:types.map((type,i)=>({enemyId:ids[type],slot:slots[i]}))});if(order===1)add(1,['mob','sniper']);else if(order===2)add(1,['mob','sniper','healer']);else if(order===3){add(1,['mob','sniper']);add(2,['elite','healer'])}else if(order===4){add(1,['mob','control','sniper']);add(2,['elite','healer','poison'])}else if(order===5){add(1,['mob','sniper','control']);add(2,['elite','boss_mid','healer'])}else if(order===6){add(1,['mob','elite','sniper']);add(2,['control','poison','healer'])}else if(order===7){add(1,['mob','control','sniper']);add(2,['elite','poison','healer'])}else if(order===8){add(1,['mob','sniper']);add(2,['elite','control','healer']);add(3,['poison','sniper'])}else if(order===9){add(1,['mob','elite','sniper']);add(2,['control','poison','healer']);add(3,['elite','sniper','healer'])}else{add(1,['mob','elite','control']);add(2,['poison','sniper','healer']);add(3,['elite','boss_final','control','healer'])}const n=N[order-1],s={schemaVersion:1,id,chapter:ch,order,names:{en:th[0]+' — '+n[0],th:th[1]+' — '+n[1],zh:th[2]+' — '+n[2],jp:th[3]+' — '+n[3]},description:'Chapter '+ch+' · Stage '+order+'/10'+(order===5||order===10?' · BOSS':'')+'. '+w.length+' waves.',mapImage:'/maps/chapter_'+String(ch).padStart(2,'0')+'.svg',waves:w};await write(path.join(SD,id+'.json'),s)}
}
for(const f of oldStages.filter(x=>/^training_\d+\.json$/.test(x)))await fs.rm(path.join(SD,f),{force:true})
}

// Hard boundary: campaign enemies must use dedicated monster assets only.
const MONSTER_ASSET_IDS=assets
const ENEMY_ARCHETYPES=['mob','sniper','healer','control','poison','elite','boss_mid','boss_final']
for(const file of await fs.readdir(ED)){
  const match=file.match(/^ch(\d{2})_(mob|sniper|healer|control|poison|elite|boss_mid|boss_final)\.json$/)
  if(!match) continue
  const enemy=await read(path.join(ED,file))
  const chapter=Number(match[1])
  const archetypeIndex=ENEMY_ARCHETYPES.indexOf(match[2])
  enemy.assetVariantId=assetAt(chapter,archetypeIndex)
  await write(path.join(ED,file),enemy)
}

const ef=(await fs.readdir(ED)).filter(f=>/^ch\d\d_.*\.json$/.test(f)),sf=(await fs.readdir(SD)).filter(f=>/^c\d+-\d+\.json$/.test(f)),enemies=await Promise.all(ef.map(f=>read(path.join(ED,f)))),stages=await Promise.all(sf.map(f=>read(path.join(SD,f))))
stages.sort((a,b)=>a.chapter-b.chapter||a.order-b.order);await write(path.join(PD,'adventure.json'),{enemies,stages});console.log('Campaign ready: '+stages.length+' stages, '+enemies.length+' enemies, 10 chapter maps')
