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
  return <main className="ep-lobby-screen">
    <section className="ep-lobby-hero">
      <div className="ep-lobby-copy">
        <span className="ep-eyebrow">RANGER EPIC · ADVENTURE HUB</span>
        <h1>{headline[0]} <em>{headline[1]}</em></h1>
        <p>{ui('lobbyIntro')}</p>
        <div className="ep-lobby-actions">
          <button className="ep-primary ep-play-cta" disabled={!data.length} onClick={onBattle}>▶ {ui('battleNow')}</button>
          <button className="ep-secondary" disabled={!data.length} onClick={onTeam}>{ui('editTeam')}</button>
          <button className="ep-secondary" disabled={!data.length} onClick={onCharacters}>{ui('navHeroes')}</button>
        </div>
        {!data.length && <p className="ep-empty">{ui('lobbyNoCharacters')}</p>}
      </div>
      {hero && <div className="ep-lobby-feature">
        <div className="ep-lobby-aura" />
        <HeroArt id={hero.item.id} config={hero.config} />
        <div className="ep-hero-caption"><span>FEATURED RANGER</span><strong>{nameOf(hero)}</strong></div>
      </div>}
    </section>
    <section className="ep-lobby-dock" aria-label="Game overview">
      <div className="ep-lobby-stat"><span>UNLOCKED HEROES</span><strong>{groups.length}</strong></div>
      <div className="ep-lobby-stat"><span>AVAILABLE CLASSES</span><strong>{data.length}</strong></div>
      <button className="ep-lobby-tile" onClick={onBattle}><b>01</b><strong>ADVENTURE</strong><span>Choose a stage and begin your journey</span></button>
      <button className="ep-lobby-tile" onClick={onTeam}><b>02</b><strong>TEAM FORMATION</strong><span>Build your battle formation</span></button>
      <button className="ep-lobby-tile" onClick={onCharacters}><b>03</b><strong>HERO COLLECTION</strong><span>View your available Rangers</span></button>
    </section>
  </main>
}
