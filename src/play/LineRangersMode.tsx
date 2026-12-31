import { useEffect, useRef, useState } from 'react'
import { LineRangersBattle, LINE_RANGERS_FIELD, LINE_RANGERS_STARTER_ROSTER, type RangerDefinition } from './lineRangers/engine'
import './line-rangers.css'

const ENEMY: RangerDefinition = {
  id: 'enemy_grunt', name: 'Shadow Grunt', role: 'fighter',
  cost: 0, hp: 210, attack: 28, range: 46, attackInterval: 1.15, moveSpeed: 38,
}

export default function LineRangersMode({ onBack }: { onBack: () => void }) {
  const battleRef = useRef<LineRangersBattle | null>(null)
  if (!battleRef.current) battleRef.current = new LineRangersBattle()
  const battle = battleRef.current
  const [, redraw] = useState(0)
  const lastSpawn = useRef(0)
  const lastFrame = useRef(0)

  useEffect(() => {
    let frame = 0
    const loop = (now: number) => {
      const dt = lastFrame.current ? (now - lastFrame.current) / 1000 : 0
      lastFrame.current = now
      battle.step(dt)
      if (battle.state.elapsed - lastSpawn.current >= 4.5 && battle.state.status === 'playing') {
        lastSpawn.current = battle.state.elapsed
        battle.spawnEnemy(ENEMY, Math.min(1 + Math.floor(battle.state.elapsed / 35), 4))
      }
      redraw(v => v + 1)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [battle])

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
      <button className="lr-back" onClick={onBack}>← BACK</button>
      <div><strong>RANGER<span>EPIC</span></strong><small>REAL-TIME LANE BATTLE</small></div>
      <time>{formatTime(state.elapsed)}</time>
    </header>
    <section className="lr-arena">
      <div className="lr-sky"><span className="lr-cloud cloud-a" /><span className="lr-cloud cloud-b" /><span className="lr-sun" /></div>
      <div className="lr-base lr-player-base"><span>YOUR BASE</span><b>{Math.max(0, Math.ceil(state.playerBaseHp))}</b><i style={{ width: `${Math.max(0, state.playerBaseHp / LINE_RANGERS_FIELD.baseHp * 100)}%` }} /></div>
      <div className="lr-base lr-enemy-base"><span>ENEMY BASE</span><b>{Math.max(0, Math.ceil(state.enemyBaseHp))}</b><i style={{ width: `${Math.max(0, state.enemyBaseHp / LINE_RANGERS_FIELD.baseHp * 100)}%` }} /></div>
      <div className="lr-ground"><div className="lr-road" /><div className="lr-lane-line" /></div>
      {state.units.map(unit => <div key={unit.uid} className={`lr-unit ${unit.side} ${unit.role}`} style={{ left: `${unit.x / 1280 * 100}%` }}>
        <div className="lr-unit-hp"><i style={{ width: `${Math.max(0, unit.currentHp / unit.hp * 100)}%` }} /></div>
        <span className="lr-unit-face">{unit.side === 'enemy' ? '☠' : unit.role === 'tank' ? '🛡' : unit.role === 'ranged' ? '🏹' : unit.role === 'support' ? '✨' : '⚔'}</span>
        <small>{unit.name}</small>
      </div>)}
      <div className="lr-arena-label left">ALLY FORCE</div><div className="lr-arena-label right">ENEMY FORCE</div>
      {state.status !== 'playing' && <div className="lr-result"><div><span>{state.status === 'player-won' ? 'VICTORY' : 'DEFEAT'}</span><h2>{state.status === 'player-won' ? 'ENEMY BASE DESTROYED' : 'YOUR BASE WAS DESTROYED'}</h2><button onClick={reset}>PLAY AGAIN</button><button className="secondary" onClick={onBack}>BACK TO LOBBY</button></div></div>}
    </section>
    <footer className="lr-controls">
      <div className="lr-economy"><div><small>ENERGY</small><strong>{Math.floor(state.energy)}</strong></div><div className="lr-energy-track"><i style={{ width: `${Math.min(100, state.energy / 999 * 100)}%` }} /></div><button onClick={() => battle.upgradeMine()} disabled={state.mineLevel >= 5 || state.energy < [0,180,360,620,900][state.mineLevel]}>UPGRADE MINE <b>Lv.{state.mineLevel}</b><small>+{state.energyPerSecond}/s</small></button></div>
      <div className="lr-summons">{LINE_RANGERS_STARTER_ROSTER.map(ranger => <button key={ranger.id} className={`lr-summon ${ranger.role}`} disabled={state.energy < ranger.cost || state.status !== 'playing'} onClick={() => battle.summon(ranger.id)}><span>{ranger.role === 'tank' ? '🛡' : ranger.role === 'ranged' ? '🏹' : ranger.role === 'support' ? '✨' : '⚔'}</span><b>{ranger.name}</b><small>{ranger.cost} ENERGY</small></button>)}</div>
    </footer>
  </main>
}
