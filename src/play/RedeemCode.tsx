import { useState } from 'react'
import { applyServerProfile } from './profile'
import { redeemPlayerCode } from './stageBattleApi'
import './redeem-code.css'

export default function RedeemCode({ onRedeemed }: { onRedeemed?: () => void }) {
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reward, setReward] = useState<{ gold: number; gems: number } | null>(null)

  const submit = async () => {
    const normalized = code.trim().toUpperCase()
    if (!normalized || busy) return
    setBusy(true)
    setError('')
    setReward(null)
    try {
      const result = await redeemPlayerCode(normalized)
      applyServerProfile(result.profile)
      setReward(result.rewards)
      setCode('')
      onRedeemed?.()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'แลกรหัสไม่สำเร็จ กรุณาลองอีกครั้ง')
    } finally {
      setBusy(false)
    }
  }

  return <>
    <button type="button" className="rd-code-trigger" onClick={() => { setOpen(true); setError(''); setReward(null) }} aria-haspopup="dialog">
      <span aria-hidden="true">🎁</span><span>แลกโค้ด</span>
    </button>
    {open && <div className="rd-code-backdrop" onClick={() => !busy && setOpen(false)}>
      <section className="rd-code-modal" role="dialog" aria-modal="true" aria-labelledby="rd-code-title" onClick={event => event.stopPropagation()}>
        <span className="rd-code-kicker">COMMANDER REWARDS</span>
        <h2 id="rd-code-title">แลกรหัสของขวัญ</h2>
        <p className="rd-code-intro">กรอกรหัสเพื่อรับของรางวัลเข้าบัญชีทันที ใช้รหัสแต่ละรายการได้ 1 ครั้งต่อบัญชี</p>
        <div className="rd-code-feature">
          <b>โค้ดเริ่มต้น</b>
          <strong>DARK2027</strong>
          <span>💎 300 เพชร <i>·</i> 🪙 30,000 ทอง</span>
          <button type="button" onClick={() => { setCode('DARK2027'); setError(''); setReward(null) }}>ใช้โค้ดนี้</button>
        </div>
        <div className="rd-code-feature rd-code-feature-secondary">
          <b>โค้ดของขวัญพิเศษ</b>
          <strong>DARKGIFT27</strong>
          <span>💎 150 เพชร <i>·</i> 🪙 15,000 ทอง</span>
          <button type="button" onClick={() => { setCode('DARKGIFT27'); setError(''); setReward(null) }}>ใช้โค้ดนี้</button>
        </div>
        {reward ? <div className="rd-code-success" role="status">
          <strong>แลกรหัสสำเร็จ!</strong>
          <span>💎 +{reward.gems.toLocaleString('en-US')} เพชร</span>
          <span>🪙 +{reward.gold.toLocaleString('en-US')} ทอง</span>
          <small>เพิ่มเข้ากระเป๋าบัญชีแล้ว</small>
        </div> : <>
          <label className="rd-code-label" htmlFor="rd-code-input">กรอกรหัสของคุณ</label>
          <input id="rd-code-input" className="rd-code-input" value={code} maxLength={32} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="เช่น DARK2027" onChange={event => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))} onKeyDown={event => { if (event.key === 'Enter') void submit() }} />
          {error && <p className="rd-code-error" role="alert">{error}</p>}
          <button className="rd-code-submit" type="button" disabled={!code.trim() || busy} onClick={() => void submit()}>{busy ? 'กำลังตรวจสอบ...' : 'ยืนยันแลกรางวัล'}</button>
        </>}
        <small className="rd-code-footnote">ระบบตรวจสอบและบันทึกรางวัลบนเซิร์ฟเวอร์ ป้องกันการกดรับซ้ำ</small>
        <button className="rd-modal-dismiss" type="button" onClick={() => setOpen(false)} disabled={busy}>ปิดหน้าต่าง</button>
      </section>
    </div>}
  </>
}
