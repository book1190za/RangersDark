import { useEffect, useMemo, useState } from 'react'
import { syncPlayerTower, type TowerSync, type TowerServerTeamSlot } from './stageBattleApi'
import { TOWER_ZONES, towerFloorLabel, towerRewardForFloor } from './towerCatalog'
import './tower.css'

export default function TowerPage({ onBack, onStart }: { onBack: () => void; onStart: (floor: number, resume?: { requestId: string; team: TowerServerTeamSlot[] }) => void }) {
  const [snapshot, setSnapshot] = useState<TowerSync | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [starting, setStarting] = useState(false)
  const cleared = useMemo(() => new Set((snapshot?.clears ?? []).map(row => row.floor)), [snapshot])
  const refresh = async () => {
    setLoading(true)
    setError('')
    try { setSnapshot(await syncPlayerTower()) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'โหลดข้อมูลหอคอยไม่สำเร็จ') }
    finally { setLoading(false) }
  }
  useEffect(() => { void refresh() }, [])
  const chooseFloor = (floor: number, resume?: { requestId: string; team: TowerServerTeamSlot[] }) => {
    if (starting || loading || !snapshot || floor !== snapshot.highest_floor + 1 || cleared.has(floor)) return
    setStarting(true)
    const active = snapshot?.active_battle?.floor === floor ? { requestId: snapshot.active_battle.request_id, team: snapshot.active_battle.team } : undefined
    onStart(floor, resume ?? active)
  }
  const activeFloor = snapshot?.active_battle?.floor ?? null
  return <main className="rd-tower-page">
    <header className="rd-tower-hero">
      <button type="button" className="rd-tower-back" onClick={onBack}>← กลับล็อบบี้</button>
      <div className="rd-tower-kicker">PERMANENT ENDLESS CHALLENGE</div>
      <h1>หอคอย 100 ชั้น</h1>
      <p>ไต่หอคอย พิชิตบอสทุก 10 ชั้น รับรางวัลครั้งแรกเท่านั้น ความคืบหน้าถาวร ไม่มีรีเซ็ต</p>
      <div className="rd-tower-progress">
        <div><span>ความคืบหน้า</span><b>{snapshot?.highest_floor ?? 0} / 100 ชั้น</b></div>
        <div className="rd-tower-progress-track"><i style={{ width: ((snapshot?.highest_floor ?? 0)) + '%' }} /></div>
        <small>{snapshot?.highest_floor === 100 ? 'พิชิตหอคอยครบทุกชั้นแล้ว' : 'ชั้นถัดไปที่ปลดล็อก: ' + ((snapshot?.highest_floor ?? 0) + 1)}</small>
      </div>
    </header>
    {loading && <div className="rd-tower-state" role="status">กำลังโหลดความคืบหน้าจากเซิร์ฟเวอร์…</div>}
    {error && <div className="rd-tower-error" role="alert"><span>{error}</span><button onClick={() => void refresh()}>ลองอีกครั้ง</button></div>}
    {activeFloor && !loading && <div className="rd-tower-active"><div><b>มีการต่อสู้ค้างอยู่ · ชั้น {activeFloor}</b><small>กลับไปเล่นรายการเดิมเพื่อไม่ให้คำขอซ้ำ</small></div><button onClick={() => chooseFloor(activeFloor, snapshot?.active_battle ? { requestId: snapshot.active_battle.request_id, team: snapshot.active_battle.team } : undefined)}>เล่นต่อ</button></div>}
    <div className="rd-tower-zone-list">
      {TOWER_ZONES.map((zone, zoneIndex) => {
        const first = zoneIndex * 10 + 1
        const last = first + 9
        const zoneClears = Array.from({ length: 10 }, (_, i) => first + i).filter(floor => cleared.has(floor)).length
        return <section className="rd-tower-zone" key={zone.en}>
          <div className="rd-tower-zone-heading" style={{ backgroundImage: `linear-gradient(90deg, rgba(8,16,24,.96), rgba(8,16,24,.72)), url("/maps/chapter_${String(zoneIndex + 1).padStart(2, "0")}.svg")` }}>
            <div><small>ZONE {String(zoneIndex + 1).padStart(2, '0')} · FLOORS {first}–{last}</small><h2>{zone.name}</h2><p>{zone.en} · บอสประจำเขต: {zone.boss}</p></div>
            <span>{zoneClears}/10</span>
          </div>
          <div className="rd-tower-floor-grid">
            {Array.from({ length: 10 }, (_, i) => first + i).map(floor => {
              const isCleared = cleared.has(floor)
              const isUnlocked = !!snapshot && floor === snapshot.highest_floor + 1 && !isCleared
              const isBoss = floor % 10 === 0
              const reward = towerRewardForFloor(floor)
              return <article key={floor} className={'rd-tower-floor' + (isCleared ? ' is-cleared' : isUnlocked ? ' is-unlocked' : ' is-locked') + (isBoss ? ' is-boss' : '')}>
                <div className="rd-tower-floor-top"><span>{isCleared ? '✓' : isUnlocked ? '⚔' : '🔒'}</span><b>{String(floor).padStart(2, '0')}</b></div>
                <strong>{isBoss ? zone.boss : 'ชั้น ' + floor}</strong>
                <small>{towerFloorLabel(floor)}</small>
                <div className="rd-tower-reward">
                  <span>◈ {reward.gold.toLocaleString('th-TH')}</span>
                  <span>✧ +{reward.accountExp} EXP บัญชี</span>
                  <span>★ +{reward.heroExpEach} EXP / เรนเจอร์</span>
                  {reward.gems > 0 && <span>✦ {reward.gems}</span>}
                  <span>＋ {reward.itemQuantity} {reward.itemId === 'advanced_stone' ? 'หินขั้นสูง' : reward.itemId === 'basic_stone' ? 'หินพื้นฐาน' : 'ตำราประสบการณ์'}</span>
                </div>
                {isCleared ? <em>ผ่านแล้ว · รับรางวัลแล้ว</em> : isUnlocked ? <button disabled={starting || !!activeFloor && activeFloor !== floor} onClick={() => chooseFloor(floor)}>{starting ? 'กำลังเตรียม…' : 'ท้าทายชั้นนี้'}</button> : <em>{floor > (snapshot?.highest_floor ?? 0) + 1 ? 'ผ่านชั้นก่อนหน้าเพื่อปลดล็อก' : 'ยังไม่พร้อม'}</em>}
              </article>
            })}
          </div>
        </section>
      })}
    </div>
    <footer className="rd-tower-footer">ชั้นที่ผ่านแล้วจะถูกล็อกถาวร · ไม่สามารถเล่นซ้ำหรือรับรางวัลซ้ำได้ · เวลาอ้างอิงจากเซิร์ฟเวอร์</footer>
  </main>
}
