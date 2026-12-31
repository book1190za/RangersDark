import { useEffect, useMemo, useState } from 'react'
import type { GameplayEnemy, GameplayStage } from '@/lib/adventureSchema'
import { getLang } from './i18n'
import { ui, useLang } from './uiText'
import { useStageStars } from './stageProgress'
import { stageDropFor, stageRewardsFor, STAGE_DROP_ITEMS } from './stageDrops'
import { energyCostForStage, energyTimeToNext, loadProfile, saveProfile, type Profile } from './profile'

const localized = (names: { en?: string | null; th?: string | null; zh?: string | null; jp?: string | null }, fallback: string) => {
  const lang = getLang()
  return names[lang] || names.en || names.th || names.zh || names.jp || fallback
}
const stageName = (s: GameplayStage) => localized(s.names, s.id)
const enemyName = (e: GameplayEnemy) => localized(e.names, e.id)

export default function StageSelection({ stages, enemies, onSelect, onBack }: {
  stages: GameplayStage[]
  enemies: GameplayEnemy[]
  onSelect: (stage: GameplayStage) => void
  onBack: () => void
}) {
  useLang()
  const earnedStars = useStageStars()
  const [detailStage, setDetailStage] = useState<GameplayStage | null>(null)
  const [profile, setProfile] = useState<Profile>(() => loadProfile())
  const [clock, setClock] = useState(Date.now())
  useEffect(() => {
    const refresh = () => { const next = loadProfile(); saveProfile(next); setProfile(next); setClock(Date.now()) }
    refresh()
    const timer = window.setInterval(refresh, 1000)
    return () => window.clearInterval(timer)
  }, [])
  const eta = energyTimeToNext(profile, clock)
  const etaText = profile.energy >= profile.energyMax ? (getLang() === 'th' ? 'เต็มแล้ว' : 'FULL') : `${String(Math.floor(eta / 60000)).padStart(2,'0')}:${String(Math.floor(eta / 1000) % 60).padStart(2,'0')}`
  const chapters = useMemo(() => [...new Set(stages.map(s => s.chapter))].sort((a,b)=>a-b), [stages])
  const [chapter, setChapter] = useState(chapters[0] ?? 1)
  const orderedStages = useMemo(() => [...stages].sort((a,b)=>a.chapter-b.chapter || a.order-b.order), [stages])
  const rows = orderedStages.filter(s => s.chapter === chapter)
  const isUnlocked = (stage: GameplayStage) => { const index = orderedStages.findIndex(s => s.id === stage.id); return index === 0 || (index > 0 && !!earnedStars[orderedStages[index - 1].id]) }
  const enemyMap = useMemo(() => new Map(enemies.map(e => [e.id, e])), [enemies])
  const lang = getLang()
  const detailDrop = detailStage ? stageDropFor(detailStage) : null
  const detailRewards = detailStage ? stageRewardsFor(detailStage) : null
  return <main className="ep-stage-page">
    <div className="ep-page-heading"><button className="ep-back" onClick={onBack}>← {ui('backToMap')}</button><span className="ep-eyebrow">ADVENTURE / STAGES</span><h1>{ui('stageChooseTitle')}</h1><p>{ui('stageIntro')}</p><div className="ep-feather-status"><img src="/items/feather.svg" alt=""/><strong>{profile.energy}/{profile.energyMax}</strong><span>ขนนก</span><small>{profile.energy >= profile.energyMax ? etaText : `อีก ${etaText} เติม 1 ขนนก`}</small><em>Lv. {profile.level} · +2 ขีดจำกัดต่อเลเวล</em></div></div>
    {!stages.length ? <p className="ep-empty">{ui('stageNone')}</p> : <>
      <div className="ep-chapter-tabs">{chapters.map(n => <button key={n} className={n===chapter?'selected':''} onClick={()=>setChapter(n)}>{ui('stageChapterLabel',{n:String(n)})}</button>)}</div>
      <div className="ep-stage-map" style={{ backgroundImage: `linear-gradient(180deg,rgba(8,13,24,.2),rgba(8,13,24,.88)),url("${rows[0]?.mapImage || '/maps/map1_full.jpg'}")` }}>
        <div className="ep-stage-grid">{rows.map(stage => {
          const drop = stageDropFor(stage)
          const featherCost = energyCostForStage(stage.chapter)
          const enoughFeathers = profile.energy >= featherCost
          return <article className={`ep-stage-card ${isUnlocked(stage) ? '':'is-locked'}`} key={stage.id}>
            <div className="ep-stage-number">{stage.order}</div>
            <div className="ep-stage-copy"><small>{stage.id}</small><h2>{stageName(stage)}</h2><div className="ep-stage-rating" aria-label={ui('stageBestStars',{n:String(earnedStars[stage.id] ?? 0)})}>{[0, 1, 2].map(i => <b key={i} className={i < (earnedStars[stage.id] ?? 0) ? 'earned' : ''}>★</b>)}</div><p>{stage.description || ui('stageWaveLabel',{n:String(stage.waves.length)})}</p>
              <div className="ep-stage-drop-preview"><small>{lang === 'th' ? 'ของดรอป' : lang === 'zh' ? '掉落' : lang === 'jp' ? 'ドロップ' : 'DROPS'} · {Math.round(drop.chance*100)}%</small><div>{drop.pool.map(id => <img key={id} src={STAGE_DROP_ITEMS[id].icon} alt={STAGE_DROP_ITEMS[id].name[lang]} title={STAGE_DROP_ITEMS[id].name[lang]}/>)}</div>
                <button type="button" className="ep-drop-details" onClick={() => setDetailStage(stage)}>{lang === 'th' ? 'ⓘ ดูรายละเอียดรางวัลทั้งหมด' : 'ⓘ View drop details'}</button>
              </div>
            </div>
            <div className="ep-stage-waves">{stage.waves.map((wave,wi)=><div className="ep-stage-wave" key={wave.id}><b>{ui('stageWaveLabel',{n:String(wi+1)})}</b><div>{wave.enemies.map(row=>{const enemy=enemyMap.get(row.enemyId);return enemy?<span key={row.slot} title={enemyName(enemy)}><img src={`/rangers/${enemy.assetVariantId}/thumb.png`} alt={enemyName(enemy)} /></span>:null})}</div></div>)}</div>
            <button className="ep-primary" disabled={!isUnlocked(stage) || !enoughFeathers || !stage.waves.length || stage.waves.some(w=>!w.enemies.length)} onClick={()=>onSelect(stage)}>{!isUnlocked(stage) ? (lang==='th'?'🔒 ต้องผ่านด่านก่อนหน้า':'🔒 Clear previous stage') : !enoughFeathers ? (lang==='th'?'ขนนกไม่พอ':'Not enough feathers') : `${ui('stageChallenge')} · 🪶 ${featherCost}`}</button>
          </article>
        })}</div>
      </div>
    </>}
    {detailStage && detailDrop && detailRewards && <div className="ep-drop-modal-backdrop" role="presentation" onClick={() => setDetailStage(null)}>
      <section className="ep-drop-modal" role="dialog" aria-modal="true" aria-labelledby="ep-drop-modal-title" onClick={event => event.stopPropagation()}>
        <button type="button" className="ep-drop-modal-close" aria-label={lang === 'th' ? 'ปิด' : 'Close'} onClick={() => setDetailStage(null)}>×</button>
        <span className="ep-eyebrow">STAGE REWARDS</span>
        <h2 id="ep-drop-modal-title">{stageName(detailStage)}</h2>
        <p className="ep-drop-modal-subtitle">{lang === 'th' ? 'รายละเอียดรางวัลเมื่อชนะด่านนี้' : 'Rewards granted when this stage is cleared.'}</p>
        <div className="ep-drop-currency-grid">
          <div><img src="/items/gold.svg" alt=""/><span><b>{lang === 'th' ? 'ทอง' : 'Gold'}</b><strong>+{detailRewards.gold.toLocaleString('en-US')}</strong><small>{lang === 'th' ? 'ได้รับทุกครั้งที่ชนะ' : 'Every successful clear'}</small></span></div>
          <div><img src="/items/gem.svg" alt=""/><span><b>{lang === 'th' ? 'เพชร' : 'Gems'}</b><strong>+{detailRewards.firstClearGems}</strong><small>{lang === 'th' ? 'รับเฉพาะครั้งแรก' : 'First clear only'}</small></span></div>
        </div>
        <div className="ep-drop-modal-section"><h3>{lang === 'th' ? 'รางวัลรับประกันทุกครั้ง' : 'GUARANTEED EVERY CLEAR'}</h3><div className="ep-drop-modal-item"><img src="/gear/exp_tome.svg" alt=""/><span><b>{STAGE_DROP_ITEMS.exp_tome.name[lang]}</b><small>×1 · {STAGE_DROP_ITEMS.exp_tome.description[lang]}</small></span></div></div>
        <div className="ep-drop-modal-section"><h3>{lang === 'th' ? 'ไอเทมโบนัสสุ่ม' : 'RANDOM BONUS DROPS'} · {Math.round(detailDrop.chance*100)}%</h3>{detailDrop.pool.map(id => <div className="ep-drop-modal-item" key={id}><img src={STAGE_DROP_ITEMS[id].icon} alt=""/><span><b>{STAGE_DROP_ITEMS[id].name[lang]}</b><small>×{STAGE_DROP_ITEMS[id].amount} · {STAGE_DROP_ITEMS[id].description[lang]}</small></span></div>)}
          <p className="ep-drop-modal-note">{lang === 'th' ? 'ชนะครั้งแรกจะได้รับไอเทมโบนัส 1 รายการแน่นอน หลังจากนั้นสุ่มตามโอกาสที่แสดง' : 'First clear guarantees one bonus item. Replay drops use the displayed chance.'}</p>
        </div>
        <button type="button" className="ep-primary ep-drop-modal-action" onClick={() => setDetailStage(null)}>{lang === 'th' ? 'เข้าใจแล้ว' : 'GOT IT'}</button>
      </section>
    </div>}
  </main>
}
