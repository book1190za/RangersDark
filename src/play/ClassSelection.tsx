import { useState } from 'react'
import { getLang } from './i18n'
import { ui, useLang } from './uiText'
import { useCollection } from './collection'
import { CONDITION_LABEL_ZH, EFFECT_LABEL_ZH, TRIGGER_LABEL_ZH, type GameplayEffect, type LocalizedNames } from '../lib/gameplaySchema'
import { groupPlayerCharacters, type RangerData } from './playerRoster'
import HeroArt from './HeroArt'

const PREFERENCE_KEY = 'rangerepic:classes:v1'
export const localizedName = (names: LocalizedNames, fallback: string) => names[getLang()] || names.en || names.th || names.zh || names.jp || fallback
export const nameOf = (d: RangerData) => localizedName(d.gameplayClass.names, d.playId)
export const characterNameOf = (d: RangerData) => localizedName(d.gameplayCharacter.names, d.gameplayCharacter.id)

function readChoices(): Record<string, string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(PREFERENCE_KEY) ?? '{}')
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, string> : {}
  } catch { return {} }
}
export function rememberClass(row: RangerData) {
  try { localStorage.setItem(PREFERENCE_KEY, JSON.stringify({ ...readChoices(), [row.gameplayCharacter.id]: row.playId })) } catch { /* selection still works without storage */ }
}

export function ClassSelection({ data, initialClassId, onConfirm, onBack, confirmLabel = ui('teamConfirmAdd') }: {
  data: RangerData[]; initialClassId?: string | null; onConfirm: (row: RangerData) => void; onBack: () => void; confirmLabel?: string
}) {
  useLang()
  const initial = data.find(d => d.playId === initialClassId)
  const [characterId, setCharacterId] = useState<string | null>(initial?.gameplayCharacter.id ?? null)
  const [classId, setClassId] = useState<string | null>(initial?.playId ?? null)
  const collection = useCollection()
  const groups = groupPlayerCharacters(data).filter(g => collection.ownedCharacters.includes(g.character.id))
  const group = groups.find(g => g.character.id === characterId)
  const selected = group?.classes.find(d => d.playId === classId) ?? group?.classes[0]
  const chooseCharacter = (id: string) => {
    setCharacterId(id)
    setClassId(readChoices()[id] ?? null)
  }
  return <section className="ep-selection">
    <div className="ep-page-heading">
      <button className="ep-back" onClick={() => group ? setCharacterId(null) : onBack()}>← {group ? ui('selectionBackCharacters') : ui('selectionBack')}</button>
      <span className="ep-eyebrow">{group ? '02 / CLASS' : '01 / CHARACTER'}</span>
      <h1>{group ? ui('selectionClassTitle',{name:localizedName(group.character.names, group.character.id)}) : ui('selectionCharacterTitle')}</h1>
      <p>{group ? ui('selectionClassIntro') : ui('selectionCharacterIntro')}</p>
    </div>
    {!groups.length && <p className="ep-empty">{ui('selectionNoCharacters')}</p>}
    {!group && <div className="ep-character-grid">{groups.map(g => {
      const row = g.classes.find(d => d.playId === readChoices()[g.character.id]) ?? g.classes[0]
      return <button className="ep-character-card" key={g.character.id} onClick={() => chooseCharacter(g.character.id)}>
        <span className="ep-character-art"><img src={`/rangers/${row.item.id}/thumb.png`} alt="" /></span>
        <strong>{localizedName(g.character.names, g.character.id)}</strong>
        <span>{ui('selectionClassCount',{n:String(g.classes.length)})}</span><span className="ep-card-link">{ui('selectionChooseClass')}</span>
      </button>
    })}</div>}
    {group && selected && <div className="ep-class-layout">
      <aside className="ep-class-list" aria-label={ui('selectionAvailableClasses')}>{group.classes.map(row => <button key={row.playId} className={'ep-class-option' + (row.playId === selected.playId ? ' selected' : '')} aria-pressed={row.playId === selected.playId} onClick={() => setClassId(row.playId)}>
        <img src={`/rangers/${row.item.id}/thumb.png`} alt="" /><span><strong>{nameOf(row)}</strong><small>{row.gameplayClass.role}</small></span>
      </button>)}</aside>
      <div className="ep-class-preview"><HeroArt id={selected.item.id} config={selected.config} /><h2>{nameOf(selected)}</h2><p>{authored(group.character.description) ? group.character.description : ''}</p>
        <button className="ep-primary" onClick={() => { rememberClass(selected); onConfirm(selected) }}>{confirmLabel}</button>
      </div>
      <ClassDetails row={selected} />
    </div>}
  </section>
}

