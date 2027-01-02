import { ACCOUNT_RANKS } from './profile'

type Props = { currentTier: number; currentRank: string; onClose: () => void }

function FrameVisual({ tier, large = false }: { tier: number; large?: boolean }) {
  return <div className={`rd-frame-visual rd-profile-frame-tier-${tier}`} aria-hidden="true">
    <i>✦</i><b>R</b><small>RD</small>
  </div>
}

export default function ProfileFramesGallery({ currentTier, currentRank, onClose }: Props) {
  const activeTier = Math.max(0, Math.min(ACCOUNT_RANKS.length - 1, Math.floor(currentTier)))
  return <div className="rd-frame-gallery-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="rd-frame-gallery" role="dialog" aria-modal="true" aria-labelledby="rd-frame-gallery-title">
      <header className="rd-frame-gallery-head">
        <div><small>RANGERS DARK · PROFILE COLLECTION</small><h2 id="rd-frame-gallery-title">คอลเลกชันกรอบโปรไฟล์</h2><p>กรอบจะปลดล็อกตามระดับบัญชี ทุกคนสามารถดูกรอบทั้งหมดและเงื่อนไขการได้รับได้</p></div>
        <button className="rd-frame-gallery-close" type="button" onClick={onClose} aria-label="ปิด">×</button>
      </header>
      <div className="rd-frame-gallery-current">
        <FrameVisual tier={activeTier} />
        <div><small>กรอบที่ใช้งานอยู่</small><strong>{currentRank}</strong><span>กรอบเปลี่ยนอัตโนมัติตามระดับบัญชีของคุณ</span></div>
      </div>
      <div className="rd-frame-gallery-grid">
        {ACCOUNT_RANKS.map((name, tier) => {
          const owned = tier <= activeTier
          const current = tier === activeTier
          return <article className={`rd-frame-card rd-profile-frame-tier-${tier}${owned ? ' is-owned' : ' is-locked'}${current ? ' is-current' : ''}`} key={tier}>
            <FrameVisual tier={tier} />
            <span className="rd-frame-tier-label">RANK {String(tier + 1).padStart(2, '0')}</span>
            <strong>{name}</strong>
            <p>{tier === 0 ? 'ได้รับตั้งแต่เริ่มต้น' : `เลื่อนขั้นบัญชีเป็น “${name}”`}</p>
            <em>{current ? 'กำลังใช้งาน' : owned ? 'ปลดล็อกแล้ว' : 'ยังไม่ปลดล็อก'}</em>
          </article>
        })}
      </div>
    </section>
  </div>
}
