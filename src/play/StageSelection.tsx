import { useMemo, useState } from 'react'
import type { GameplayEnemy, GameplayStage } from '@/lib/adventureSchema'
import { getLang } from './i18n'
import { ui, useLang } from './uiText'
import { useStageStars } from './stageProgress'
import { stageDropFor } from './stageDrops'
import { STAGE_DROP_ITEMS } from './stageDrops'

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
  const chapters = useMemo(() => [...new Set(stages.map(s => s.chapter))].sort((a,b)=>a-b), [stages])
  const [chapter, setChapter] = useState(chapters[0] ?? 1)
  const orderedStages = useMemo(() => [...stages].sort((a,b)=>a.chapter-b.chapter || a.order-b.order), [stages])
  const rows = orderedStages.filter(s => s.chapter === chapter)
  const isUnlocked = (stage: GameplayStage) => { const index = orderedStages.findIndex(s => s.id === stage.id); return index === 0 || (index > 0 && !!earnedStars[orderedStages[index - 1].id]) }
  const enemyMap = useMemo(() => new Map(enemies.map(e => [e.id, e])), [enemies])
  return <main className="ep-stage-page">
    <div className="ep-page-heading"><button className="ep-back" onClick={onBack}>← {ui('backToMap')}</button><span className="ep-eyebrow">ADVENTURE / STAGES</span><h1>{ui('stageChooseTitle')}</h1><p>{ui('stageIntro')}</p></div>
    {!stages.length ? <p className="ep-empty">{ui('stageNone')}</p> : <>
      <div className="ep-chapter-tabs">{chapters.map(n => <button key={n} className={n===chapter?'selected':''} onClick={()=>setChapter(n)}>{ui('stageChapterLabel',{n:String(n)})}</button>)}</div>
      <div className="ep-stage-map" style={{ backgroundImage: `linear-gradient(180deg,rgba(8,13,24,.2),rgba(8,13,24,.88)),url("${rows[0]?.mapImage || '/maps/map1_full.jpg'}")` }}>
        <div className="ep-stage-grid">{rows.map(stage => <article className={`ep-stage-card ${isUnlocked(stage) ? '':'is-locked'}`} key={stage.id}>
          <div className="ep-stage-number">{stage.order}</div>
          <div className="ep-stage-copy"><small>{stage.id}</small><h2>{stageName(stage)}</h2><div className="ep-stage-rating" aria-label={ui('stageBestStars',{n:String(earnedStars[stage.id] ?? 0)})}>{[0, 1, 2].map(i => <b key={i} className={i < (earnedStars[stage.id] ?? 0) ? 'earned' : ''}>★</b>)}</div><p>{stage.description || ui('stageWaveLabel',{n:String(stage.waves.length)})}</p><div className="ep-stage-drop-preview"><small>{getLang() === 'th' ? 'ของดรอป' : getLang() === 'zh' ? '掉落' : getLang() === 'jp' ? 'ドロップ' : 'DROPS'} · {Math.round(stageDropFor(stage).chance*100)}%</small><div>{stageDropFor(stage).pool.map(id => <img key={id} src={STAGE_DROP_ITEMS[id].icon} alt={STAGE_DROP_ITEMS[id].name[getLang()]} title={STAGE_DROP_ITEMS[id].name[getLang()]}/>)}</div></div></div>
          <div className="ep-stage-waves">{stage.waves.map((wave,wi)=><div className="ep-stage-wave" key={wave.id}><b>{ui('stageWaveLabel',{n:String(wi+1)})}</b><div>{wave.enemies.map(row=>{const enemy=enemyMap.get(row.enemyId);return enemy?<span key={row.slot} title={enemyName(enemy)}><img src={`/rangers/${enemy.assetVariantId}/thumb.png`} alt={enemyName(enemy)} /></span>:null})}</div></div>)}</div>
          <button className="ep-primary" disabled={!isUnlocked(stage) || !stage.waves.length || stage.waves.some(w=>!w.enemies.length)} onClick={()=>onSelect(stage)}>{!isUnlocked(stage) ? (getLang()==='th'?'🔒 ต้องผ่านด่านก่อนหน้า':'🔒 Clear previous stage') : ui('stageChallenge')}</button>
        </article>)}</div>
      </div>
    </>}
  </main>
}
