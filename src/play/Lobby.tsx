import { groupPlayerCharacters, type RangerData } from './playerRoster'
import HeroArt from './HeroArt'
import { nameOf } from './ClassSelection'
import { ui, useLang } from './uiText'
import './player.css'

export default function Lobby({ data, onBattle, onCharacters, onTeam }: { data: RangerData[]; onBattle: () => void; onCharacters: () => void; onTeam: () => void }) {
  useLang()
  const groups = groupPlayerCharacters(data)
  const hero = data[0]
  const headline = ui('lobbyHeadline').split('\\n')
  return <main className="rd-home">
    <section className="rd-hero">
      <div className="rd-hero-copy">
        <div className="rd-kicker"><i /> DARKNESS IS RISING <span>SEASON 01</span></div>
        <h1>FORGE YOUR<br /><em>LEGEND.</em></h1>
        <p>{ui('lobbyIntro')}</p>
        <div className="rd-hero-actions">
          <button className="rd-cta" disabled={!data.length} onClick={onBattle}><span>▶</span> ENTER THE BATTLE</button>
          <button className="rd-ghost" disabled={!data.length} onClick={onTeam}>BUILD YOUR SQUAD <span>↗</span></button>
        </div>
        <div className="rd-season-note"><b>RANGERS DARK</b><span>TURN-BASED TACTICAL RPG</span></div>
      </div>
      <div className="rd-hero-art">
        <div className="rd-sigil"><span>RD</span></div>
        <div className="rd-orbit rd-orbit-one" /><div className="rd-orbit rd-orbit-two" />
        {hero && <HeroArt id={hero.item.id} config={hero.config} />}
        <div className="rd-character-label"><small>FEATURED RANGER</small><strong>{nameOf(hero)}</strong><span>◆ ◆ ◆ ◆ ◆</span></div>
      </div>
      <div className="rd-hero-index">01 <span>/ 04</span></div>
    </section>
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
