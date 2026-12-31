import { useEffect, useState } from 'react'
import { groupPlayerCharacters, type RangerData } from './playerRoster'
import { accountRank, expToNext, loadProfile, saveProfile, type Profile } from './profile'
import HeroArt from './HeroArt'
import { nameOf } from './ClassSelection'
import { ui, useLang } from './uiText'
import './player.css'

export default function Lobby({ data, onBattle, onCharacters, onTeam }: { data: RangerData[]; onBattle: () => void; onCharacters: () => void; onTeam: () => void }) {
  useLang()
  const groups = groupPlayerCharacters(data)
  const hero = data[0]
  const [profile, setProfile] = useState<Profile>(() => loadProfile())
  useEffect(() => {
    const refresh = () => { const next = loadProfile(); saveProfile(next); setProfile(next) }
    refresh()
    const timer = window.setInterval(refresh, 1000)
    return () => window.clearInterval(timer)
  }, [])
  const expNeed = expToNext(profile.level)
  const rank = accountRank(profile.accountTier)
  const nextRank = accountRank(profile.accountTier + 1)
  const expPercent = Math.min(100, profile.exp / expNeed * 100)
  const energyEta = profile.energy >= profile.energyMax ? 'เต็มแล้ว' : (() => { const ms = Math.max(0, 10 * 60 * 1000 - ((Date.now() - profile.energyUpdatedAt) % (10 * 60 * 1000))); return `เติมอีก 1 ขนนกใน ${String(Math.floor(ms / 60000)).padStart(2,'0')}:${String(Math.floor(ms / 1000) % 60).padStart(2,'0')}` })()
  return <main className="rd-home">
    <section className="rd-hero">
      <div className="rd-hero-copy">
        <div className="rd-kicker"><i /> NEW YEAR FESTIVAL <span>2027 CELEBRATION</span></div>
        <h1>WELCOME<br /><em>NEW YEAR.</em></h1>
        <p>{ui('lobbyIntro')}</p>
        <div className="rd-hero-actions">
          <button className="rd-cta" disabled={!data.length} onClick={onBattle}><span>▶</span> ENTER THE BATTLE</button>
          <button className="rd-ghost" disabled={!data.length} onClick={onTeam}>BUILD YOUR SQUAD <span>↗</span></button>
        </div>
        <div className="rd-season-note"><b>RANGERS DARK</b><span>NEW YEAR · SPECIAL CELEBRATION</span></div>
      </div>
      <div className="rd-hero-art">
        <div className="rd-sigil"><span>RD</span></div>
        <div className="rd-orbit rd-orbit-one" /><div className="rd-orbit rd-orbit-two" />
        {hero && <HeroArt id={hero.item.id} config={hero.config} />}
        <div className="rd-character-label"><small>FEATURED RANGER</small><strong>{hero ? nameOf(hero) : "RANGER"}</strong><span>◆ ◆ ◆ ◆ ◆</span></div>
      </div>
      <div className="rd-hero-index">01 <span>/ 04</span></div>
    </section>
    <section className={`rd-account-panel rd-rank-tier-${Math.min(rank.index, 9)}`}><div className="rd-account-rank-frame"><div className="rd-rank-emblem"><span>✦</span><b>{rank.index + 1}</b></div><div className="rd-rank-name"><small>ACCOUNT RANK</small><strong>{rank.name}</strong><span>ขั้น {rank.index + 1} · {profile.level}/100</span></div><div className="rd-rank-level"><small>ACCOUNT LEVEL</small><strong>Lv. {profile.level}</strong><span>ต่อไป: {nextRank.name}</span></div></div><div className="rd-account-head"><div><small>LEVEL EXP</small><strong>{profile.exp.toLocaleString('en-US')} / {expNeed.toLocaleString('en-US')}</strong></div><div className="rd-account-exp"><span>{Math.floor(expPercent)}% ถึงเลเวลถัดไป</span><i><b style={{ width: `${expPercent}%` }} /></i></div></div><div className="rd-rank-reward-note">ทุก 10 เลเวล รับขนนก +5 · เลื่อนขั้นเมื่อถึง Lv.100 รับขนนก +20</div><div className="rd-account-resources"><div><img src="/items/feather.svg" alt=""/><span><b>ขนนก {profile.energy}/{profile.energyMax}</b><small>{energyEta} · ฟื้นฟู 1 ทุก 10 นาที</small></span></div><div><img src="/items/gold.svg" alt=""/><span><b>{profile.gold.toLocaleString('en-US')}</b><small>ทอง</small></span></div><div><img src="/items/gem.svg" alt=""/><span><b>{profile.gem.toLocaleString('en-US')}</b><small>เพชร</small></span></div></div></section>
    <section className="rd-dashboard">
      <div className="rd-section-head"><div><span className="rd-overline">YOUR JOURNEY BEGINS</span><h2>COMMAND CENTER</h2></div><span className="rd-online"><i /> SYSTEM ONLINE</span></div>
      <div className="rd-quick-grid">
        <button className="rd-quick rd-adventure" onClick={onBattle}><span className="rd-quick-no">01 / ADVENTURE</span><b>CHAPTERS & STAGES</b><small>Challenge the darkness. Claim your victory.</small><i>↗</i></button>
        <button className="rd-quick rd-roster" onClick={onCharacters}><span className="rd-quick-no">02 / COLLECTION</span><b>RANGER ARCHIVE</b><small>Discover every hero in your roster.</small><i>↗</i></button>
        <button className="rd-quick rd-squad" onClick={onTeam}><span className="rd-quick-no">03 / FORMATION</span><b>SQUAD BUILDER</b><small>Build a formation made for battle.</small><i>↗</i></button>
      </div>
      <div className="rd-stats">
        <div><span>RANGERS UNLOCKED</span><b>{groups.length.toString().padStart(2,'0')}</b></div>
        <div><span>AVAILABLE CLASSES</span><b>{data.length.toString().padStart(2,'0')}</b></div>
        <div><span>BATTLE MODE</span><b className="rd-mode">TURN-BASED</b></div>
        <div className="rd-quote"><span>TACTICS DEFINE THE VICTORY</span><b>Every legend starts with a choice.</b></div>
      </div>
    </section>
  </main>
}
