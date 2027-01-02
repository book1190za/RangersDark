import { useEffect, useMemo, useRef, useState } from 'react'
import type { RangerData } from './playerRoster'
import { getLang } from './i18n'
import { playGameSfx } from './audio'
import { applyServerCollection, applyServerGear, unlockCharacter, useCollection } from './collection'
import { fmtNum, loadProfile } from './profile'
import { GEAR, GEAR_BY_ID, RARITIES, isPctStat } from '@/lib/gear'
import { characterNameOf } from './ClassSelection'
import { GACHA_GOLD_CHANCE, GACHA_ITEM_POOL_CHANCE, GEAR_GACHA_GOLD_CHANCE, RANGER_GOLD_PAYOUT, GEAR_GOLD_PAYOUT, gachaItemChance, gearGachaItemChance, gachaRarityChance, gachaExpectedCount, gachaAtLeastOneChance, COLLAB_GACHA_CHARACTER_IDS, NORMAL_GACHA_CHARACTER_IDS, isCollabGachaCharacter, isNormalGachaEligible, isGachaSkillReady } from './gachaRules'
import { initializeServerProgress, summonServerCharacters, summonServerCollabCharacters, getServerGachaPityStatus } from './account'
import { summonServerGear, getPendingGearRequestId, clearPendingGearRequestId } from './gearApi'

