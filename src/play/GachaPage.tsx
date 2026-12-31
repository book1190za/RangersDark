import { useEffect, useMemo, useState } from 'react'
import type { RangerData } from './playerRoster'
import { getLang } from './i18n'
import { addGear, getCollection, itemByUid, unlockCharacter, useCollection } from './collection'
import { fmtNum, loadProfile, saveProfile } from './profile'
import { GEAR, GEAR_BY_ID, isPctStat, type GearItem } from '@/lib/gear'
import { characterNameOf } from './ClassSelection'

type Lang = 'en' | 'th' | 'zh' | 'jp'
type PullResult = { kind:'ranger'|'gear'; name:string; rarity:number; isNew:boolean; detail:string; image:string; stats:string[] }
const words = {
 en:{title:'SUMMON GATE',sub:'Choose a banner, inspect its pool, then summon your next battle partner.',ranger:'RANGER BANNER',gear:'GEAR BANNER',single:'SUMMON ×1',ten:'SUMMON ×10',cost:'SUMMON COST',gems:'Gems',result:'SUMMON RESULTS',close:'CLOSE',owned:'Owned Rangers',new:'NEW RANGER',duplicate:'Duplicate → 1,000 Gold',gold:'Gold',inventory:'Gear inventory',empty:'Choose a banner and summon to reveal rewards.',weapon:'Weapon',armor:'Armor',acc:'Accessory',pool:'AVAILABLE IN THIS BANNER',featured:'FEATURED POOL',reveal:'REVEALING REWARDS',skip:'REVEAL ALL',acquired:'ACQUIRED',main:'MAIN STAT',element:'ELEMENT BONUS',displayTier:'Visual tier only · character stars do not change base stats',ownedCount:'COLLECTED',rangerDesc:'All playable Rangers currently in the roster can appear.',gearDesc:'All 15 gear designs can appear. Each copy rolls its own options.',noFunds:'Not enough currency',need:'Required'},
 th:{title:'ประตูอัญเชิญ',sub:'เลือกตู้ ตรวจสอบของในตู้ แล้วอัญเชิญสมาชิกใหม่เข้าสู่ทีม',ranger:'ตู้ตัวละคร',gear:'ตู้เกียร์',single:'สุ่ม 1 ครั้ง',ten:'สุ่ม 10 ครั้ง',cost:'ค่าใช้จ่าย',gems:'เพชร',result:'ผลการสุ่ม',close:'ปิด',owned:'ตัวละครที่มี',new:'ตัวละครใหม่',duplicate:'ตัวซ้ำ → รับทอง 1,000',gold:'ทอง',inventory:'เกียร์ในคลัง',empty:'เลือกตู้แล้วกดสุ่มเพื่อเปิดเผยรางวัล',weapon:'อาวุธ',armor:'เกราะ',acc:'เครื่องประดับ',pool:'รายการที่สุ่มได้จากตู้นี้',featured:'ไฮไลต์ในตู้',reveal:'กำลังเปิดเผยรางวัล',skip:'เปิดทั้งหมด',acquired:'ได้รับแล้ว',main:'ค่าสถานะหลัก',element:'โบนัสธาตุ',displayTier:'ดาวเป็นระดับแสดงผลเท่านั้น ไม่เพิ่มค่าสถานะพื้นฐาน',ownedCount:'มีแล้ว',rangerDesc:'สุ่มได้จากตัวละครที่เล่นได้ทั้งหมดในรายชื่อตอนนี้',gearDesc:'สุ่มได้จากเกียร์ทั้ง 15 แบบ แต่ละชิ้นมีค่าสุ่มเฉพาะตัว',noFunds:'เงินไม่เพียงพอ',need:'ต้องใช้'},
 zh:{title:'召喚之門',sub:'選擇卡池、查看內容，再召喚新的戰鬥夥伴。',ranger:'角色卡池',gear:'裝備卡池',single:'召喚 ×1',ten:'召喚 ×10',cost:'召喚花費',gems:'寶石',result:'召喚結果',close:'關閉',owned:'已擁有角色',new:'新角色',duplicate:'重複角色 → 1,000 金幣',gold:'金幣',inventory:'裝備庫',empty:'選擇卡池並召喚以揭曉獎勵。',weapon:'武器',armor:'防具',acc:'飾品',pool:'本卡池可獲得',featured:'精選內容',reveal:'正在揭曉獎勵',skip:'全部揭曉',acquired:'已獲得',main:'主要屬性',element:'元素加成',displayTier:'星級僅供視覺展示，不影響基礎能力',ownedCount:'已收集',rangerDesc:'目前所有可遊玩的角色皆有機會出現。',gearDesc:'可獲得全部 15 種裝備，每件都有獨立隨機屬性。',noFunds:'貨幣不足',need:'需要'},
 jp:{title:'召喚ゲート',sub:'ガチャを選び、ラインナップを確認して仲間を召喚しよう。',ranger:'レンジャーガチャ',gear:'ギアガチャ',single:'1回召喚',ten:'10回召喚',cost:'召喚コスト',gems:'ジェム',result:'召喚結果',close:'閉じる',owned:'所持レンジャー',new:'新レンジャー',duplicate:'重複 → ゴールド1,000',gold:'ゴールド',inventory:'ギア所持数',empty:'ガチャを選んで召喚すると報酬が表示されます。',weapon:'武器',armor:'防具',acc:'アクセサリー',pool:'このガチャの提供内容',featured:'ピックアップ',reveal:'報酬を公開中',skip:'すべて公開',acquired:'獲得済み',main:'メインステータス',element:'属性ボーナス',displayTier:'星は表示用ランクです。基礎能力は変化しません',ownedCount:'所持',rangerDesc:'現在プレイ可能な全レンジャーが出現します。',gearDesc:'全15種類のギアが出現し、個別のランダム能力が付きます。',noFunds:'通貨が足りません',need:'必要'}
}
const pick = <T,>(items:T[]) => items[Math.floor(Math.random()*items.length)]
const rarity = () => { const n=Math.random(); return n<.05?5:n<.25?4:3 }
const statName:Record<string,string>={hp:'HP',atk:'ATK',def:'DEF',spd:'SPD',crit:'CRIT',critDmg:'CRIT DMG',hit:'HIT',evade:'EVADE',skillHit:'SKILL HIT',skillRes:'SKILL RES',skillEvade:'SKILL EVADE',skillDmgRes:'SKILL DMG RES'}
function gearLines(item:GearItem,w:typeof words[Lang]) {
 const tpl=GEAR_BY_ID[item.tpl]; if(!tpl)return []
 return [w.main+': '+(statName[tpl.main.stat]??tpl.main.stat)+' +'+tpl.main.value+(isPctStat(tpl.main.stat)?'%':''),...item.subs.map(x=>(statName[x.stat]??x.stat)+' +'+x.value),w.element+': '+(statName[item.elem.stat]??item.elem.stat)+' +'+item.elem.value]
}
export default function GachaPage({data,onBack}:{data:RangerData[];onBack:()=>void}) {
 const rawLang=getLang(),lang=(rawLang in words?rawLang:'en') as Lang,w=words[lang]
 const collection=useCollection()
 const [tab,setTab]=useState<'ranger'|'gear'>('ranger')
 const [results,setResults]=useState<PullResult[]>([])
 const [profile,setProfile]=useState(loadProfile)
 const [revealed,setRevealed]=useState(0)
 const [revealing,setRevealing]=useState(false)
 const [notice,setNotice]=useState('')
 const characters=useMemo(()=>Array.from(new Map(data.map(d=>[d.gameplayCharacter.id,d])).values()),[data])
 const owned=collection.ownedCharacters.length,totalGear=collection.gear.length
 useEffect(()=>{if(!revealing)return;if(revealed>=results.length){setRevealing(false);return}const timer=window.setTimeout(()=>setRevealed(n=>Math.min(results.length,n+1)),430);return()=>window.clearTimeout(timer)},[revealing,revealed,results.length])
 const draw=(count:number)=>{
  if(revealing)return
  const cost=tab==='ranger'?(count===1?50:450):(count===1?40:200),p=loadProfile()
  if(tab==='ranger'&&p.gem<cost){setNotice(w.noFunds+' · '+w.need+' '+cost+' '+w.gems);return}
  if(tab==='gear'&&p.gold<cost){setNotice(w.noFunds+' · '+w.need+' '+cost+' '+w.gold);return}
  setNotice('');if(tab==='ranger')p.gem-=cost;else p.gold-=cost
  const out:PullResult[]=[]
  for(let i=0;i<count;i++){
   if(tab==='ranger'){
    const row=pick(characters);if(!row)continue
    const isNew=unlockCharacter(row.gameplayCharacter.id);if(!isNew)p.gold+=1000
    out.push({kind:'ranger',name:characterNameOf(row),rarity:rarity(),isNew,detail:isNew?w.new:w.duplicate,image:'/rangers/'+row.item.id+'/thumb.png',stats:[row.gameplayClass.names.en]})
   }else{
    const tpl=pick(GEAR),uid=addGear(tpl.id),item=uid?itemByUid(getCollection(),uid):undefined
    out.push({kind:'gear',name:tpl.name[lang],rarity:({common:1,rare:2,epic:3,legend:4,mythic:5} as const)[tpl.rarity],isNew:true,detail:w[tpl.slot]+' · '+tpl.rarity.toUpperCase(),image:tpl.icon,stats:item?gearLines(item,w):[]})
   }
  }
  saveProfile(p);setProfile({...p});setResults(out);setRevealed(0);setRevealing(out.length>0)
 }
 const featured=characters.find(x=>!collection.ownedCharacters.includes(x.gameplayCharacter.id))??characters[0]
 return <main className="rd-gacha rd-gacha-premium">
  <button className="rd-gacha-back" onClick={onBack}>← BACK</button>
  <header className="rd-gacha-head"><span>RANGERSDARK / SUMMON SYSTEM</span><h1>{w.title}</h1><p>{w.sub}</p><div className="rd-gacha-wallet"><b>◆ {fmtNum(profile.gem)} {w.gems}</b><b>● {fmtNum(profile.gold)} {w.gold}</b></div></header>
  <div className="rd-gacha-tabs"><button className={tab==='ranger'?'active':''} onClick={()=>{if(!revealing){setTab('ranger');setResults([]);setNotice('')}}}>✦ {w.ranger}</button><button className={tab==='gear'?'active':''} onClick={()=>{if(!revealing){setTab('gear');setResults([]);setNotice('')}}}>⚒ {w.gear}</button></div>
  <section className={'rd-gacha-hero '+(tab==='gear'?'gear-banner':'ranger-banner')}>
   <div className="rd-gacha-hero-copy"><small>{w.featured} · {tab==='ranger'?'PLAYABLE ROSTER':'15 DESIGNED ITEMS'}</small><h2>{tab==='ranger'?'RANGER RECRUITMENT':'ARCANE GEAR FORGE'}</h2><p>{tab==='ranger'?w.rangerDesc:w.gearDesc}</p><div className="rd-gacha-tier-row"><span>★ 5</span><span>★ 4</span><span>★ 3</span><small>{w.displayTier}</small></div></div>
   {tab==='ranger'&&featured?<div className="rd-gacha-feature-art"><img src={'/rangers/'+featured.item.id+'/thumb.png'} alt={characterNameOf(featured)}/><b>{characterNameOf(featured)}</b><small>{w.featured}</small></div>:<div className="rd-gacha-feature-gear">{['katana_blaze','blade_frost','plate_dawn'].map(id=><img key={id} src={GEAR_BY_ID[id].icon} alt={GEAR_BY_ID[id].name[lang]}/>)}</div>}
   <div className="rd-gacha-banner-count"><strong>{tab==='ranger'?owned+'/'+characters.length:totalGear+' GEAR'}</strong><small>{tab==='ranger'?w.ownedCount:w.inventory}</small></div>
  </section>
  <section className="rd-gacha-pool"><header><h2>{w.pool}</h2><span>{tab==='ranger'?characters.length:GEAR.length} ITEMS</span></header><div className="rd-gacha-pool-grid">{tab==='ranger'?characters.map(row=><article key={row.gameplayCharacter.id} className={collection.ownedCharacters.includes(row.gameplayCharacter.id)?'is-owned':''}><img src={'/rangers/'+row.item.id+'/thumb.png'} alt={characterNameOf(row)}/><b>{characterNameOf(row)}</b><small>{collection.ownedCharacters.includes(row.gameplayCharacter.id)?w.ownedCount:row.gameplayClass.names.en}</small></article>):GEAR.map(tpl=><article key={tpl.id} className={'gear-'+tpl.rarity}><img src={tpl.icon} alt={tpl.name[lang]}/><b>{tpl.name[lang]}</b><small>{w[tpl.slot]} · {tpl.rarity.toUpperCase()}</small><em>{statName[tpl.main.stat]??tpl.main.stat} +{tpl.main.value}%</em></article>)}</div></section>
  <section className="rd-gacha-actions"><div><small>{w.cost}</small><b>{tab==='ranger'?'50 / 450 Gems':'40 / 200 Gold'}</b></div><button disabled={revealing} onClick={()=>draw(1)}>{w.single}</button><button className="gold" disabled={revealing} onClick={()=>draw(10)}>{w.ten}</button></section>
  {notice&&<p className="rd-gacha-notice" role="status">{notice}</p>}
  <section className="rd-gacha-results"><header><h2>{w.result}</h2><span>{results.length?revealed+' / '+results.length:'—'}</span></header>{results.length===0?<p className="rd-gacha-empty">{w.empty}</p>:<><div className="rd-gacha-grid">{results.map((r,i)=><article key={i} className={'rd-pull rarity-'+r.rarity+' '+(i<revealed?'is-revealed':'is-hidden')} style={{'--reveal-delay':(i*55)+'ms'} as React.CSSProperties}><div className="rd-pull-art"><img src={r.image} alt={r.name}/><span>{'★'.repeat(r.rarity)}</span></div><strong>{r.name}</strong><span>{r.detail}</span>{r.stats.map((line,j)=><small className="rd-pull-stat" key={j}>{line}</small>)}<em>{r.isNew?w.new:r.kind==='ranger'?'DUPLICATE':w.acquired}</em></article>)}</div>{revealing&&<div className="rd-gacha-reveal-status"><span>{w.reveal} · {revealed}/{results.length}</span><button onClick={()=>{setRevealed(results.length);setRevealing(false)}}>{w.skip}</button></div>}</>}<button className="rd-gacha-close" onClick={()=>{setResults([]);setRevealing(false);setRevealed(0)}}>{w.close}</button></section>
  <p className="rd-gacha-foot">{tab==='ranger'?w.displayTier:w.gearDesc} · Gear stat rolls are stored on each owned item and flow into the Armory and battle calculation.</p>
 </main>
}