const localeIndex = () => ({ en: 0, th: 1, zh: 2, jp: 3 }[getLang()])
const words = {
 targets: { single: ['1 enemy (choose target)', 'ศัตรู 1 ตัว (เลือกเป้าหมาย)', '1名敵人（玩家決定）', '敵1体（対象を選択）'], random: ['1 random enemy', 'ศัตรูสุ่ม 1 ตัว', '隨機1名敵人', 'ランダムな敵1体'], lowestHp: ['Enemy with lowest HP', 'ศัตรูที่มี HP ต่ำสุด', '體力最低的1名敵人', 'HPが最も低い敵1体'], highestHp: ['Enemy with highest HP', 'ศัตรูที่มี HP สูงสุด', '體力最高的1名敵人', 'HPが最も高い敵1体'], all: ['All enemies', 'ศัตรูทั้งหมด', '全體敵人', '敵全体'], singleAlly: ['1 ally (including self)', 'เพื่อนร่วมทีม 1 ตัว (เลือกตัวเองได้)', '一名友軍（可選自己）', '味方1体（自分も選択可）'], allAllies: ['All allies', 'เพื่อนร่วมทีมทั้งหมด', '全體友軍', '味方全体'] },
 selectors: { manual: ['Choose manually', 'เลือกเป้าหมายเอง', '手動選擇', '手動選択'], random: ['Random', 'สุ่ม', '隨機', 'ランダム'], lowestHp: ['Lowest HP first', 'เรียงจาก HP ต่ำสุด', '體力由低至高', 'HPが低い順'], highestHp: ['Highest HP first', 'เรียงจาก HP สูงสุด', '體力由高至低', 'HPが高い順'], lowestAttack: ['Lowest ATK first', 'เรียงจากพลังโจมตีต่ำสุด', '攻擊力由低至高', '攻撃力が低い順'], highestAttack: ['Highest ATK first', 'เรียงจากพลังโจมตีสูงสุด', '攻擊力由高至低', '攻撃力が高い順'] },
 effects: {
 damage:['Damage (N% ATK)','สร้างความเสียหาย (N% ของ ATK)','傷害（攻擊力 N%）','ダメージ（攻撃力 N%）'], damageOverTime:['Damage over time (N% ATK)','สร้างความเสียหายต่อเนื่อง (N% ของ ATK)','持續傷害（攻擊力 N%）','継続ダメージ（攻撃力 N%）'], poison:['Poison','พิษ','中毒','毒'], deadlyPoison:['Deadly poison','พิษร้ายแรง','劇毒','猛毒'], attackDown:['Reduce ATK','ลดพลังโจมตี','降低攻擊力','攻撃力低下'], critRateDown:['Reduce critical rate','ลดอัตราคริติคอล','降低爆擊機率','クリティカル率低下'], critDamageDown:['Reduce critical damage','ลดความเสียหายคริติคอล','降低爆擊傷害','クリティカルダメージ低下'], hitRateDown:['Reduce accuracy','ลดความแม่นยำ','降低命中率','命中率低下'], vulnerable:['Vulnerable','ทำให้ได้รับความเสียหายเพิ่ม','脆弱','被ダメージ増加'], stun:['Stun','ทำให้ชะงัก','暈眩','気絶'], silence:['Silence','ปิดผนึกสกิล','沈默','沈黙'], healingDown:['Reduce healing','ลดการฟื้นฟู','妨礙回復','回復量低下'], removeShield:['Remove shield','ทำลายโล่','解除護盾','シールド解除'], dispelBuffs:['Dispel buffs','ลบบัฟ','解除增益效果','強化効果解除'], shield:['Shield','สร้างโล่','護盾','シールド'], heal:['Restore HP','ฟื้นฟู HP','回復體力','HP回復'], attackUp:['Increase ATK','เพิ่มพลังโจมตี','提升攻擊力','攻撃力上昇'], critRateUp:['Increase critical rate','เพิ่มอัตราคริติคอล','提升爆擊機率','クリティカル率上昇'], critDamageUp:['Increase critical damage','เพิ่มความเสียหายคริติคอล','提升爆擊傷害','クリティカルダメージ上昇'], reflect:['Reflect','สะท้อนความเสียหาย','反射','反射'], taunt:['Taunt','ยั่วยุ','挑釁','挑発'], damageReduction:['Damage reduction','ลดความเสียหายที่ได้รับ','減傷','被ダメージ軽減'], cleanseDebuffs:['Remove debuffs','ลบสถานะด้านลบ','解除負面效果','弱体効果解除'], cleanseDamageOverTime:['Remove damage over time','ล้างความเสียหายต่อเนื่อง','解除持續傷害','継続ダメージ解除'], cleansePoison:['Cure poison','ล้างพิษ','解除中毒／劇毒','毒解除'], fixedDamage:['Fixed damage','ความเสียหายคงที่','固定傷害','固定ダメージ'], removeTaunt:['Remove taunt','ยกเลิกยั่วยุ','解除挑釁','挑発解除'], removeStun:['Remove stun','แก้อาการชะงัก','解除暈眩','気絶解除'], removeSilence:['Remove silence','แก้ใบ้','解除沈默','沈黙解除']
 } }