type Lang = 'en' | 'th' | 'zh' | 'jp'
type GachaTab = 'ranger'|'collab'|'gear'
type PullResult = { kind:'ranger'|'gear'|'gold'; name:string; rarity:number; isNew:boolean; detail:string; image:string; stats:string[] }
const words = {
 en:{rarityOverall:'Overall star-tier rates',perCharacterRarity:'Per-character chance by star tier',threeStar:'3★',fourStar:'4★',fiveStar:'5★',total:'Total',itemPoolChance:'Any Ranger / gear chance',tenPullExpected:'Expected Gold rewards over 10 pulls',tenPullAtLeastOne:'Chance of at least 1 Gold in 10 pulls',independent:'Each pull is independent; short streaks can vary.',title:'SUMMON GATE',sub:'Choose a banner, inspect its pool, then summon your next battle partner.',ranger:'NORMAL BANNER',collab:'COLLAB BANNER',gear:'GEAR BANNER',single:'SUMMON ×1',ten:'SUMMON ×10',cost:'SUMMON COST',gems:'Gems',result:'SUMMON RESULTS',close:'CLOSE',owned:'Owned Rangers',new:'NEW RANGER',duplicate:'Duplicate → 1,000 Gold',gold:'Gold',inventory:'Gear inventory',empty:'Choose a banner and summon to reveal rewards.',weapon:'Weapon',armor:'Armor',acc:'Accessory',pool:'AVAILABLE IN THIS BANNER',featured:'FEATURED POOL',reveal:'REVEALING REWARDS',skip:'REVEAL ALL',acquired:'ACQUIRED',main:'MAIN STAT',element:'ELEMENT BONUS',displayTier:'Visual tier only · character stars do not change base stats',ownedCount:'COLLECTED',rangerDesc:'Only summonable Rangers appear; free starter Rangers are excluded.',gearDesc:'All 18 gear designs can appear. Each copy rolls its own options.',rates:'SUMMON RATES',perItem:'Chance per item',rarityRates:'Gear rarity chance',goldReward:'Gold consolation reward',goldChance:'Gold reward chance',noFunds:'Not enough currency',need:'Required'},
 th:{rarityOverall:'อัตราระดับดาวรวม',perCharacterRarity:'โอกาสของตัวละครแต่ละตัวแยกตามดาว',threeStar:'3 ดาว',fourStar:'4 ดาว',fiveStar:'5 ดาว',total:'รวม',itemPoolChance:'โอกาสได้ตัวละคร / เกียร์รวม',tenPullExpected:'จำนวนทองเฉลี่ยที่คาดหวังใน 10 ครั้ง',tenPullAtLeastOne:'โอกาสได้เงินอย่างน้อย 1 ครั้งใน 10 ครั้ง',independent:'แต่ละครั้งสุ่มแยกกัน ผลระยะสั้นจึงอาจแกว่งได้',title:'ประตูอัญเชิญ',sub:'เลือกตู้ ตรวจสอบของในตู้ แล้วอัญเชิญสมาชิกใหม่เข้าสู่ทีม',ranger:'ตู้ปกติ',collab:'ตู้คอลแลป',gear:'ตู้เกียร์',single:'สุ่ม 1 ครั้ง',ten:'สุ่ม 10 ครั้ง',cost:'ค่าใช้จ่าย',gems:'เพชร',result:'ผลการสุ่ม',close:'ปิด',owned:'ตัวละครที่มี',new:'ตัวละครใหม่',duplicate:'ตัวซ้ำ → รับทอง 1,000',gold:'ทอง',inventory:'เกียร์ในคลัง',empty:'เลือกตู้แล้วกดสุ่มเพื่อเปิดเผยรางวัล',weapon:'อาวุธ',armor:'เกราะ',acc:'เครื่องประดับ',pool:'รายการที่สุ่มได้จากตู้นี้',featured:'ไฮไลต์ในตู้',reveal:'กำลังเปิดเผยรางวัล',skip:'เปิดทั้งหมด',acquired:'ได้รับแล้ว',main:'ค่าสถานะหลัก',element:'โบนัสธาตุ',displayTier:'ดาวเป็นระดับแสดงผลเท่านั้น ไม่เพิ่มค่าสถานะพื้นฐาน',ownedCount:'มีแล้ว',rangerDesc:'สุ่มได้เฉพาะตัวละครในตู้ ตัวละครเริ่มต้นที่แจกฟรีจะไม่อยู่ในตู้',gearDesc:'สุ่มได้จากเกียร์ทั้ง 18 แบบ แต่ละชิ้นมีค่าสุ่มเฉพาะตัว',rates:'อัตราการสุ่ม',perItem:'โอกาสต่อชิ้น',rarityRates:'โอกาสแยกตามระดับเกียร์',goldReward:'เงินชดเชยจากการสุ่ม',goldChance:'โอกาสได้รับเงิน',noFunds:'เงินไม่เพียงพอ',need:'ต้องใช้'},
 zh:{rarityOverall:'各星級總機率',perCharacterRarity:'每個角色按星級的機率',threeStar:'3星',fourStar:'4星',fiveStar:'5星',total:'合計',itemPoolChance:'角色／裝備總機率',tenPullExpected:'抽取10次的預期金幣次數',tenPullAtLeastOne:'10次內至少獲得1次金幣的機率',independent:'每次抽取獨立計算，短期結果可能波動。',title:'召喚之門',sub:'選擇卡池、查看內容，再召喚新的戰鬥夥伴。',ranger:'普通角色卡池',collab:'聯動角色卡池',gear:'裝備卡池',single:'召喚 ×1',ten:'召喚 ×10',cost:'召喚花費',gems:'寶石',result:'召喚結果',close:'關閉',owned:'已擁有角色',new:'新角色',duplicate:'重複角色 → 1,000 金幣',gold:'金幣',inventory:'裝備庫',empty:'選擇卡池並召喚以揭曉獎勵。',weapon:'武器',armor:'防具',acc:'飾品',pool:'本卡池可獲得',featured:'精選內容',reveal:'正在揭曉獎勵',skip:'全部揭曉',acquired:'已獲得',main:'主要屬性',element:'元素加成',displayTier:'星級僅供視覺展示，不影響基礎能力',ownedCount:'已收集',rangerDesc:'僅會抽到卡池角色；免費初始角色不會出現。',gearDesc:'可獲得全部 15 種裝備，每件都有獨立隨機屬性。',rates:'抽取機率',perItem:'單件機率',rarityRates:'裝備稀有度機率',goldReward:'金幣補償獎勵',goldChance:'獲得金幣機率',noFunds:'貨幣不足',need:'需要'},
 jp:{rarityOverall:'レア度別の全体確率',perCharacterRarity:'キャラごとのレア度別確率',threeStar:'★3',fourStar:'★4',fiveStar:'★5',total:'合計',itemPoolChance:'キャラ／ギア合計確率',tenPullExpected:'10回召喚で期待されるゴールド回数',tenPullAtLeastOne:'10回以内にゴールドを1回以上獲得する確率',independent:'各抽選は独立しており、短期的な結果にはばらつきがあります。',title:'召喚ゲート',sub:'ガチャを選び、ラインナップを確認して仲間を召喚しよう。',ranger:'通常ガチャ',collab:'コラボガチャ',gear:'ギアガチャ',single:'1回召喚',ten:'10回召喚',cost:'召喚コスト',gems:'ジェム',result:'召喚結果',close:'閉じる',owned:'所持レンジャー',new:'新レンジャー',duplicate:'重複 → ゴールド1,000',gold:'ゴールド',inventory:'ギア所持数',empty:'ガチャを選んで召喚すると報酬が表示されます。',weapon:'武器',armor:'防具',acc:'アクセサリー',pool:'このガチャの提供内容',featured:'ピックアップ',reveal:'報酬を公開中',skip:'すべて公開',acquired:'獲得済み',main:'メインステータス',element:'属性ボーナス',displayTier:'星は表示用ランクです。基礎能力は変化しません',ownedCount:'所持',rangerDesc:'召喚対象のみ出現し、無料初期キャラは含まれません。',gearDesc:'全15種類のギアが出現し、個別のランダム能力が付きます。',rates:'排出率',perItem:'各アイテムの確率',rarityRates:'ギアレア度別確率',goldReward:'ゴールド補償報酬',goldChance:'ゴールド獲得率',noFunds:'通貨が足りません',need:'必要'}
}
const FREE_STARTER_IDS = new Set(['brown','cony','james'])

