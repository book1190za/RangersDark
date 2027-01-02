import { useEffect, useMemo, useRef, useState } from 'react'
import type { GameplayEnemy } from '@/lib/adventureSchema'
import type { RangerData } from './playerRoster'
import { characterNameOf, localizedName } from './ClassSelection'
import { LineRangersBattle, LINE_RANGERS_FIELD, type RangerDefinition, type RangerRole } from './lineRangers/engine'
import './line-rangers.css'

const roleOf = (role: string): RangerRole => {
  const value = role.toLowerCase()
  if (value.includes('tank') || value.includes('defen') || value.includes('防')) return 'tank'
  if (value.includes('support') || value.includes('heal') || value.includes('治')) return 'support'
  if (value.includes('range') || value.includes('mage') || value.includes('远') || value.includes('遠')) return 'ranged'
  return 'fighter'
}
const makeRanger = (row: RangerData): RangerDefinition => ({
  id: row.playId, assetId: row.item.id, name: characterNameOf(row),
  role: roleOf(row.config.role || ''),
  cost: Math.max(60, Math.min(300, Math.round(row.gameplayClass.stats.hp / 8 + row.gameplayClass.stats.attack / 2))),
  hp: Math.max(100, row.gameplayClass.stats.hp), attack: Math.max(10, row.gameplayClass.stats.attack),
  range: roleOf(row.config.role || row.gameplayClass.role || '') === 'ranged' || roleOf(row.config.role || row.gameplayClass.role || '') === 'support' ? 175 : 48,
  attackInterval: roleOf(row.config.role || row.gameplayClass.role || '') === 'fighter' ? 0.95 : 1.35,
  moveSpeed: roleOf(row.config.role || row.gameplayClass.role || '') === 'tank' ? 30 : 48,
})
const makeEnemy = (enemy: GameplayEnemy): RangerDefinition => ({
  id: enemy.id, assetId: enemy.assetVariantId,
  name: localizedName(enemy.names, enemy.id), role: 'fighter', cost: 0,
  hp: Math.max(100, enemy.stats.hp), attack: Math.max(10, enemy.stats.attack),
  range: 48, attackInterval: 1.2, moveSpeed: 35,
})

export default function LineRangersMode({ data, enemies, onBack }: { data: RangerData[]; enemies: GameplayEnemy[]; onBack: () => void }) {
  const battleRef = useRef<LineRangersBattle | null>(null)
  if (!battleRef.current) battleRef.current = new LineRangersBattle()
  const battle = battleRef.current
  const [, redraw] = useState(0)
  const lastSpawn = useRef(0)
  const lastFrame = useRef(0)
  const roster = useMemo(() => data.map(makeRanger), [data])
  const enemyRoster = useMemo(() => enemies.map(makeEnemy), [enemies])

  useEffect(() => {
    let frame = 0
    const loop = (now: number) => {
      const dt = lastFrame.current ? (now - lastFrame.current) / 1000 : 0
      lastFrame.current = now
      battle.step(dt)
      if (battle.state.elapsed - lastSpawn.current >= 5 && battle.state.status === 'playing' && enemyRoster.length) {
        lastSpawn.current = battle.state.elapsed
        const index = Math.floor(battle.state.elapsed / 5) % enemyRoster.length
        battle.spawnEnemy(enemyRoster[index], Math.min(1 + Math.floor(battle.state.elapsed / 35), 3))
      }
      redraw(v => v + 1)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [battle, enemyRoster])

  const state = battle.state
  const formatTime = (seconds: number) => `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`
  const reset = () => {
    battleRef.current = new LineRangersBattle()
    lastSpawn.current = 0
    lastFrame.current = 0
    redraw(v => v + 1)
  }

  return <main className="lr-mode">
    <header className="lr-topbar">
      <button className="lr-back" onClick={onBack}>← กลับฐานหลัก</button>
      <div><strong>RANGER<span>EPIC</span></strong><small>REAL-TIME RANGER BATTLE</small></div>
      <time>{formatTime(state.elapsed)}</time>
    </header>
    <section className="lr-arena">
      <div className="lr-sky"><span className="lr-cloud cloud-a" /><span className="lr-cloud cloud-b" /><span className="lr-sun" /></div>
      <div className="lr-base lr-player-base"><span>ฐานของเรา</span><b>{Math.max(0, Math.ceil(state.playerBaseHp))}</b><i style={{ width: `${Math.max(0, state.playerBaseHp / LINE_RANGERS_FIELD.baseHp * 100)}%` }} /></div>
      <div className="lr-base lr-enemy-base"><span>ฐานศัตรู</span><b>{Math.max(0, Math.ceil(state.enemyBaseHp))}</b><i style={{ width: `${Math.max(0, state.enemyBaseHp / LINE_RANGERS_FIELD.baseHp * 100)}%` }} /></div>
      <div className="lr-ground"><div className="lr-road" /><div className="lr-lane-line" /></div>
      {state.units.map(unit => <div key={unit.uid} className={`lr-unit ${unit.side} ${unit.role}`} style={{ left: `${unit.x / 1280 * 100}%` }}>
        <div className="lr-unit-hp"><i style={{ width: `${Math.max(0, unit.currentHp / unit.hp * 100)}%` }} /></div>
        <img className="lr-unit-image" src={`/rangers/${unit.assetId}/thumb.png`} alt={unit.name} />
        <small>{unit.name}</small>
      </div>)}
      <div className="lr-arena-label left">กองกำลังเรา</div><div className="lr-arena-label right">กองกำลังศัตรู</div>
      {state.status !== 'playing' && <div className="lr-result"><div><span>{state.status === 'player-won' ? 'VICTORY' : 'DEFEAT'}</span><h2>{state.status === 'player-won' ? 'ทำลายฐานศัตรูสำเร็จ' : 'ฐานของเราถูกทำลาย'}</h2><button onClick={reset}>เล่นอีกครั้ง</button><button className="secondary" onClick={onBack}>กลับฐานหลัก</button></div></div>}
    </section>
    <footer className="lr-controls">
      <div className="lr-economy"><div><small>ENERGY</small><strong>{Math.floor(state.energy)}</strong></div><div className="lr-energy-track"><i style={{ width: `${Math.min(100, state.energy / 999 * 100)}%` }} /></div><button onClick={() => battle.upgradeMine()} disabled={state.mineLevel >= 5 || state.energy < [0,180,360,620,900][state.mineLevel]}>อัปเกรดเหมือง <b>Lv.{state.mineLevel}</b><small>+{state.energyPerSecond}/s</small></button><button className="lr-missile" onClick={() => battle.fireMissile()} disabled={state.missileCooldown > 0 || state.status !== 'playing'}>🚀 มิสไซล์ <b>{state.missileCooldown > 0 ? state.missileCooldown.toFixed(1) + 's' : 'READY'}</b><small>โจมตีศัตรูทั้งหมด</small></button></div>
      <div className="lr-summons">{roster.map(ranger => <button key={ranger.id} className={`lr-summon ${ranger.role}`} disabled={state.energy < ranger.cost || state.status !== 'playing'} onClick={() => battle.summon(ranger)}><img src={`/rangers/${ranger.assetId}/thumb.png`} alt="" /><b>{ranger.name}</b><small>{ranger.cost} ENERGY</small></button>)}</div>
    </footer>
    {!roster.length && <div className="lr-empty">ยังไม่มี Ranger ที่พร้อมใช้งานในฐานข้อมูลเกม</div>}
  </main>
}
