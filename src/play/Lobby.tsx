import { groupPlayerCharacters, type RangerData } from './playerRoster'
import HeroArt from './HeroArt'
import { nameOf } from './ClassSelection'
import { ui, useLang } from './uiText'
import './player.css'

export default function Lobby({ data, onBattle, onCharacters, onTeam }: { data: RangerData[]; onBattle: () => void; onCharacters: () => void; onTeam: () => void }) {
  useLang()
  const groups = groupPlayerCharacters(data)
  const hero = data[0]
  const headline = ui('lobbyHeadline').split('\n')
  return <main className="ep-home">
    <section className="ep-home-copy"><span className="ep-eyebrow">RANGEREPIC / ADVENTURE BEGINS</span><h1>{headline[0]}<br /><em>{headline[1]}</em></h1><p>{ui('lobbyIntro')}</p>
      <div className="ep-home-actions"><button className="ep-primary" disabled={!data.length} onClick={onBattle}>{ui('battleNow')}</button><button className="ep-secondary" disabled={!data.length} onClick={onCharacters}>{ui('navHeroes')}</button><button className="ep-secondary" disabled={!data.length} onClick={onTeam}>{ui('editTeam')}</button></div>
      <div className="ep-roster-count"><span><strong>{groups.length}</strong> {ui('lobbyCharacterCount')}</span><span><strong>{data.length}</strong> {ui('lobbyClassCount')}</span></div>
      {!data.length && <p className="ep-empty">{ui('lobbyNoCharacters')}</p>}
    </section>
    {hero && <section className="ep-home-hero"><div className="ep-orbit" /><HeroArt id={hero.item.id} config={hero.config} /><div className="ep-hero-caption"><span>AVAILABLE CLASS</span><strong>{nameOf(hero)}</strong></div></section>}
  </main>
}
