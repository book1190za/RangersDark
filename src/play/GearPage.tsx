import { useEffect, useMemo, useRef, useState } from 'react'
import type { RangerData } from './playerRoster'
import { getLang } from './i18n'
import { playGameSfx } from './audio'
import { applyServerCollection, applyServerGear, applyServerHeroExp, useCollection, itemByUid, ownerOf, equippedItems, heroLevel, heroExp, heroExpToNext, gearEnhancementQuote } from './collection'
import { GEAR_BY_ID, GEAR_SLOTS, itemLines, type GearSlot } from '@/lib/gear'
import { playerBattleStats } from './stageBattleSimulation'
import { characterNameOf } from './ClassSelection'
import { fmtNum, loadProfile } from './profile'
import { initializeServerProgress } from './account'
import { syncPlayerGear, equipServerGear, unequipServerGear, enhanceServerGear, useServerHeroExp, getPendingGearRequestId, clearPendingGearRequestId } from './gearApi'

const words={
 en:{title:'ARMORY',sub:'Equip weapons, armor and accessories. Gear ownership, equipment and enhancement are verified by the game server.',hero:'RANGER',level:'LEVEL',inventory:'INVENTORY',equipped:'EQUIPPED',weapon:'Weapon',armor:'Armor',acc:'Accessory',equip:'EQUIP',remove:'REMOVE',empty:'No gear in this slot.',main:'Main stat',fixed:'Fixed',options:'Random options',element:'Element line',elementActive:'Active · matching element',elementInactive:'Inactive · element mismatch',hp:'HP',atk:'ATK',def:'DEF',spd:'SPD',crit:'CRIT',critDmg:'CRIT DMG',hit:'HIT',evade:'EVADE',skillHit:'SKILL HIT',skillEvade:'SKILL EVADE',skillRes:'SKILL RES',sourceOnly:'Original LINE Rangers effect · not active in this battle mode',power:'Effective stats',owned:'Owned Rangers',exp:'EXP',expItem:'EXP item',useExp:'USE EXP ITEM',toNext:'to next level',max:'MAX LEVEL',unknownGear:'Unknown gear',moveEquip:'MOVE & EQUIP',legacyReadOnly:'Legacy gear · not verified by server',unrecognizedGear:'Unrecognized gear',unsupportedTemplate:'Template ID',cannotEquip:'Cannot equip until its template is restored',equippedBy:'Equipped by',ownerUnavailable:'Ranger owner name unavailable'},
 th:{title:'คลังยุทโธปกรณ์',sub:'ใส่อาวุธ เกราะ และเครื่องประดับ การครอบครอง สวมใส่ และตีบวกเกียร์จะถูกตรวจสอบโดยเซิร์ฟเวอร์',hero:'ตัวละคร',level:'เลเวล',inventory:'คลังเกียร์',equipped:'สวมใส่อยู่',weapon:'อาวุธ',armor:'เกราะ',acc:'เครื่องประดับ',equip:'สวมใส่',remove:'ถอด',empty:'ไม่มีเกียร์ในช่องนี้',main:'ค่าหลัก',fixed:'ค่าคงที่',options:'ค่าสุ่ม',element:'ค่าธาตุ',elementActive:'ทำงาน · ธาตุตรงกัน',elementInactive:'ไม่ทำงาน · ธาตุไม่ตรงกัน',hp:'พลังชีวิต',atk:'โจมตี',def:'ป้องกัน',spd:'ความเร็ว',crit:'คริติคอล',critDmg:'ความแรงคริ',hit:'แม่นยำ',evade:'หลบหลีก',skillHit:'แม่นสกิล',skillEvade:'หลบสกิล',skillRes:'ต้านสกิล',sourceOnly:'เอฟเฟกต์ต้นฉบับ · ยังไม่ทำงานในโหมดต่อสู้ปัจจุบัน',power:'ค่าสถานะหลังคำนวณ',owned:'ตัวละครที่มี',exp:'EXP',expItem:'ไอเทม EXP',useExp:'ใช้ไอเทม EXP',toNext:'เพื่อเลเวลถัดไป',max:'เลเวลสูงสุด',unknownGear:'ไม่พบข้อมูลชื่อเกียร์',moveEquip:'ย้ายมาใส่',legacyReadOnly:'เกียร์เก่า · ยังไม่ได้ยืนยันกับเซิร์ฟเวอร์',unrecognizedGear:'เกียร์ที่ไม่รู้จัก',unsupportedTemplate:'รหัสแม่แบบ',cannotEquip:'ยังสวมใส่ไม่ได้จนกว่าจะกู้คืนข้อมูลแม่แบบ',equippedBy:'สวมใส่อยู่กับ',ownerUnavailable:'ไม่พบข้อมูลชื่อตัวละครเจ้าของเกียร์'},
 zh:{title:'軍械庫',sub:'裝備持有、穿戴與強化均由伺服器驗證。',hero:'角色',level:'等級',inventory:'裝備庫',equipped:'已裝備',weapon:'武器',armor:'防具',acc:'飾品',equip:'裝備',remove:'卸下',empty:'此欄位沒有裝備。',main:'主要能力',fixed:'固定效果',options:'隨機能力',element:'屬性能力',elementActive:'生效中 · 屬性相符',elementInactive:'未生效 · 屬性不符',hp:'生命',atk:'攻擊',def:'防禦',spd:'速度',crit:'暴擊',critDmg:'暴擊傷害',hit:'命中',evade:'閃避',skillHit:'技能命中',skillEvade:'技能閃避',skillRes:'技能抗性',sourceOnly:'原版 LINE Rangers 效果 · 此戰鬥模式尚未支援',power:'實際能力值',owned:'已擁有角色',exp:'經驗值',expItem:'經驗道具',useExp:'使用經驗道具',toNext:'升級所需',max:'最高等級',unknownGear:'未知裝備',moveEquip:'移動並裝備',legacyReadOnly:'舊裝備 · 尚未經伺服器驗證',unrecognizedGear:'無法識別的裝備',unsupportedTemplate:'模板 ID',cannotEquip:'恢復模板前無法裝備',equippedBy:'裝備角色',ownerUnavailable:'無法取得角色名稱'},
 jp:{title:'アーモリー',sub:'ギアの所持・装備・強化はサーバーで検証されます。',hero:'レンジャー',level:'レベル',inventory:'ギア一覧',equipped:'装備中',weapon:'武器',armor:'防具',acc:'アクセサリー',equip:'装備',remove:'外す',empty:'このスロットに装備はありません。',main:'メイン能力',fixed:'固定効果',options:'追加効果',element:'属性効果',elementActive:'有効 · 属性一致',elementInactive:'無効 · 属性不一致',hp:'HP',atk:'攻撃',def:'防御',spd:'速度',crit:'クリティカル',critDmg:'クリダメ',hit:'命中',evade:'回避',skillHit:'スキル命中',skillEvade:'スキル回避',skillRes:'スキル耐性',sourceOnly:'LINE Rangers 原作効果 · このバトルモードでは未対応',power:'実際のステータス',owned:'所持レンジャー',exp:'EXP',expItem:'EXPアイテム',useExp:'EXPアイテムを使う',toNext:'次のレベルまで',max:'最大レベル',unknownGear:'不明なギア',moveEquip:'移動して装備',legacyReadOnly:'旧ギア · サーバー未検証',unrecognizedGear:'未認識のギア',unsupportedTemplate:'テンプレート ID',cannotEquip:'テンプレート復旧まで装備できません',equippedBy:'装備中のキャラクター',ownerUnavailable:'キャラクター名を取得できません'}
}
const statKeys=['hp','atk','def','spd','crit','critDmg','hit','evade','skillEvade','skillHit','skillRes','skillDmgRes'] as const
export default function GearPage({data,onBack}:{data:RangerData[];onBack:()=>void}){
 const lang=(getLang() in words?getLang():'en') as keyof typeof words, w=words[lang]
 const c=useCollection()
 const [profile,setProfile]=useState(loadProfile)
 const [feedback,setFeedback]=useState('')
 const [serverReady,setServerReady]=useState(false)
 const [busy,setBusy]=useState(false)
 const enhanceRequestIds=useRef<Record<string,string>>({})
 const expRequestIds=useRef<Record<string,string>>({})
 const classToCharacter=useMemo(()=>Object.fromEntries(data.map(item=>[item.playId,item.gameplayCharacter.id])),[data])
 useEffect(()=>{
  let active=true
  ;(async()=>{
   try{
    const progress=await initializeServerProgress()
    if(!active)return
    applyServerCollection(progress.characters,progress.inventory,classToCharacter)
    setProfile(current=>({...current,gold:Number(progress.profile.gold),gem:Number(progress.profile.gems)}))
    const snapshot=await syncPlayerGear()
    if(!active)return
    applyServerGear(snapshot.gear,snapshot.equipment,snapshot.inventory,classToCharacter)
    setProfile(current=>({...current,gold:Number(snapshot.profile.gold),gem:Number(snapshot.profile.gems)}))
    setServerReady(true)
   }catch(error){if(active)setFeedback(error instanceof Error?error.message:'ไม่สามารถโหลดคลังเกียร์จากเซิร์ฟเวอร์ได้')}
  })()
  return()=>{active=false}
 },[classToCharacter])
 const owned=data.filter(d=>c.ownedCharacters.includes(d.gameplayCharacter.id))
 const [heroId,setHeroId]=useState(owned[0]?.playId??'')
 const hero=owned.find(d=>d.playId===heroId)??owned[0]
 const [slot,setSlot]=useState<GearSlot>('weapon')
 const current=hero?c.equip[hero.playId]?.[slot]:undefined
 const available=c.gear.filter(g=>GEAR_BY_ID[g.tpl]?.slot===slot)
 const unknownGear=c.gear.filter(g=>!GEAR_BY_ID[g.tpl])
 const stats=hero?playerBattleStats(hero.gameplayClass,heroLevel(c,hero.playId),Math.max(0,Number(hero.config.stats.skillRes)||0),equippedItems(c,hero.playId),hero.config.element):null
 const statLabels:Record<string,string>={hp:w.hp,atk:w.atk,def:w.def,spd:w.spd,crit:w.crit,critDmg:w.critDmg,hit:w.hit,evade:w.evade,skillEvade:w.skillEvade,skillHit:w.skillHit,skillRes:w.skillRes,skillDmgRes:lang==='th'?'ลดความเสียหายสกิล':lang==='zh'?'技能傷害減免':lang==='jp'?'スキルダメージ軽減':'SKILL DMG RES'}
 const fmt=(n:number)=>Number.isInteger(n)?n.toLocaleString():n.toFixed(1)
 const gearLine=(line:{stat:string;value:number})=>`${statLabels[line.stat]??line.stat.toUpperCase()} +${fmt(line.value)}%`
 const enhancementText=(uid:string)=>gearEnhancementQuote(uid)

 const runEquip=async(uid:string)=>{
  if(!hero||busy||!serverReady)return
  setBusy(true)
  try{const previousOwner=ownerOf(c,uid);const snapshot=await equipServerGear(hero.gameplayCharacter.id,uid);applyServerGear(snapshot.gear,snapshot.equipment,snapshot.inventory,classToCharacter);setProfile(current=>({...current,gold:Number(snapshot.profile.gold),gem:Number(snapshot.profile.gems)}));setFeedback(previousOwner&&previousOwner!==hero.playId?'ย้ายอุปกรณ์และสวมใส่สำเร็จ':'สวมใส่อุปกรณ์สำเร็จ');playGameSfx('equip')}
  catch(error){setFeedback(error instanceof Error?error.message:'สวมใส่อุปกรณ์ไม่สำเร็จ')}
  finally{setBusy(false)}
 }
 const runUnequip=async()=>{
  if(!hero||busy||!serverReady)return
  setBusy(true)
  try{const snapshot=await unequipServerGear(hero.gameplayCharacter.id,slot);applyServerGear(snapshot.gear,snapshot.equipment,snapshot.inventory,classToCharacter);setFeedback('ถอดอุปกรณ์สำเร็จ');playGameSfx('equip')}
  catch(error){setFeedback(error instanceof Error?error.message:'ถอดอุปกรณ์ไม่สำเร็จ')}
  finally{setBusy(false)}
 }
 const runEnhance=async(uid:string)=>{
  if(busy||!serverReady)return
  setBusy(true)
  try{const requestId=enhanceRequestIds.current[uid]??await getPendingGearRequestId('gear-enhance:'+uid,uid);enhanceRequestIds.current[uid]=requestId;const result=await enhanceServerGear(uid,requestId);applyServerGear(result.gear,result.equipment,result.inventory,classToCharacter);setProfile(current=>({...current,gold:Number(result.profile.gold),gem:Number(result.profile.gems)}));setFeedback(result.success?'ตีบวกสำเร็จ · +'+result.level:'ตีบวกไม่สำเร็จ · ระดับยังคง +'+result.level);playGameSfx(result.success?'equip':'hit');await clearPendingGearRequestId('gear-enhance:'+uid);delete enhanceRequestIds.current[uid]}
  catch(error){setFeedback(error instanceof Error?error.message:'ตีบวกไม่สำเร็จ · กดอีกครั้งเพื่อส่งคำขอเดิม')}
  finally{setBusy(false)}
 }
 const runUseExp=async()=>{
  if(!hero||busy||!serverReady)return
  setBusy(true)
  try{const requestId=expRequestIds.current[hero.playId]??await getPendingGearRequestId('hero-exp:'+hero.gameplayCharacter.id,hero.gameplayCharacter.id);expRequestIds.current[hero.playId]=requestId;const result=await useServerHeroExp(hero.gameplayCharacter.id,requestId);applyServerHeroExp(result.character,result.inventory,classToCharacter);setFeedback('ใช้ตำรา EXP สำเร็จ');playGameSfx('reward');await clearPendingGearRequestId('hero-exp:'+hero.gameplayCharacter.id);delete expRequestIds.current[hero.playId]}
  catch(error){setFeedback(error instanceof Error?error.message:'ใช้ตำรา EXP ไม่สำเร็จ · กดอีกครั้งเพื่อส่งคำขอเดิม')}
  finally{setBusy(false)}
 }
 return <main className="rd-gacha rd-armory">
  <button className="rd-gacha-back" onClick={onBack}>← BACK</button>
  <header className="rd-gacha-head"><span>RANGERSDARK / EQUIPMENT SYSTEM</span><h1>{w.title}</h1><p>{w.sub}</p><div className="rd-gacha-wallet"><b>● {fmtNum(profile.gold)} Gold</b><b>✦ {c.enhanceStones} Basic Stone</b><b>◆ {c.advancedEnhanceStones} Advanced Stone</b></div>{feedback&&<p role="status">{feedback}</p>}</header>
  <section className="rd-armory-select"><label>{w.hero}<select value={hero?.playId??''} onChange={e=>setHeroId(e.target.value)}>{owned.map(d=><option key={d.playId} value={d.playId}>{characterNameOf(d)} · {d.gameplayClass.names.en}</option>)}</select></label>{hero&&<label>{w.level}<span className="rd-armory-level">Lv.{heroLevel(c,hero.playId)}</span></label>}</section>
  {!hero?<p className="rd-gacha-empty">{w.owned}: 0</p>:<>
   <section className="rd-armory-stats"><h2>{w.power}</h2><div className="rd-hero-exp"><div><b>Lv.{heroLevel(c,hero.playId)} · {heroLevel(c,hero.playId)>=60?w.max:`${heroExp(c,hero.playId).toLocaleString()} / ${heroExpToNext(heroLevel(c,hero.playId)).toLocaleString()} ${w.exp}`}</b><small className="rd-exp-item-count"><img src="/gear/exp_tome.svg" alt=""/>{w.expItem}: {c.expItems}</small></div><div className="rd-hero-exp-track"><i style={{width:`${heroLevel(c,hero.playId)>=60?100:Math.min(100,heroExp(c,hero.playId)/heroExpToNext(heroLevel(c,hero.playId))*100)}%`}}/></div><button disabled={!serverReady||busy||!c.expItems||heroLevel(c,hero.playId)>=60} onClick={runUseExp}>{w.useExp} (+250 EXP)</button></div><div>{statKeys.map(k=><div key={k}><small>{statLabels[k]}</small><b>{fmt((stats as any)?.[k]??0)}</b></div>)}</div></section>
   <section className="rd-armory-slots"><h2>{w.equipped}</h2><div>{GEAR_SLOTS.map(s=>{const it=current&&s===slot?itemByUid(c,current):itemByUid(c,c.equip[hero.playId]?.[s]??'');return <button key={s} className={slot===s?'active':''} onClick={()=>setSlot(s)}><small>{w[s]}</small><b>{it?(GEAR_BY_ID[it.tpl]?.name[lang]??w.unknownGear):'—'}</b></button>})}</div></section>
   <section className="rd-armory-inventory"><header><h2>{w.inventory} · {w[slot]}</h2><span>{available.length}</span></header>{available.length===0?<p className="rd-gacha-empty">{w.empty}</p>:<div className="rd-armory-grid">{available.map(it=>{const tpl=GEAR_BY_ID[it.tpl],owner=ownerOf(c,it.uid),ownerRanger=owner?data.find(d=>d.playId===owner):undefined,ownerName=ownerRanger?characterNameOf(ownerRanger):null,isEquipped=current===it.uid,lines=itemLines(it,hero.config.element);return <article key={it.uid} className={'rd-armory-item '+tpl.rarity}><div className="rd-armory-item-top"><img src={tpl.icon} alt=""/><div><b>{tpl.name[lang]}</b><small>{tpl.set==='christmas'?'9★':tpl.rarity.toUpperCase()} · +{it.level} · {tpl.set.toUpperCase()} · {tpl.element.toUpperCase()}{tpl.category?' · '+tpl.category.toUpperCase():''}</small>{owner&&ownerRanger&&ownerRanger.gameplayCharacter.id!==hero.gameplayCharacter.id?<small className="rd-gear-owner" aria-label={w.equippedBy+' '+ownerName}>{w.equippedBy}: <strong>{ownerName}</strong></small>:owner&&!ownerRanger?<small className="rd-gear-owner" role="status">{w.ownerUnavailable}</small>:null}</div></div><p>{w.main}: {gearLine(lines.main)}</p>{lines.fixed.length?<small>{w.fixed}: {lines.fixed.map(gearLine).join(' / ')}</small>:null}{tpl.sourceEffects?.map((effect,i)=><small key={i} className="rd-gear-source-effect">LINE Rangers: {effect.name[lang]} {effect.value>0?'+':''}{effect.value}{effect.unit} · {w.sourceOnly}</small>)}<small>{w.options}: {lines.subs.map(gearLine).join(' / ')}</small><small className={lines.elemOn?'rd-gear-element-active':'rd-gear-element-inactive'}>{w.element}: {gearLine(lines.elem)} · {lines.elemOn?w.elementActive:w.elementInactive}</small><div className="rd-enhance-info"><small>Gold: {enhancementText(it.uid)?.gold.toLocaleString() ?? '—'} · {enhancementText(it.uid)?.basicStones ?? 0} Basic Stone · {enhancementText(it.uid)?.advancedStones ?? 0} Advanced Stone</small><small>Success: {Math.round((enhancementText(it.uid)?.successRate ?? 0)*100)}% · Next: +{Math.min(20,it.level+1)}</small></div><footer>{!(c.serverGearUids??[]).includes(it.uid)?<span>{w.legacyReadOnly}</span>:isEquipped?<button disabled={busy||!serverReady} onClick={runUnequip}>{w.remove}</button>:<button disabled={busy||!serverReady} onClick={()=>runEquip(it.uid)}>{owner&&owner!==hero.playId?w.moveEquip:w.equip}</button>}<button className="rd-enhance" disabled={!(c.serverGearUids??[]).includes(it.uid)||!serverReady||busy||it.level>=20 || profile.gold<(enhancementText(it.uid)?.gold??Infinity) || c.enhanceStones<(enhancementText(it.uid)?.basicStones??0) || c.advancedEnhanceStones<(enhancementText(it.uid)?.advancedStones??0)} onClick={()=>runEnhance(it.uid)}>{it.level>=20?'MAX':'ENHANCE'}</button></footer></article>})}</div>}</section>
   {unknownGear.length>0&&<section className="rd-armory-inventory"><header><h2>{w.unrecognizedGear}</h2><span>{unknownGear.length}</span></header><div className="rd-armory-grid">{unknownGear.map(it=><article key={it.uid} className="rd-armory-item"><div className="rd-armory-item-top"><div><b>{w.unknownGear}</b><small>{w.unsupportedTemplate}: {it.tpl}</small></div></div><small>{w.cannotEquip}</small></article>)}</div></section>}
  </>}
 </main>
}
