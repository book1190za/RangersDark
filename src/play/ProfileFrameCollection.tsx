import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import './profile-frames.css'

type Frame = { id: string; name: string; rank: string; tier: number; rarity: string; className: string; description: string }
export const PROFILE_FRAMES: Frame[] = [
  { id: 'rookie', name: 'ผู้เริ่มต้น', rank: 'มือใหม่', tier: 0, rarity: 'COMMON', className: 'rookie', description: 'ตราประจำตัวของผู้เริ่มต้นเส้นทางเรนเจอร์' },
  { id: 'trainee', name: 'ประกายฝึกหัด', rank: 'ฝึกหัด', tier: 1, rarity: 'UNCOMMON', className: 'trainee', description: 'เหรียญเกียรติยศแห่งการฝึกฝน' },
  { id: 'fighter', name: 'เพลิงนักสู้', rank: 'นักสู้', tier: 2, rarity: 'RARE', className: 'fighter', description: 'ตรานักสู้ผู้ไม่เคยถอยจากสนามรบ' },
  { id: 'warrior', name: 'เหล็กนักรบ', rank: 'นักรบ', tier: 3, rarity: 'RARE', className: 'warrior', description: 'เกราะตราประจำกายของนักรบแนวหน้า' },
  { id: 'hero', name: 'มงกุฎผู้กล้า', rank: 'ผู้กล้า', tier: 4, rarity: 'EPIC', className: 'hero', description: 'มงกุฎแห่งชัยชนะและความกล้าหาญ' },
  { id: 'master', name: 'ออร่ามหายุทธ์', rank: 'ยอดฝีมือ', tier: 5, rarity: 'EPIC', className: 'master', description: 'ผนึกพลังของยอดฝีมือผู้ช่ำชอง' },
  { id: 'knight', name: 'อัศวินศักดิ์สิทธิ์', rank: 'อัศวิน', tier: 6, rarity: 'LEGENDARY', className: 'knight', description: 'ตราเกียรติยศของผู้พิทักษ์' },
  { id: 'martial', name: 'มังกรจอมยุทธ์', rank: 'จอมยุทธ์', tier: 7, rarity: 'LEGENDARY', className: 'martial', description: 'พลังมังกรที่หลอมรวมกับจิตวิญญาณนักสู้' },
  { id: 'legend', name: 'บัลลังก์วีรชน', rank: 'วีรชน', tier: 8, rarity: 'MYTHIC', className: 'legend', description: 'สัญลักษณ์แห่งตำนานที่ถูกจารึก' },
  { id: 'eternal', name: 'จักรพรรดิตำนาน', rank: 'ตำนาน', tier: 9, rarity: 'MYTHIC', className: 'eternal', description: 'ตราสูงสุดของจักรพรรดิแห่ง Rangers Dark' },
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
  const [search, setSearch] = useState('')
  const [preview, setPreview] = useState<Frame | null>(null)
  const unlocked = useMemo(() => getUnlockedProfileFrames(tier), [tier])
  const active = PROFILE_FRAMES.find(frame => frame.id === equipped && tier >= frame.tier) ?? PROFILE_FRAMES[0]
  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return PROFILE_FRAMES.filter(frame => !query || [frame.name, frame.rank, frame.rarity, frame.description].some(value => value.toLocaleLowerCase().includes(query)))
  }, [search])
  useEffect(() => { if (active.id !== equipped) { setEquipped(active.id); try { localStorage.setItem(STORAGE_KEY, active.id) } catch { /* optional cosmetic preference */ } } }, [active.id, equipped])
  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (preview) setPreview(null)
        else setOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', onKeyDown) }
  }, [open, preview])
  const equip = (frame: Frame) => {
    if (tier < frame.tier) return
    setEquipped(frame.id)
    try { localStorage.setItem(STORAGE_KEY, frame.id) } catch { /* cosmetic still applies this session */ }
  }
  const initial = (playerName.trim()[0] || 'R').toUpperCase()
  const close = () => { setPreview(null); setOpen(false) }
  return <>
    <button type="button" className="rd-frame-open" onClick={() => setOpen(true)} aria-label="เปิดคลังกรอบโปรไฟล์">
      <span className={'rd-profile-frame ' + active.className}><span>{initial}</span></span>
      <span className="rd-frame-open-label">กรอบโปรไฟล์ <b>⌄</b></span>
    </button>
    {open && <div className="rd-frame-backdrop" role="presentation">
      <section className="rd-frame-dialog" role="dialog" aria-modal="true" aria-labelledby="rd-frame-title">
        <header className="rd-frame-header">
          <div className="rd-frame-brand"><span className="rd-frame-brand-mark">✦</span><div><small>RANGERS DARK · COMMANDER COLLECTION</small><h2 id="rd-frame-title">คลังกรอบโปรไฟล์</h2><p>ค้นหา ดูตัวอย่าง และเลือกกรอบประจำตัวของคุณ</p></div></div>
          <button type="button" className="rd-frame-close" onClick={close} aria-label="ปิดคลังกรอบโปรไฟล์" title="ปิดหน้าต่าง">×<span>ปิด</span></button>
        </header>
        <div className="rd-frame-toolbar">
          <div className="rd-frame-summary"><span>ปลดล็อกแล้ว <b>{unlocked.length}/{PROFILE_FRAMES.length}</b></span><span>ระดับบัญชี <b>Lv.{level} · Tier {tier + 1}</b></span></div>
          <label className="rd-frame-search"><span aria-hidden="true">⌕</span><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="ค้นหาชื่อกรอบ ระดับ หรือความหายาก…" aria-label="ค้นหากรอบโปรไฟล์" /><kbd>ค้นหา</kbd>{search && <button type="button" onClick={() => setSearch('')} aria-label="ล้างคำค้น">×</button>}</label>
        </div>
        <div className="rd-frame-scroll" tabIndex={0} aria-label="รายการกรอบโปรไฟล์ เลื่อนเพื่อดูทั้งหมด">
          <div className="rd-frame-grid">{filtered.map(frame => {
            const owned = tier >= frame.tier
            const selected = active.id === frame.id
            return <article className={'rd-frame-card ' + frame.className + (!owned ? ' is-locked' : '') + (selected ? ' is-equipped' : '')} key={frame.id}>
              <div className="rd-frame-card-top"><span>{frame.rarity}</span><span>{owned ? 'UNLOCKED' : 'LOCKED'}</span></div>
              <div className="rd-frame-preview"><span className={'rd-profile-frame ' + frame.className}><span>{initial}</span></span>{!owned && <i className="rd-frame-lock">⌑</i>}</div>
              <div className="rd-frame-card-copy"><b>{frame.name}</b><span>{frame.rank}</span><p>{frame.description}</p></div>
              <div className="rd-frame-card-actions"><button type="button" className="rd-frame-view" onClick={() => setPreview(frame)}>ดูโปรไฟล์</button>{owned ? <button type="button" className="rd-frame-equip" disabled={selected} onClick={() => equip(frame)}>{selected ? 'สวมใส่อยู่' : 'สวมใส่'}</button> : <span className="rd-frame-locked-label">ปลดล็อก Tier {frame.tier + 1}</span>}</div>
            </article>
          })}</div>
          {!filtered.length && <div className="rd-frame-empty"><span>⌕</span><b>ไม่พบกรอบที่ค้นหา</b><p>ลองค้นหาด้วยชื่อ ระดับ หรือความหายากอื่น</p><button type="button" onClick={() => setSearch('')}>ล้างการค้นหา</button></div>}
        </div>
        <footer className="rd-frame-footer"><span>เลือกดูโปรไฟล์ได้ทุกกรอบ · กรอบที่ล็อกจะสวมใส่ไม่ได้จนกว่าจะปลดล็อก</span><button type="button" onClick={close}>ปิดหน้าต่าง</button></footer>
      </section>
    </div>}
    {preview && open && createPortal(<div className="rd-frame-preview-backdrop" role="presentation" style={{ position: 'fixed', inset: 0, zIndex: 2147483647, display: 'grid', placeItems: 'center', width: '100vw', height: '100dvh', boxSizing: 'border-box', padding: 12, overflowY: 'auto', background: 'rgba(2,7,17,.96)' }} onMouseDown={event => { if (event.target === event.currentTarget) setPreview(null) }}>
      <section className={'rd-frame-profile-preview ' + preview.className} style={{ position: 'relative', display: 'grid', justifyItems: 'center', alignSelf: 'center', justifySelf: 'center', width: 'min(560px, calc(100vw - 24px))', maxWidth: 560, maxHeight: 'calc(100dvh - 24px)', boxSizing: 'border-box', margin: 'auto', padding: '38px 22px 24px', overflowY: 'auto', border: '1px solid var(--frame-a)', borderRadius: 22, background: 'linear-gradient(150deg,#1d2d3e,#09121f 80%)', boxShadow: '0 25px 90px #000c', textAlign: 'center' }} role="dialog" aria-modal="true" aria-label="ตัวอย่างโปรไฟล์">
        <button type="button" className="rd-frame-preview-close" onClick={() => setPreview(null)} aria-label="ปิดตัวอย่างโปรไฟล์">× ปิด</button>
        <small>RANGERS DARK · PLAYER PROFILE</small>
        <div className="rd-frame-profile-aura" style={{ display: 'grid', placeItems: 'center', width: 'clamp(150px, 42vh, 280px)', height: 'clamp(150px, 42vh, 280px)', maxWidth: '75vw', margin: '12px auto 8px', flex: 'none', background: 'radial-gradient(circle,var(--frame-a) 0%,transparent 68%)' }}><span className={'rd-profile-frame ' + preview.className} style={{ width: 'clamp(112px, 34vh, 224px)', height: 'clamp(112px, 34vh, 224px)', filter: 'drop-shadow(0 0 24px var(--frame-a))' }}><span style={{ fontSize: 'clamp(42px, 12vh, 76px)' }}>{initial}</span></span></div>
        <h3>{playerName || 'Ranger'}</h3><span className="rd-frame-profile-rank">{preview.rank} · Lv.{level}</span>
        <b className="rd-frame-profile-title">{preview.name}</b>
        <p>{preview.description}</p>
        {tier >= preview.tier ? <button type="button" className="rd-frame-equip" disabled={active.id === preview.id} onClick={() => { equip(preview); setPreview(null) }}>{active.id === preview.id ? 'กำลังสวมใส่' : 'สวมใส่กรอบนี้'}</button> : <span className="rd-frame-profile-locked">ต้องถึง Tier {preview.tier + 1} เพื่อปลดล็อก</span>}
      </section>
    </div>, document.body)}
  </>
}