const pct = (n:number,total:number) => total ? (n/total*100).toFixed(2)+'%' : '0.00%'
const statName:Record<string,string>={hp:'HP',atk:'ATK',def:'DEF',spd:'SPD',crit:'CRIT',critDmg:'CRIT DMG',hit:'HIT',evade:'EVADE',skillHit:'SKILL HIT',skillRes:'SKILL RES',skillEvade:'SKILL EVADE',skillDmgRes:'SKILL DMG RES'}
export default function GachaPage({data,onBack}:{data:RangerData[];onBack:()=>void}) {
 const rawLang=getLang(),lang=(rawLang in words?rawLang:'en') as Lang,w=words[lang]
 const collection=useCollection()
 const [tab,setTab]=useState<GachaTab>('ranger')
 const [results,setResults]=useState<PullResult[]>([])
 const [profile,setProfile]=useState(()=>({...loadProfile(),gem:0,gold:0}))
 const [revealed,setRevealed]=useState(0)
 const [revealing,setRevealing]=useState(false)
 const [notice,setNotice]=useState('')
 const [serverReady,setServerReady]=useState(false)
 const [pity,setPity]=useState({normal:0,collab:0})
 const gearRequestId=useRef<string|null>(null)
 const gearRequestCount=useRef<number|null>(null)
 const characterRequestIds=useRef<Record<'ranger'|'collab',string|null>>({ranger:null,collab:null})
 const characterRequestCounts=useRef<Record<'ranger'|'collab',number|null>>({ranger:null,collab:null})
 const characters=useMemo(()=>Array.from(new Map(data.map(d=>[d.gameplayCharacter.id,d])).values()),[data])
 const classToCharacter=useMemo(()=>Object.fromEntries(data.map(item=>[item.playId,item.gameplayCharacter.id])),[data])
 const summonCharacters=useMemo(()=>characters.filter(row=>isGachaSkillReady(row.gameplayClass)&&!FREE_STARTER_IDS.has(row.gameplayCharacter.id)&&isNormalGachaEligible(row.gameplayCharacter.id)),[characters])
 const collabCharacters=useMemo(()=>characters.filter(row=>isGachaSkillReady(row.gameplayClass)&&isCollabGachaCharacter(row.gameplayCharacter.id)),[characters])
 const gearRarityRates=useMemo(()=>['common','rare','epic','legend','mythic'].map(r=>({rarity:r,count:GEAR.filter(x=>x.rarity===r).length,rate:pct((GEAR.filter(x=>x.rarity===r).length/GEAR.length)*(1-GEAR_GACHA_GOLD_CHANCE),1)})),[])
 const totalGear=collection.gear.length
 const displayGoldChance=tab==='gear'?GEAR_GACHA_GOLD_CHANCE:GACHA_GOLD_CHANCE
 const displayItemPoolChance=1-displayGoldChance
 useEffect(()=>{let active=true;initializeServerProgress().then(snapshot=>{if(!active)return;applyServerCollection(snapshot.characters,snapshot.inventory,classToCharacter);setProfile(current=>({...current, name:snapshot.profile.display_name, level:snapshot.profile.level, accountTier:snapshot.profile.account_tier, exp:snapshot.profile.exp, gold:snapshot.profile.gold, gem:snapshot.profile.gems, energy:snapshot.profile.energy, energyMax:snapshot.profile.energy_max, energyUpdatedAt:Date.parse(snapshot.profile.energy_updated_at)||Date.now()}));getServerGachaPityStatus().then(status=>{if(active)setPity(status)}).catch(error=>{if(active)setNotice(error instanceof Error?error.message:'ไม่สามารถโหลดข้อมูลการันตีได้')});setServerReady(true)}).catch(error=>{if(active){setServerReady(false);setNotice(error instanceof Error?error.message:'ไม่สามารถโหลดกระเป๋าเซิร์ฟเวอร์ได้')}});return()=>{active=false}},[classToCharacter])
 useEffect(()=>{if(!revealing)return;if(revealed>=results.length){setRevealing(false);return}const timer=window.setTimeout(()=>setRevealed(n=>Math.min(results.length,n+1)),430);return()=>window.clearTimeout(timer)},[revealing,revealed,results.length])
 const draw=async(count:1|10)=>{
  if(revealing||!serverReady)return
  setNotice('')
  try{
   if(tab==='gear'){
    if(gearRequestId.current&&gearRequestCount.current!==count){setNotice(lang==='th'?'กรุณาลองส่งคำขอสุ่มเกียร์เดิมให้สำเร็จก่อนเปลี่ยนจำนวนครั้ง':'Retry the previous gear summon with the same count before starting a different pull.');return}
    const requestId=gearRequestId.current??await getPendingGearRequestId('gear-summon',String(count))
    gearRequestId.current=requestId
    gearRequestCount.current=count
    const response=await summonServerGear(count,requestId)
    applyServerGear(response.gear,response.equipment,response.inventory,classToCharacter)
    setProfile(current=>({...current,gold:Number(response.profile.gold),gem:Number(response.profile.gems)}))
    const out:PullResult[]=response.results.map(result=>{
     if(result.kind==='gold')return {kind:'gold',name:'+'+fmtNum(result.amount)+' '+w.gold,rarity:1,isNew:false,detail:w.goldReward,image:'',stats:[]}
     const tpl=GEAR_BY_ID[result.tpl]
     if(!tpl)throw new Error('เซิร์ฟเวอร์ส่งเกียร์ที่ไม่มีข้อมูลในเกม')
     const main=tpl.main
     const stats=[(statName[main.stat]??main.stat)+' +'+main.value+(isPctStat(main.stat)?'%':''),
      ...result.subs.map(line=>(statName[line.stat]??line.stat)+' +'+line.value+(isPctStat(line.stat)?'%':'')),
      (statName[result.elem.stat]??result.elem.stat)+' +'+result.elem.value+(isPctStat(result.elem.stat)?'%':'')]
     return {kind:'gear',name:tpl.name[lang],rarity:RARITIES.indexOf(tpl.rarity)+1,isNew:true,detail:w.acquired,image:tpl.icon,stats}
    })
    setResults(out);setRevealed(0);setRevealing(out.length>0);playGameSfx('gacha')
    await clearPendingGearRequestId('gear-summon')
    gearRequestId.current=null
    gearRequestCount.current=null
    return
   }
   if(tab==='collab'&&collabCharacters.length!==COLLAB_GACHA_CHARACTER_IDS.length){setNotice(lang==='th'?`ข้อมูลตัวละครคอลแลปยังโหลดไม่ครบทั้ง ${COLLAB_GACHA_CHARACTER_IDS.length} ตัว จึงหยุดสุ่มเพื่อป้องกันรางวัลที่ใช้งานไม่ได้`:`The full ${COLLAB_GACHA_CHARACTER_IDS.length}-character collaboration pool is not ready. Summoning is paused to protect your rewards.`);return}
   if(tab==='ranger'&&summonCharacters.length!==NORMAL_GACHA_CHARACTER_IDS.length){setNotice(lang==='th'?`ข้อมูลตัวละครตู้ปกติยังโหลดไม่ครบทั้ง ${NORMAL_GACHA_CHARACTER_IDS.length} ตัว จึงหยุดสุ่มเพื่อป้องกันรางวัลที่ใช้งานไม่ได้`:`The full ${NORMAL_GACHA_CHARACTER_IDS.length}-character normal banner roster is not ready. Summoning is paused to protect your rewards.`);return}
   const banner=tab==='collab'?'collab':'ranger'
   if(characterRequestIds.current[banner]&&characterRequestCounts.current[banner]!==count){setNotice(lang==='th'?'มีคำขอสุ่มเดิมที่ยังไม่ยืนยัน กรุณาส่งจำนวนครั้งเดิมซ้ำก่อน':'Retry the previous summon with the same count before starting a different pull.');return}
   const requestId=characterRequestIds.current[banner]??await getPendingGearRequestId('character-summon:'+banner,String(count))
   characterRequestIds.current[banner]=requestId
   characterRequestCounts.current[banner]=count
   const response=tab==='collab'
    ?await summonServerCollabCharacters(count,requestId)
    :await summonServerCharacters(count,requestId)
   const out:PullResult[]=response.results.map(draw=>{
    if(draw.kind==='gold'){
     const amount=Number(draw.amount)||0
     return {kind:'gold',name:'+'+fmtNum(amount)+' '+w.gold,rarity:1,isNew:false,detail:w.goldReward,image:'',stats:[]}
    }
    const row=characters.find(candidate=>candidate.gameplayCharacter.id===draw.character_id)
    if(!row)throw new Error('เซิร์ฟเวอร์ส่งตัวละครที่ไม่มีข้อมูลในเกม')
    if(draw.is_new)unlockCharacter(row.gameplayCharacter.id)
    return {kind:'ranger',name:characterNameOf(row),rarity:draw.rarity,isNew:!!draw.is_new,detail:draw.is_new?w.new:w.duplicate,image:'/rangers/'+row.item.id+'/thumb.png',stats:[row.gameplayClass.names.en]}
   })
   setProfile(current=>({...current,gold:Number(response.profile.gold),gem:Number(response.profile.gems)}))
   if(response.pity){setPity(current=>({...current,[response.pity!.banner]:response.pity!.current}))}
   setResults(out);setRevealed(0);setRevealing(out.length>0);playGameSfx('gacha')
   await clearPendingGearRequestId('character-summon:'+banner)
   characterRequestIds.current[banner]=null
   characterRequestCounts.current[banner]=null
  }catch(error){
   setNotice(error instanceof Error?error.message:'การสุ่มไม่สำเร็จ กรุณาลองใหม่')
  }
 }
 const activeCharacters=tab==='collab'?collabCharacters:summonCharacters
 const featured=activeCharacters.find(x=>!collection.ownedCharacters.includes(x.gameplayCharacter.id))??activeCharacters[0]
 return <main className="rd-gacha rd-gacha-premium">
  <button className="rd-gacha-back" onClick={onBack}>← BACK</button>
  <header className="rd-gacha-head"><span>RANGERSDARK / SUMMON SYSTEM</span><h1>{w.title}</h1><p>{w.sub}</p><div className="rd-gacha-wallet"><b>◆ {fmtNum(profile.gem)} {w.gems}</b><b>● {fmtNum(profile.gold)} {w.gold}</b></div></header>
  <div className="rd-gacha-tabs" role="tablist" aria-label="Summon banners"><button role="tab" aria-selected={tab==='ranger'} className={tab==='ranger'?'active':''} onClick={()=>{if(!revealing){setTab('ranger');setResults([]);setNotice('')}}}>✦ {w.ranger}</button><button role="tab" aria-selected={tab==='collab'} className={tab==='collab'?'active collab-active':''} onClick={()=>{if(!revealing){setTab('collab');setResults([]);setNotice('')}}}>✧ {w.collab}</button><button role="tab" aria-selected={tab==='gear'} className={tab==='gear'?'active':''} onClick={()=>{if(!revealing){setTab('gear');setResults([]);setNotice('')}}}>⚒ {w.gear}</button></div>
  <section className={'rd-gacha-hero '+(tab==='gear'?'gear-banner':tab==='collab'?'collab-banner':'ranger-banner')}>
   <div className="rd-gacha-hero-copy"><small>{w.featured} · {tab==='gear'?'18 DESIGNED ITEMS':tab==='collab'?'MY HERO ACADEMIA · '+collabCharacters.length+' READY HEROES':'NORMAL RANGER POOL'}</small><h2>{tab==='gear'?'ARCANE GEAR FORGE':tab==='collab'?'MY HERO ACADEMIA · HERO SUMMON':'RANGER RECRUITMENT'}</h2><p>{tab==='gear'?w.gearDesc:tab==='collab'?'Summon only My Hero Academia collaboration Rangers. These heroes never appear in the normal banner.':w.rangerDesc}</p><div className="rd-gacha-tier-row"><span>★ 5</span><span>★ 4</span><span>★ 3</span><small>{w.displayTier}</small></div></div>
   {tab!=='gear'&&featured?<div className="rd-gacha-feature-art"><img src={'/rangers/'+featured.item.id+'/thumb.png'} alt={characterNameOf(featured)}/><b>{characterNameOf(featured)}</b><small>{w.featured}</small></div>:<div className="rd-gacha-feature-gear">{['katana_blaze','blade_frost','plate_dawn'].map(id=><img key={id} src={GEAR_BY_ID[id].icon} alt={GEAR_BY_ID[id].name[lang]}/>)}</div>}
   <div className="rd-gacha-banner-count"><strong>{tab==='gear'?totalGear+' GEAR':activeCharacters.filter(x=>collection.ownedCharacters.includes(x.gameplayCharacter.id)).length+'/'+activeCharacters.length}</strong><small>{tab==='gear'?w.inventory:w.ownedCount}</small></div>
  </section>
  {tab!=='gear'&&<section className="rd-gacha-pity" aria-label="Character guarantee" style={{margin:'14px 0',padding:'14px',border:'1px solid rgba(255,210,110,.35)',borderRadius:'12px',background:'linear-gradient(120deg,rgba(74,48,18,.42),rgba(8,14,28,.82))'}}><div style={{display:'flex',justifyContent:'space-between',gap:'12px',alignItems:'center',flexWrap:'wrap'}}><b>✦ {lang==='th'?'การันตีตัวละคร':'Character Guarantee'}</b><strong>{pity[tab==='collab'?'collab':'normal']} / 100</strong></div><div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pity[tab==='collab'?'collab':'normal']} style={{height:'9px',margin:'10px 0 7px',background:'rgba(255,255,255,.13)',borderRadius:'99px',overflow:'hidden'}}><div style={{height:'100%',width:(pity[tab==='collab'?'collab':'normal'])+'%',background:'linear-gradient(90deg,#d69b3c,#ffe08a)',borderRadius:'99px',transition:'width .25s'}}/></div><small>{lang==='th'?`สุ่มอีก ${100-pity[tab==='collab'?'collab':'normal']} ครั้งหรือน้อยกว่า จะได้รับตัวละครแน่นอน · นับแยกแต่ละตู้`:`${100-pity[tab==='collab'?'collab':'normal']} pull(s) or fewer until a guaranteed character · banners count separately`}</small></section>}
  <section className="rd-gacha-pool"><header><h2>{w.pool}</h2><span>{tab==='gear'?GEAR.length:activeCharacters.length} ITEMS</span></header><div className="rd-gacha-pool-grid">{tab!=='gear'?activeCharacters.map(row=><article key={row.gameplayCharacter.id} className={collection.ownedCharacters.includes(row.gameplayCharacter.id)?'is-owned':''}><img src={'/rangers/'+row.item.id+'/thumb.png'} alt={characterNameOf(row)}/><b>{characterNameOf(row)}</b><small>{collection.ownedCharacters.includes(row.gameplayCharacter.id)?w.ownedCount:row.gameplayClass.names.en}</small><em>{pct(gachaItemChance(activeCharacters.length),1)}</em></article>):GEAR.map(tpl=><article key={tpl.id} className={'gear-'+tpl.rarity}><img src={tpl.icon} alt={tpl.name[lang]}/><b>{tpl.name[lang]}</b><small>{w[tpl.slot]} · {tpl.set==='christmas'?'9★':tpl.rarity.toUpperCase()}{tpl.category?' · '+tpl.category.toUpperCase():''}</small><em>{statName[tpl.main.stat]??tpl.main.stat} +{tpl.main.value}{isPctStat(tpl.main.stat)||tpl.main.stat.startsWith('skill')||tpl.main.stat==='crit'||tpl.main.stat==='critDmg'||tpl.main.stat==='evade'||tpl.main.stat==='hit'?'%':''}</em>{tpl.fixed?.length?<small>+{tpl.fixed.map(x=>x.value+'% '+(statName[x.stat]??x.stat)).join(' · ')}</small>:null}<small>{pct(gearGachaItemChance(GEAR.length),1)}</small></article>)}</div></section>
  <section className="rd-gacha-rate-panel" aria-label={w.rates} style={{margin:'16px 0',padding:'14px',border:'1px solid rgba(255,255,255,.16)',borderRadius:'12px',background:'rgba(8,14,28,.72)'}}><h3 style={{margin:'0 0 10px'}}>{w.rates}</h3><p style={{margin:'0 0 8px'}}>{w.goldChance}: <b>{pct(displayGoldChance,1)}</b> · {w.itemPoolChance}: <b>{pct(displayItemPoolChance,1)}</b></p><p style={{margin:'0 0 8px'}}>{w.tenPullExpected}: <b>{gachaExpectedCount(displayGoldChance,10).toFixed(0)}</b> · {w.tenPullAtLeastOne}: <b>{pct(gachaAtLeastOneChance(displayGoldChance,10),1)}</b></p><small style={{opacity:.78}}>{w.independent}</small>{tab!=='gear'?<><p style={{margin:'0 0 8px'}}>{w.goldReward}: <b>+{fmtNum(RANGER_GOLD_PAYOUT)} {w.gold}</b></p><p style={{margin:'12px 0 8px'}}>{w.rarityOverall}: <b>5★ {pct(GACHA_ITEM_POOL_CHANCE*0.05,1)}</b> · <b>4★ {pct(GACHA_ITEM_POOL_CHANCE*0.20,1)}</b> · <b>3★ {pct(GACHA_ITEM_POOL_CHANCE*0.75,1)}</b></p><p style={{margin:'8px 0'}}>{w.perCharacterRarity}</p><div style={{overflowX:'auto'}}><div style={{minWidth:'520px',display:'grid',gridTemplateColumns:'minmax(140px,1.5fr) repeat(4,minmax(76px,1fr))',gap:'8px',fontSize:'12px'}}><b>Ranger</b><b>{w.threeStar}</b><b>{w.fourStar}</b><b>{w.fiveStar}</b><b>{w.total}</b>{activeCharacters.flatMap(row=>[<span key={row.gameplayCharacter.id+'-name'}>{characterNameOf(row)}</span>,<b key={row.gameplayCharacter.id+'-3'}>{pct(gachaRarityChance(activeCharacters.length,3),1)}</b>,<b key={row.gameplayCharacter.id+'-4'}>{pct(gachaRarityChance(activeCharacters.length,4),1)}</b>,<b key={row.gameplayCharacter.id+'-5'}>{pct(gachaRarityChance(activeCharacters.length,5),1)}</b>,<b key={row.gameplayCharacter.id+'-total'}>{pct(gachaItemChance(activeCharacters.length),1)}</b>])}</div></div></>:<><p style={{margin:'0 0 8px'}}>{w.goldReward}: <b>+{fmtNum(GEAR_GOLD_PAYOUT)} {w.gold}</b></p><p style={{margin:'0 0 8px'}}>{w.perItem}: <b>{pct(gearGachaItemChance(GEAR.length),1)}</b> each ({GEAR.length} items)</p><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(110px,1fr))',gap:'8px'}}>{gearRarityRates.map(x=><div key={x.rarity} style={{display:'flex',justifyContent:'space-between',gap:'6px'}}><span>{x.rarity.toUpperCase()}</span><b>{x.rate}</b></div>)}</div></>}</section>
  <section className="rd-gacha-actions"><div><small>{w.cost}</small><b>{tab==='gear'?'10,000 / 100,000 Gold':'100 / 900 Gems'}</b></div><button disabled={revealing||!serverReady} onClick={()=>draw(1)}>{w.single}</button><button className="gold" disabled={revealing||!serverReady} onClick={()=>draw(10)}>{w.ten}</button></section>
  {notice&&<p className="rd-gacha-notice" role="status">{notice}</p>}
  <section className="rd-gacha-results"><header><h2>{w.result}</h2><span>{results.length?revealed+' / '+results.length:'—'}</span></header>{results.length===0?<p className="rd-gacha-empty">{w.empty}</p>:<><div className="rd-gacha-grid">{results.map((r,i)=><article key={i} className={'rd-pull rarity-'+r.rarity+' '+(i<revealed?'is-revealed':'is-hidden')} style={{'--reveal-delay':(i*55)+'ms'} as React.CSSProperties}><div className="rd-pull-art">{r.kind==='gold'?<div className="rd-pull-gold-art" aria-label={w.gold}>🪙</div>:<img src={r.image} alt={r.name}/>}<span>{r.kind==='gold'?w.gold:'★'.repeat(r.rarity)}</span></div><strong>{r.name}</strong><span>{r.detail}</span>{r.stats.map((line,j)=><small className="rd-pull-stat" key={j}>{line}</small>)}<em>{r.kind==='gold'?w.goldReward:r.isNew?w.new:r.kind==='ranger'?'DUPLICATE':w.acquired}</em></article>)}</div>{revealing&&<div className="rd-gacha-reveal-status"><span>{w.reveal} · {revealed}/{results.length}</span><button onClick={()=>{setRevealed(results.length);setRevealing(false)}}>{w.skip}</button></div>}</>}<button className="rd-gacha-close" onClick={()=>{setResults([]);setRevealing(false);setRevealed(0)}}>{w.close}</button></section>
  <p className="rd-gacha-foot">{tab==='gear'?w.gearDesc:w.displayTier} · Gear stat rolls are stored on each owned item and flow into Armory stat calculations.</p>
 </main>
}
