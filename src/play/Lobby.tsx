import { useEffect, useMemo, useState } from 'react'
import { groupPlayerCharacters, type RangerData } from './playerRoster'
import { accountRank, expToNext, loadProfile, saveProfile, type Profile } from './profile'
import HeroArt from './HeroArt'
import { nameOf } from './ClassSelection'
import { useLang } from './uiText'
import './player.css'
import './lobby-clean.css'

const SHOWCASE_KEY = 'lr:lobby-ranger-showcase:v1'
function readShowcase(): string[] { try { const value = JSON.parse(localStorage.getItem(SHOWCASE_KEY) ?? '[]'); return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string').slice(0, 3) : [] } catch { return [] } }

export default function Lobby({ data, onBattle, onCharacters, onTeam, onGuild, onPatchNotes, onDailyQuests, onTower }: { data: RangerData[]; onBattle: () => void; onCharacters: () => void; onTeam: () => void; onGuild: () => void; onPatchNotes: () => void; onDailyQuests: () => void; onTower: () => void }) {
  useLang()
  const groups = groupPlayerCharacters(data)
  const [showcaseIds, setShowcaseIds] = useState<string[]>(readShowcase)
  const showcase = useMemo(() => {
    const seen = new Set<string>()
    return showcaseIds.flatMap(id => { const row = data.find(item => item.gameplayCharacter.id === id); if (!row || seen.has(row.gameplayCharacter.id)) return []; seen.add(row.gameplayCharacter.id); return [row] }).slice(0, 3)
  }, [data, showcaseIds])
  const hero = showcase[0] ?? data[0]
  useEffect(() => { const valid = showcaseIds.filter(id => data.some(row => row.gameplayCharacter.id === id)).slice(0, 3); if (valid.length !== showcaseIds.length) setShowcaseIds(valid); try { localStorage.setItem(SHOWCASE_KEY, JSON.stringify(valid)) } catch { /* optional local cache */ } }, [data, showcaseIds])
  const chooseShowcase = (slot: number, id: string) => setShowcaseIds(current => { const next = [...current]; while (next.length <= slot) next.push(''); if (id && next.some((value, index) => index !== slot && value === id)) return current; next[slot] = id; return next.filter(Boolean).slice(0, 3) })
  const [profile, setProfile] = useState<Profile>(() => loadProfile())
  useEffect(() => {
    const refresh = () => { const next = loadProfile(); saveProfile(next); setProfile(next) }
    refresh()
    const timer = window.setInterval(refresh, 1500)
    return () => window.clearInterval(timer)
  }, [])
  const expNeed = expToNext(profile.level)
  const rank = accountRank(profile.accountTier)
  const expPercent = Math.min(100, profile.exp / expNeed * 100)
  const energyEta = profile.energy >= profile.energyMax ? 'เต็มแล้ว' : (() => {
    const ms = Math.max(0, 10 * 60 * 1000 - ((Date.now() - profile.energyUpdatedAt) % (10 * 60 * 1000)))
    return 'ฟื้นฟูอีก ' + String(Math.floor(ms / 60000)).padStart(2, '0') + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0')
  })()
  return <main className="rd-lobby-clean">
    <section className="rd-clean-hero">
      <div className="rd-clean-copy">
        <span className="rd-clean-kicker"><i /> RANGERS DARK <b>TACTICAL RPG</b></span>
        <h1>สร้างทีมของคุณ<br /><em>แล้วออกสู่สนามรบ</em></h1>
        <p>สะสมเรนเจอร์ วางกลยุทธ์ และร่วมมือกับกิลเพื่อพิชิตบอสประจำสัปดาห์</p>
        <div className="rd-clean-actions"><button className="rd-clean-primary" onClick={onBattle}>⚔ เริ่มผจญภัย</button><button className="rd-clean-secondary" onClick={onTeam}>จัดทีมเรนเจอร์</button><a className="rd-clean-facebook" href="https://www.facebook.com/share/g/1CcWfnBPFL/?mibextid=wwXIfr" target="_blank" rel="noopener noreferrer" aria-label="เปิดกลุ่ม Facebook RANGERS DARK ในแท็บใหม่"><span aria-hidden="true">f</span> กลุ่ม Facebook</a></div>
        <div className="rd-clean-feature"><span>✦</span><div><b>{hero ? nameOf(hero) : 'RANGER'}</b><small>เรนเจอร์แนะนำ · พร้อมลงสนาม</small></div></div>
      </div>
      <div className="rd-clean-portrait"><div className="rd-clean-ring" />{hero && <HeroArt id={hero.item.id} config={hero.config} />}<span>YOUR RANGER SHOWCASE</span></div>
    </section>

    <section className="rd-showcase-panel" aria-label="เรนเจอร์แสดงในล็อบบี้">
      <div className="rd-showcase-heading"><div><small>MY LOBBY DISPLAY</small><h2>เรนเจอร์ของฉัน</h2><p>เลือกเรนเจอร์ที่คุณเป็นเจ้าของได้สูงสุด 3 ตัว เพื่อแสดงในล็อบบี้</p></div><span>{showcase.length} / 3</span></div>
      <div className="rd-showcase-grid">{[0,1,2].map(slot => { const row = showcase[slot]; const used = new Set(showcase.filter(Boolean).map(item => item.gameplayCharacter.id)); return <article className={'rd-showcase-slot' + (row ? ' is-filled' : '')} key={slot}>
        {row ? <><div className="rd-showcase-art"><HeroArt id={row.item.id} config={row.config} /></div><strong>{nameOf(row)}</strong></> : <><span className="rd-showcase-empty">＋</span><strong>ช่องว่าง {slot + 1}</strong></>}
        <label htmlFor={'rd-showcase-' + slot}>เลือกเรนเจอร์</label><select id={'rd-showcase-' + slot} value={row?.gameplayCharacter.id ?? ''} onChange={event => chooseShowcase(slot, event.target.value)}><option value="">ไม่แสดง</option>{groups.filter(group => !used.has(group.character.id) || group.character.id === row?.gameplayCharacter.id).map(group => <option key={group.character.id} value={group.character.id}>{group.character.names?.th || group.character.names?.en || group.character.id}</option>)}</select>
      </article> })}</div>
      <small className="rd-showcase-save-hint">บันทึกการเลือกอัตโนมัติในอุปกรณ์นี้ · แสดงเฉพาะเรนเจอร์ที่บัญชีมีสิทธิ์ครอบครอง</small>
    </section>

    <section className="rd-community-games" aria-label="เลือกเล่นเกม LINE Rangers">
      <div className="rd-community-games-head"><div><small>COMMUNITY GAMES</small><h2>เลือกเกม LINE Rangers</h2><p>เลือกเซิร์ฟเวอร์ที่ต้องการ แล้วเปิดเล่นได้ทันที</p></div><span>2 GAMES</span></div>
      <div className="rd-community-games-grid">
        <article className="rd-community-game rd-evolution">
          <div className="rd-community-game-mark">EVOLUTION</div>
          <small>COMMUNITY SERVER</small><h3>Rangers Evolution</h3>
          <p>เซิร์ฟเวอร์ชุมชน LINE Rangers · เวอร์ชันเบต้า</p>
          <a href="https://rangers.arswordlab.com/" target="_blank" rel="noopener noreferrer">เปิด Rangers Evolution <span aria-hidden="true">↗</span></a>
        </article>
        <article className="rd-community-game rd-origin">
          <div className="rd-community-game-mark">ORIGIN</div>
          <small>COMMUNITY SERVER</small><h3>Rangers Origin</h3>
          <p>เปิดเว็บไซต์ Rangers Origin เพื่อเข้าเล่น</p>
          <a href="https://rangers-origin.online/" target="_blank" rel="noopener noreferrer">เปิด Rangers Origin <span aria-hidden="true">↗</span></a>
        </article>
      </div>
      <p className="rd-community-games-note">เกมทั้งสองเปิดจากเว็บไซต์ผู้ให้บริการโดยตรง การเข้าสู่ระบบและข้อมูลเกมแยกจากบัญชี RANGERS DARK</p>
    </section>

    <section className="rd-clean-account">
      <div className="rd-clean-account-title"><div className="rd-clean-rank"><span>RANK</span><b>{rank.index + 1}</b></div><div><small>ระดับบัญชี</small><strong>{rank.name} · Lv.{profile.level}</strong></div></div>
      <div className="rd-clean-exp"><div><span>ประสบการณ์</span><b>{profile.exp.toLocaleString('en-US')} / {expNeed.toLocaleString('en-US')}</b></div><i><b style={{ width: expPercent + '%' }} /></i></div>
      <div className="rd-clean-resources"><div><span className="rd-resource-icon">✦</span><span><b>{profile.gem.toLocaleString('en-US')}</b><small>เพชร</small></span></div><div><span className="rd-resource-icon">◈</span><span><b>{profile.gold.toLocaleString('en-US')}</b><small>ทอง</small></span></div><div><span className="rd-resource-icon">♧</span><span><b>{profile.energy}/{profile.energyMax}</b><small>ขนนก · {energyEta}</small></span></div></div>
    </section>

    <section className="rd-clean-section">
      <div className="rd-clean-section-head"><div><small>GAME MODES</small><h2>เลือกสิ่งที่ต้องการทำ</h2></div><span>{groups.length} เรนเจอร์ที่มี</span></div>
      <div className="rd-clean-mode-grid">
        <button className="rd-clean-mode mode-stage" onClick={onBattle}><span className="rd-clean-art"><img src="/ui/allEnemy.png" alt="" loading="lazy" decoding="async" /></span><span>01 · ADVENTURE</span><b>ด่านผจญภัย</b><small>ผ่านด่าน เก็บของ และปลดล็อกเนื้อเรื่อง</small><i>↗</i></button>
        <button className="rd-clean-mode mode-collection" onClick={onCharacters}><span className="rd-clean-art"><img src={hero ? `/rangers/${hero.item.id}/thumb.png` : "/ui/Str.png"} alt="" loading="lazy" decoding="async" /></span><span>02 · COLLECTION</span><b>คลังเรนเจอร์</b><small>ดูตัวละคร สกิล ธาตุ และรายละเอียด</small><i>↗</i></button>
        <button className="rd-clean-mode mode-team" onClick={onTeam}><span className="rd-clean-art"><img src="/ui/VS.png" alt="" loading="lazy" decoding="async" /></span><span>03 · FORMATION</span><b>จัดทีมต่อสู้</b><small>จัดตำแหน่งและเตรียมทีมให้พร้อม</small><i>↗</i></button>
        <button className="rd-clean-mode mode-guild" onClick={onGuild}><span className="rd-clean-art"><img src="/stage/area2-btn-boss-on.png" alt="" loading="lazy" decoding="async" /></span><span>04 · COMMUNITY</span><b>กิล & กิลเรด</b><small>รวมพลังสมาชิก ปราบบอส และชิงอันดับ</small><i>↗</i></button>
        <button className="rd-clean-mode mode-patch" onClick={onPatchNotes}><span className="rd-clean-art"><img src="/ui/setting.png" alt="" loading="lazy" decoding="async" /></span><span>05 · GAME NEWS</span><b>แพทโน๊ต</b><small>อ่านข่าวอัปเดตและรายการแก้ไขล่าสุด</small><i>↗</i></button>
        <button className="rd-clean-mode mode-quests" onClick={onDailyQuests}><span className="rd-clean-art"><img src="/ui/mineral.png" alt="" loading="lazy" decoding="async" /></span><span>06 · DAILY REWARDS</span><b>เควสรายวัน</b><small>ทำภารกิจ รับเพชรและทอง รีเซ็ตทุกเที่ยงคืน</small><i>↗</i></button>
        <button className="rd-clean-mode mode-tower" onClick={onTower}><span className="rd-clean-art"><img src="/stage/area2-btn-boss-on.png" alt="" loading="lazy" decoding="async" /></span><span>07 · PERMANENT TOWER</span><b>หอคอย 100 ชั้น</b><small>พิชิตบอส รับรางวัลครั้งแรก ความคืบหน้าไม่รีเซ็ต</small><i>↗</i></button>
      </div>
    </section>
    <footer className="rd-clean-footer"><span>RANGERS DARK</span><small>PLAY TOGETHER · RISE TOGETHER</small><span>{data.length} playable classes</span></footer>
  </main>
}