const pick = (a: string[]) => a[localeIndex()]
const targetLabel = (key: keyof typeof words.targets) => pick(words.targets[key])
const selectorLabel = (key: keyof typeof words.selectors) => pick(words.selectors[key])
const hasCjk = (s: string) => /[\u3400-\u9fff]/.test(s)
const authored = (s: string | undefined) => !!s?.trim() && (getLang() === 'zh' || !hasCjk(s))
function Effects({ effects, ability = false }: { effects: GameplayEffect[]; ability?: boolean }) {
  const scope = (key: string) => ({ self:['Self','ตัวเอง','自身','自身'], allAllies:['All allies','เพื่อนร่วมทีมทั้งหมด','我方全體','味方全体'], allEnemies:['All enemies','ศัตรูทั้งหมด','敵方全體','敵全体'], attacker:['Attacker','ผู้โจมตี','攻擊者','攻撃者'] } as Record<string,string[]>)[key]?.[localeIndex()] ?? key
  return effects.length ? <ul className="ep-effects">{effects.map((effect, i) => {
    const template = words.effects[effect.type as keyof typeof words.effects]
    const zh = EFFECT_LABEL_ZH[effect.type]
    const label = template ? pick(template).replace('N%', String(effect.value ?? 0) + '%') : (getLang() === 'zh' ? zh : effect.type)
    const value = effect.value !== undefined && !zh.includes('N%') ? ' ' + effect.value + (effect.type === 'fixedDamage' ? '' : '%') : ''
    const hits = effect.hits !== undefined ? ' · ' + effect.hits + (getLang() === 'th' ? ' ครั้ง' : getLang() === 'jp' ? ' 回' : ' Hit') : ''
    const duration = effect.duration !== undefined ? ' · ' + effect.duration + (getLang() === 'th' ? ' เทิร์น' : getLang() === 'jp' ? ' ターン' : ' Round') : ''
    return <li key={i}>{ability ? scope(effect.abilityTarget ?? 'self') + ': ' : effect.targetSide ? (getLang() === 'th' ? effect.targetSide === 'enemy' ? 'ศัตรู: ' : 'ฝ่ายเรา: ' : effect.targetSide + ': ') : ''}{label}{value}{hits}{duration}</li>
  })}</ul> : <p className="ep-muted">{ui('classNoExtraEffects')}</p>
}
function Effects({ effects, ability = false }: { effects: GameplayEffect[]; ability?: boolean }) {
  return effects.length ? <ul className="ep-effects">{effects.map((e, i) => <li key={i}>
    {ability ? `${scopes[e.abilityTarget ?? 'self']}：` : e.targetSide ? `${e.targetSide === 'enemy' ? '敵方' : '我方'}：` : ''}{EFFECT_LABEL_ZH[e.type].replace('N%', `${e.value ?? 0}%`)}
    {e.value !== undefined && !EFFECT_LABEL_ZH[e.type].includes('N%') ? ` ${e.value}${e.type === 'fixedDamage' ? '' : '%'}` : ''}
    {e.hits !== undefined ? `・${e.hits} Hit` : ''}
    {e.duration !== undefined ? (e.type === 'heal' && e.duration === 1 ? '・立即回復' : `・${e.duration} Round`) : ''}
  </li>)}</ul> : <p className="ep-muted">{ui('classNoExtraEffects')}</p>
}
export function ClassDetails({ row }: { row: RangerData }) {
  const c = row.gameplayClass
  const stats = [[ui('classHp'), c.stats.hp.toLocaleString()], [ui('classAttack'), c.stats.attack.toLocaleString()], [ui('classCritRate'), `${c.stats.critRate}%`], [ui('classCritDamage'), `${c.stats.critDamage}x`], [ui('classHitRate'), `${c.stats.hitRate}%`]]
  return <div className="ep-details">
    <section><h3>{ui('classStats')}</h3><dl className="ep-stats">{stats.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>
    <section><h3>{ui('classNormalAttack')}</h3><p>{targetLabel(c.normalAttack.target)} · {c.normalAttack.hits} {getLang() === 'th' ? 'ครั้ง' : getLang() === 'jp' ? '回' : 'Hit'}</p><p>{getLang() === 'th' ? 'โจมตีแต่ละครั้งสร้างความเสียหายพื้นฐาน ' + c.stats.attack.toLocaleString() + ' หน่วย และสะสมเกจสกิล +' + c.normalAttack.skillGaugeGain + '% ต่อการกระทำ 1 ครั้ง' : getLang() === 'jp' ? '1回ごとに基礎ダメージ ' + c.stats.attack.toLocaleString() + '。行動1回につきスキルゲージ+' + c.normalAttack.skillGaugeGain + '%。' : getLang() === 'zh' ? '每 Hit 造成 ' + c.stats.attack.toLocaleString() + ' 基礎傷害，每次行動技能條 +' + c.normalAttack.skillGaugeGain + '%。' : 'Each hit deals ' + c.stats.attack.toLocaleString() + ' base damage. Each action adds ' + c.normalAttack.skillGaugeGain + '% skill gauge.'}</p><Effects effects={c.normalAttack.effects ?? []} /></section>
    <section><h3>{ui('classNormalSupport')}</h3><p>{targetLabel(c.normalSupport.target)}</p><Effects effects={c.normalSupport.effects} /></section>
    <section><h3>{c.skill.icon && <img className="ep-effect-icon" src={c.skill.icon} alt="" />}{authored(c.skill.name) ? c.skill.name : getLang() === 'th' ? 'สกิลพิเศษ' : getLang() === 'jp' ? '特殊スキル' : getLang() === 'zh' ? '技能' : 'Special Skill'}</h3>
      {authored(c.skill.description) ? <p className="ep-authored-description">{c.skill.description}</p> : <><p>{getLang() === 'th' ? c.skill.target.side === 'enemy' ? 'ฝ่ายศัตรู' : 'ฝ่ายเรา' : c.skill.target.side === 'enemy' ? 'Enemy' : 'Ally'} {c.skill.target.count === 'all' ? (getLang() === 'th' ? 'ทั้งหมด' : 'All') : c.skill.target.count + (getLang() === 'th' ? ' ตัว' : ' targets')} · {selectorLabel(c.skill.target.selector)}</p><Effects effects={c.skill.effects} /></>}
    </section>
    <section><h3>{ui('classAbilities')}</h3>{c.abilities.length ? c.abilities.map((a, i) => <div className="ep-ability" key={a.id}>
      <h4>{a.icon && <img className="ep-effect-icon" src={a.icon} alt="" />}{authored(a.name) ? a.name : (getLang() === 'th' ? 'ความสามารถ ' : 'Ability ') + (i + 1)}</h4>
      {authored(a.description) ? <p className="ep-authored-description">{a.description}</p> : <><p>{getLang() === 'th' ? 'เงื่อนไขการทำงาน' : 'Activation'}: {a.trigger}</p>{a.conditions.map((condition, j) => <p key={j}>{condition.type} {condition.operator ?? ''} {String(condition.value)}</p>)}<Effects effects={a.effects} ability /></>}
    </div>) : <p>{ui('classNone')}</p>}</section>
  </div>
}
