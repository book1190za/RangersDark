import { useMemo, useState } from 'react'
import type { RangerData } from './playerRoster'
import { getLang } from './i18n'
import { addGear, getCollection, unlockCharacter, useCollection } from './collection'
import { fmtNum, loadProfile, saveProfile } from './profile'
import { GEAR, GEAR_BY_ID, type GearTemplate } from '@/lib/gear'
import { characterNameOf } from './ClassSelection'
import './gacha-gear.css'

type Lang = 'en' | 'th' | 'zh' | 'jp'
const words = {
  en: { title:'SUMMON GATE', sub:'Recruit Rangers and forge your arsenal.', ranger:'RANGER GACHA', gear:'GEAR GACHA', single:'SUMMON ×1', ten:'SUMMON ×10', cost:'Cost', gems:'Gems', result:'SUMMON RESULTS', close:'CLOSE', owned:'Already recruited', new:'NEW RANGER', duplicate:'Duplicate converted to Gold', gold:'Gold', inventory:'Gear inventory', empty:'No result yet. Summon to begin.', rate:'Rates: 5★ 5% · 4★ 20% · 3★ 75%', weapon:'Weapon', armor:'Armor', acc:'Accessory' },
  th: { title:'ประตูอัญเชิญ', sub:'สุ่มรับเรนเจอร์และสร้างคลังอุปกรณ์ของคุณ', ranger:'กาชาตัวละคร', gear:'กาชาเกียร์', single:'สุ่ม 1 ครั้ง', ten:'สุ่ม 10 ครั้ง', cost:'ราคา', gems:'เพชร', result:'ผลการสุ่ม', close:'ปิด', owned:'มีตัวละครนี้แล้ว', new:'ตัวละครใหม่', duplicate:'ซ้ำ แลกเป็นทอง', gold:'ทอง', inventory:'เกียร์ในคลัง', empty:'ยังไม่มีผลสุ่ม กดสุ่มเพื่อเริ่ม', rate:'อัตรา: 5★ 5% · 4★ 20% · 3★ 75%', weapon:'อาวุธ', armor:'เกราะ', acc:'เครื่องประดับ' },
  zh: { title:'召喚之門', sub:'招募角色並打造裝備庫。', ranger:'角色召喚', gear:'裝備召喚', single:'召喚 ×1', ten:'召喚 ×10', cost:'花費', gems:'寶石', result:'召喚結果', close:'關閉', owned:'已擁有', new:'新角色', duplicate:'重複角色轉換為金幣', gold:'金幣', inventory:'裝備庫', empty:'尚無結果，開始召喚吧。', rate:'機率：5★ 5% · 4★ 20% · 3★ 75%', weapon:'武器', armor:'防具', acc:'飾品' },
  jp: { title:'召喚ゲート', sub:'レンジャーを仲間にして装備を集めよう。', ranger:'レンジャーガチャ', gear:'ギアガチャ', single:'1回召喚', ten:'10回召喚', cost:'消費', gems:'ジェム', result:'召喚結果', close:'閉じる', owned:'所持済み', new:'新レンジャー', duplicate:'重複分はゴールドに変換', gold:'ゴールド', inventory:'ギア所持数', empty:'まだ結果がありません。召喚してみよう。', rate:'確率：5★ 5% · 4★ 20% · 3★ 75%', weapon:'武器', armor:'防具', acc:'アクセサリー' },
}
const pick = <T,>(items:T[]) => items[Math.floor(Math.random()*items.length)]
const rarity = () => { const n=Math.random(); return n<.05?5:n<.25?4:3 }
export default function GachaPage({ data, onBack }: { data:RangerData[]; onBack:()=>void }) {
  const lang=(getLang() in words?getLang():'en') as Lang
  const w=words[lang]
  const collection=useCollection()
  const [tab,setTab]=useState<'ranger'|'gear'>('ranger')
  const [results,setResults]=useState<{kind:'ranger'|'gear';name:string;rarity:number;isNew:boolean;detail:string}[]>([])
  const [profile,setProfile]=useState(loadProfile)
  const characters=useMemo(()=>Array.from(new Map(data.map(d=>[d.gameplayCharacter.id,d])).values()),[data])
  const draw=(count:number)=>{
    const cost=tab==='ranger'?(count===1?50:450):(count===1?40:200)
    const p=loadProfile()
    if(tab==='ranger'&&p.gem<cost){setResults([{kind:'ranger',name:'Not enough Gems',rarity:0,isNew:false,detail:'Need '+cost+' gems'}]);return}
    if(tab==='gear'&&p.gold<cost){setResults([{kind:'gear',name:'Not enough Gold',rarity:0,isNew:false,detail:'Need '+cost+' gold'}]);return}
    if(tab==='ranger') p.gem-=cost; else p.gold-=cost
    const out:typeof results=[]
    for(let i=0;i<count;i++){
      if(tab==='ranger'){
        const row=pick(characters)
        if(!row) continue
        const isNew=unlockCharacter(row.gameplayCharacter.id)
        if(!isNew) p.gold+=1000
        out.push({kind:'ranger',name:characterNameOf(row),rarity:rarity(),isNew,detail:isNew?w.new:w.duplicate})
      } else {
        const tpl=pick(GEAR)
        const uid=addGear(tpl.id)
        out.push({kind:'gear',name:tpl.name[lang],rarity:({common:1,rare:2,epic:3,legend:4,mythic:5} as const)[tpl.rarity],isNew:true,detail:w[tpl.slot]})
        void uid
      }
    }
    saveProfile(p); setProfile({...p}); setResults(out)
  }
  const owned=collection.ownedCharacters.length
  const totalGear=collection.gear.length
  return <main className="rd-gacha">
    <button className="rd-gacha-back" onClick={onBack}>← BACK</button>
    <header className="rd-gacha-head"><span>RANGERSDARK / SUMMON SYSTEM</span><h1>{w.title}</h1><p>{w.sub}</p><div className="rd-gacha-wallet"><b>◆ {fmtNum(profile.gem)} {w.gems}</b><b>● {fmtNum(profile.gold)} {w.gold}</b></div></header>
    <div className="rd-gacha-tabs"><button className={tab==='ranger'?'active':''} onClick={()=>{setTab('ranger');setResults([])}}>✦ {w.ranger}</button><button className={tab==='gear'?'active':''} onClick={()=>{setTab('gear');setResults([])}}>⚒ {w.gear}</button></div>
    <section className="rd-gacha-banner"><div><small>LIMITED SUMMON / PERMANENT POOL</small><h2>{tab==='ranger'?'CALL THE RANGERS':'FORGE YOUR DESTINY'}</h2><p>{tab==='ranger'?w.rate:'Weapons · Armor · Accessories / Random options'}</p></div><strong>{tab==='ranger'?owned+' / '+characters.length:totalGear+' GEAR'}</strong></section>
    <section className="rd-gacha-actions"><div><small>{w.cost}</small><b>{tab==='ranger'?'50 / 450 Gems':'40 / 200 Gold'}</b></div><button onClick={()=>draw(1)}>{w.single}</button><button className="gold" onClick={()=>draw(10)}>{w.ten}</button></section>
    <section className="rd-gacha-results"><header><h2>{w.result}</h2><span>{results.length} / 10</span></header>{results.length===0?<p className="rd-gacha-empty">{w.empty}</p>:<div className="rd-gacha-grid">{results.map((r,i)=><article key={i} className={'rd-pull rarity-'+r.rarity}><small>{r.rarity? '★'.repeat(r.rarity):'!'}</small><strong>{r.name}</strong><span>{r.detail}</span><em>{r.isNew?'NEW':r.kind==='ranger'?'DUPLICATE':'ACQUIRED'}</em></article>)}</div>}<button className="rd-gacha-close" onClick={()=>setResults([])}>{w.close}</button></section>
    <p className="rd-gacha-foot">Character pulls unlock playable roster entries. Duplicate characters grant 1,000 Gold. Gear pulls create unique inventory items with rolled options.</p>
  </main>
}
