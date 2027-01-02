import { useEffect, useMemo, useState } from 'react'
import './profile-frames.css'

type Frame = { id: string; name: string; rank: string; tier: number; rarity: string; className: string; description: string }
export const PROFILE_FRAMES: Frame[] = [
  { id: 'rookie', name: 'ผู้เริ่มต้น', rank: 'มือใหม่', tier: 0, rarity: 'COMMON', className: 'rookie', description: 'กรอบเริ่มต้นสำหรับผู้บัญชาการทุกคน' },
  { id: 'trainee', name: 'ประกายฝึกหัด', rank: 'ฝึกหัด', tier: 1, rarity: 'UNCOMMON', className: 'trainee', description: 'แสงแห่งการฝึกฝนและความมุ่งมั่น' },
  { id: 'fighter', name: 'เพลิงนักสู้', rank: 'นักสู้', tier: 2, rarity: 'RARE', className: 'fighter', description: 'เปลวไฟของผู้ไม่ยอมแพ้' },
  { id: 'warrior', name: 'เหล็กนักรบ', rank: 'นักรบ', tier: 3, rarity: 'RARE', className: 'warrior', description: 'เกราะเหล็กแห่งสนามรบ' },
  { id: 'hero', name: 'มงกุฎผู้กล้า', rank: 'ผู้กล้า', tier: 4, rarity: 'EPIC', className: 'hero', description: 'มงกุฎของผู้พิชิตบททดสอบ' },
  { id: 'master', name: 'ออร่ามหายุทธ์', rank: 'ยอดฝีมือ', tier: 5, rarity: 'EPIC', className: 'master', description: 'พลังออร่าที่สะสมจากประสบการณ์' },
  { id: 'knight', name: 'อัศวินศักดิ์สิทธิ์', rank: 'อัศวิน', tier: 6, rarity: 'LEGENDARY', className: 'knight', description: 'แสงศักดิ์สิทธิ์ของผู้พิทักษ์' },
  { id: 'martial', name: 'มังกรจอมยุทธ์', rank: 'จอมยุทธ์', tier: 7, rarity: 'LEGENDARY', className: 'martial', description: 'พลังมังกรที่ตื่นขึ้นในตัวนักรบ' },
  { id: 'legend', name: 'บัลลังก์วีรชน', rank: 'วีรชน', tier: 8, rarity: 'MYTHIC', className: 'legend', description: 'บัลลังก์ของเหล่าวีรชน' },
  { id: 'eternal', name: 'จักรพรรดิตำนาน', rank: 'ตำนาน', tier: 9, rarity: 'MYTHIC', className: 'eternal', description: 'กรอบสูงสุดแห่งตำนาน Rangers Dark' },
]
export const PROFILE_FRAME_STORAGE_KEY = 'rd:profile-frame-equipped:v1'
export function getUnlockedProfileFrames(tier: number): Frame[] { return PROFILE_FRAMES.filter(frame => tier >= frame.tier) }
const STORAGE_KEY = PROFILE_FRAME_STORAGE_KEY
function readEquipped(): string {
  try { const id = localStorage.getItem(STORAGE_KEY); return PROFILE_FRAMES.some(frame => frame.id === id) ? id! : 'rookie' } catch { return 'rookie' }
}
export function getProfileFrame(tier: number): Frame {
  const frame = PROFILE_FRAMES.find(item => item.id === readEquipped())
  return frame && tier >= frame.tier ? frame : PROFILE_FRAMES[0]
}
export default function ProfileFrameCollection({ tier, level, playerName }: { tier: number; level: number; playerName: string }) {
  const [open, setOpen] = useState(false)
  const [equipped, setEquipped] = useState(readEquipped)
  const unlocked = useMemo(() => getUnlockedProfileFrames(tier), [tier])
  const active = PROFILE_FRAMES.find(frame => frame.id === equipped && tier >= frame.tier) ?? PROFILE_FRAMES[0]
  useEffect(() => { if (active.id !== equipped) { setEquipped(active.id); try { localStorage.setItem(STORAGE_KEY, active.id) } catch { /* optional cosmetic preference */ } } }, [active.id, equipped])
  const equip = (frame: Frame) => {
    if (tier < frame.tier) return
    setEquipped(frame.id)
    try { localStorage.setItem(STORAGE_KEY, frame.id) } catch { /* cosmetic still applies this session */ }
  }
  const initial = (playerName.trim()[0] || 'R').toUpperCase()
  return <>
    <button type="button" className="rd-frame-open" onClick={() => setOpen(true)} aria-label="เปิดคลังกรอบโปรไฟล์">
      <span className={'rd-profile-frame ' + active.className}><span>{initial}</span></span>
      <span className="rd-frame-open-label">กรอบโปรไฟล์ <b>▾</b></span>
    </button>
    {open && <div className="rd-frame-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false) }}>
      <section className="rd-frame-dialog" role="dialog" aria-modal="true" aria-labelledby="rd-frame-title">
        <header className="rd-frame-header"><div><small>COMMANDER COLLECTION</small><h2 id="rd-frame-title">คลังกรอบโปรไฟล์</h2><p>ปลดล็อกกรอบใหม่เมื่อเลื่อนระดับบัญชี · เลือกกรอบที่เป็นเจ้าของเพื่อสวมใส่</p></div><button type="button" onClick={() => setOpen(false)} aria-label="ปิด">×</button></header>
        <div className="rd-frame-summary"><span>กรอบที่ปลดล็อก <b>{unlocked.length}/{PROFILE_FRAMES.length}</b></span><span>ระดับปัจจุบัน <b>{level} · {tier + 1}</b></span></div>
        <div className="rd-frame-grid">{PROFILE_FRAMES.map(frame => {
          const owned = tier >= frame.tier
          const selected = active.id === frame.id
          return <article className={'rd-frame-card ' + frame.className + (!owned ? ' is-locked' : '') + (selected ? ' is-equipped' : '')} key={frame.id}>
            <div className="rd-frame-preview"><span className={'rd-profile-frame ' + frame.className}><span>{initial}</span></span>{!owned && <i className="rd-frame-lock">🔒</i>}</div>
            <div className="rd-frame-card-copy"><small>{frame.rarity}</small><b>{frame.name}</b><span>{frame.rank}</span><p>{frame.description}</p></div>
            {owned ? <button type="button" className="rd-frame-equip" disabled={selected} onClick={() => equip(frame)}>{selected ? 'กำลังสวมใส่' : 'สวมใส่กรอบนี้'}</button> : <div className="rd-frame-locked-label">ปลดล็อกเมื่อถึงระดับ {frame.rank}</div>}
          </article>
        })}</div>
        <footer className="rd-frame-footer"><span>กรอบทั้งหมดแสดงให้ผู้เล่นดูได้ · กรอบที่ล็อกอยู่จะปลดล็อกตามระดับบัญชี</span><button type="button" onClick={() => setOpen(false)}>เรียบร้อย</button></footer>
      </section>
    </div>}
  </>
}
