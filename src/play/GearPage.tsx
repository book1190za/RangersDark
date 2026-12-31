import { useState } from 'react'
import type { RangerData } from './playerRoster'
import { getLang } from './i18n'
import { useCollection, itemByUid, ownerOf, equipGear, unequipGear, heroStats, heroLevel, heroExp, heroExpToNext, useHeroExpItem, setHeroLevel, gearEnhancementQuote, enhanceGear } from './collection'
import { GEAR_BY_ID, GEAR_SLOTS, type GearSlot } from '@/lib/gear'
import { characterNameOf } from './ClassSelection'
import { fmtNum, loadProfile } from './profile'

const words={
 en:{title:'ARMORY',sub:'Equip weapons, armor and accessories. Every option affects battle stats.',hero:'RANGER',level:'LEVEL',inventory:'INVENTORY',equipped:'EQUIPPED',weapon:'Weapon',armor:'Armor',acc:'Accessory',equip:'EQUIP',remove:'REMOVE',empty:'No gear in this slot.',hp:'HP',atk:'ATK',def:'DEF',spd:'SPD',crit:'CRIT',critDmg:'CRIT DMG',hit:'HIT',evade:'EVADE',skillHit:'SKILL HIT',skillRes:'SKILL RES',power:'Effective stats',owned:'Owned Rangers',exp:'EXP',expItem:'EXP item',useExp:'USE EXP ITEM',toNext:'to next level',max:'MAX LEVEL'},
 th:{title:'คลังยุทโธปกรณ์',sub:'ใส่อาวุธ เกราะ และเครื่องประดับ ทุกค่าสถานะส่งผลต่อการต่อสู้จริง',hero:'ตัวละคร',level:'เลเวล',inventory:'คลังเกียร์',equipped:'สวมใส่อยู่',weapon:'อาวุธ',armor:'เกราะ',acc:'เครื่องประดับ',equip:'สวมใส่',remove:'ถอด',empty:'ไม่มีเกียร์ในช่องนี้',hp:'พลังชีวิต',atk:'โจมตี',def:'ป้องกัน',spd:'ความเร็ว',crit:'คริติคอล',critDmg:'ความแรงคริ',hit:'แม่นยำ',evade:'หลบหลีก',skillHit:'แม่นสกิล',skillRes:'ต้านสกิล',power:'ค่าสถานะหลังคำนวณ',owned:'ตัวละครที่มี',exp:'EXP',expItem:'ไอเทม EXP',useExp:'ใช้ไอเทม EXP',toNext:'เพื่อเลเวลถัดไป',max:'เลเวลสูงสุด'},
 zh:{title:'軍械庫',sub:'裝備武器、防具與飾品。所有選項都會影響實際戰鬥能力。',hero:'角色',level:'等級',inventory:'裝備庫',equipped:'已裝備',weapon:'武器',armor:'防具',acc:'飾品',equip:'裝備',remove:'卸下',empty:'此欄位沒有裝備。',hp:'生命',atk:'攻擊',def:'防禦',spd:'速度',crit:'暴擊',critDmg:'暴擊傷害',hit:'命中',evade:'閃避',skillHit:'技能命中',skillRes:'技能抗性',power:'實際能力值',owned:'已擁有角色',exp:'經驗值',expItem:'經驗道具',useExp:'使用經驗道具',toNext:'升級所需',max:'最高等級'},
 jp:{title:'アーモリー',sub:'武器・防具・アクセサリーを装備。すべてのオプションが戦闘に反映されます。',hero:'レンジャー',level:'レベル',inventory:'ギア一覧',equipped:'装備中',weapon:'武器',armor:'防具',acc:'アクセサリー',equip:'装備',remove:'外す',empty:'このスロットに装備はありません。',hp:'HP',atk:'攻撃',def:'防御',spd:'速度',crit:'クリティカル',critDmg:'クリダメ',hit:'命中',evade:'回避',skillHit:'スキル命中',skillRes:'スキル耐性',power:'実際のステータス',owned:'所持レンジャー',exp:'EXP',expItem:'EXPアイテム',useExp:'EXPアイテムを使う',toNext:'次のレベルまで',max:'最大レベル'}
}
const statKeys=['hp','atk','def','spd','crit','critDmg','hit','evade','skillHit','skillRes'] as const
export default function GearPage({data,onBack}:{data:RangerData[];onBack:()=>void}){
 const lang=(getLang() in words?getLang():'en') as keyof typeof words, w=words[lang]
 const c=useCollection()
 const [profile,setProfile]=useState(loadProfile)
 const [feedback,setFeedback]=useState('')
 const owned=data.filter(d=>c.ownedCharacters.includes(d.gameplayCharacter.id))
 const [heroId,setHeroId]=useState(owned[0]?.playId??'')
 const hero=owned.find(d=>d.playId===heroId)??owned[0]
 const [slot,setSlot]=useState<GearSlot>('weapon')
 const current=hero?c.equip[hero.playId]?.[slot]:undefined
 const available=c.gear.filter(g=>GEAR_BY_ID[g.tpl]?.slot===slot)
 const stats=hero?heroStats(c,hero.playId,hero.config):null
 const statLabels:Record<string,string>={hp:w.hp,atk:w.atk,def:w.def,spd:w.spd,crit:w.crit,critDmg:w.critDmg,hit:w.hit,evade:w.evade,skillHit:w.skillHit,skillRes:w.skillRes}
 const fmt=(n:number)=>Number.isInteger(n)?n.toLocaleString():n.toFixed(1)
 const enhancementText=(uid:string)=>gearEnhancementQuote(uid)
 return <main className="rd-gacha rd-armory">
  <button className="rd-gacha-back" onClick={onBack}>← BACK</button>
  <header className="rd-gacha-head"><span>RANGERSDARK / EQUIPMENT SYSTEM</span><h1>{w.title}</h1><p>{w.sub}</p><div className="rd-gacha-wallet"><b>● {fmtNum(profile.gold)} Gold</b><b>✦ {c.enhanceStones} Basic Stone</b><b>◆ {c.advancedEnhanceStones} Advanced Stone</b></div>{feedback&&<p role="status">{feedback}</p>}</header>
  <section className="rd-armory-select"><label>{w.hero}<select value={hero?.playId??''} onChange={e=>setHeroId(e.target.value)}>{owned.map(d=><option key={d.playId} value={d.playId}>{characterNameOf(d)} · {d.gameplayClass.names.en}</option>)}</select></label>{hero&&<label>{w.level}<input type="number" min="1" max="60" value={heroLevel(c,hero.playId)} onChange={e=>setHeroLevel(hero.playId,Number(e.target.value))}/></label>}</section>
  {!hero?<p className="rd-gacha-empty">{w.owned}: 0</p>:<>
   <section className="rd-armory-stats"><h2>{w.power}</h2><div className="rd-hero-exp"><div><b>Lv.{heroLevel(c,hero.playId)} · {heroLevel(c,hero.playId)>=60?w.max:`${heroExp(c,hero.playId).toLocaleString()} / ${heroExpToNext(heroLevel(c,hero.playId)).toLocaleString()} ${w.exp}`}</b><small className="rd-exp-item-count"><img src="/gear/exp_tome.svg" alt=""/>{w.expItem}: {c.expItems}</small></div><div className="rd-hero-exp-track"><i style={{width:`${heroLevel(c,hero.playId)>=60?100:Math.min(100,heroExp(c,hero.playId)/heroExpToNext(heroLevel(c,hero.playId))*100)}%`}}/></div><button disabled={!c.expItems||heroLevel(c,hero.playId)>=60} onClick={()=>useHeroExpItem(hero.playId)}>{w.useExp} (+250 EXP)</button></div><div>{statKeys.map(k=><div key={k}><small>{statLabels[k]}</small><b>{fmt((stats as any)?.[k]??0)}</b></div>)}</div></section>
   <section className="rd-armory-slots"><h2>{w.equipped}</h2><div>{GEAR_SLOTS.map(s=>{const it=current&&s===slot?itemByUid(c,current):itemByUid(c,c.equip[hero.playId]?.[s]??'');return <button key={s} className={slot===s?'active':''} onClick={()=>setSlot(s)}><small>{w[s]}</small><b>{it?it.uid.split('#')[0].replaceAll('_',' ').toUpperCase():'—'}</b></button>})}</div></section>
   <section className="rd-armory-inventory"><header><h2>{w.inventory} · {w[slot]}</h2><span>{available.length}</span></header>{available.length===0?<p className="rd-gacha-empty">{w.empty}</p>:<div className="rd-armory-grid">{available.map(it=>{const tpl=GEAR_BY_ID[it.tpl],owner=ownerOf(c,it.uid),isEquipped=current===it.uid;return <article key={it.uid} className={'rd-armory-item '+tpl.rarity}><div className="rd-armory-item-top"><img src={tpl.icon} alt=""/><div><b>{tpl.name[lang]}</b><small>{tpl.rarity.toUpperCase()} · +{it.level} · {tpl.set.toUpperCase()}</small></div></div><p>{tpl.main.stat.toUpperCase()} +{tpl.main.value}%</p><small>Options: {it.subs.map(x=>x.stat.toUpperCase()+' +'+x.value).join(' / ')}</small><div className="rd-enhance-info"><small>Gold: {enhancementText(it.uid)?.gold.toLocaleString() ?? '—'} · {enhancementText(it.uid)?.basicStones ?? 0} Basic Stone · {enhancementText(it.uid)?.advancedStones ?? 0} Advanced Stone</small><small>Success: {Math.round((enhancementText(it.uid)?.successRate ?? 0)*100)}% · Next: +{Math.min(20,it.level+1)}</small></div><footer>{owner&&owner!==hero.playId?<span>Equipped by another Ranger</span>:isEquipped?<button onClick={()=>unequipGear(hero.playId,slot)}>{w.remove}</button>:<button onClick={()=>equipGear(hero.playId,it.uid)}>{w.equip}</button>}<button className="rd-enhance" disabled={it.level>=20 || profile.gold<(enhancementText(it.uid)?.gold??Infinity) || c.enhanceStones<(enhancementText(it.uid)?.basicStones??0) || c.advancedEnhanceStones<(enhancementText(it.uid)?.advancedStones??0)} onClick={()=>{const result=enhanceGear(it.uid);setProfile(loadProfile());setFeedback(result.ok?(result.success?'สำเร็จ! '+it.uid+' +'+result.level:'ตีบวกไม่สำเร็จ · ระดับยังคง +'+result.level):({'max-level':'ถึงระดับสูงสุดแล้ว','not-enough-gold':'Gold ไม่เพียงพอ','not-enough-stones':'หินตีบวกไม่เพียงพอ','missing-item':'ไม่พบอุปกรณ์'} as Record<string,string>)[result.reason]);}}>{it.level>=20?'MAX':'ENHANCE'}</button></footer></article>})}</div>}</section>
  </>}
 </main>
}
