import { useCallback, useEffect, useState } from 'react'
import { getLang } from './i18n'
import { fmtNum, loadProfile, saveProfile } from './profile'
import { claimDailyQuest, loadDailyQuests, type DailyQuest, type DailyQuestSnapshot } from './dailyQuestApi'
import './daily-quests.css'

const labels = {
  th: { kicker: 'RANGERS DARK / DAILY MISSIONS', title: 'ภารกิจรายวัน', sub: 'ทำภารกิจให้ครบ รับเพชรและทองเข้าบัญชีได้ทันที', gems: 'เพชร', gold: 'ทอง', claim: 'รับรางวัล', claimed: 'รับแล้ว', completed: 'สำเร็จแล้ว', progress: 'ความคืบหน้า', loading: 'กำลังโหลดภารกิจ…', retry: 'โหลดใหม่', reset: 'รีเซ็ตใน', total: 'รางวัลรวมต่อวัน', error: 'ไม่สามารถโหลดภารกิจได้', back: 'กลับล็อบบี้', claimError: 'รับรางวัลไม่สำเร็จ กรุณาลองอีกครั้ง' },
  en: { kicker: 'RANGERS DARK / DAILY MISSIONS', title: 'Daily Quests', sub: 'Complete missions and claim Gems and Gold directly to your account.', gems: 'Gems', gold: 'Gold', claim: 'CLAIM REWARD', claimed: 'CLAIMED', completed: 'COMPLETED', progress: 'Progress', loading: 'Loading daily quests…', retry: 'RETRY', reset: 'Resets in', total: 'Daily reward total', error: 'Could not load daily quests', back: 'BACK TO LOBBY', claimError: 'Reward claim failed. Please try again.' }
}
const questIcon: Record<DailyQuest['id'], string> = { stage_clear: '⚔', character_summon: '✦', gear_summon: '⚒', gear_enhance: '⬆' }

function countdown(resetAt: string, now: number) {
  const seconds = Math.max(0, Math.floor((Date.parse(resetAt) - now) / 1000))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  return [hours, minutes, secs].map(n => String(n).padStart(2, '0')).join(':')
}

export default function DailyQuestsPage({ onBack }: { onBack: () => void }) {
  const lang = getLang() === 'th' ? 'th' : 'en'
  const w = labels[lang]
  const [snapshot, setSnapshot] = useState<DailyQuestSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [now, setNow] = useState(Date.now())

  const refresh = useCallback(async () => {
    setError('')
    try {
      const next = await loadDailyQuests()
      setSnapshot(next)
    } catch (e) {
      setError(e instanceof Error ? e.message : w.error)
    } finally {
      setLoading(false)
    }
  }, [w.error])

  useEffect(() => {
    void refresh()
    const timer = window.setInterval(() => { setNow(Date.now()); void refresh() }, 60_000)
    const onFocus = () => { setNow(Date.now()); void refresh() }
    window.addEventListener('focus', onFocus)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', onFocus) }
  }, [refresh])

  const onClaim = async (quest: DailyQuest) => {
    if (busyId || quest.claimed || quest.progress < quest.target) return
    setBusyId(quest.id)
    setNotice('')
    setError('')
    try {
      const result = await claimDailyQuest(quest.id)
      const currentProfile = loadProfile()
      saveProfile({ ...currentProfile, gold: Number(result.profile.gold), gem: Number(result.profile.gems) })
      await refresh()
      setNotice(result.already_claimed ? w.claimed : lang === 'th'
        ? `รับรางวัลสำเร็จ +${fmtNum(result.reward?.gems ?? quest.reward.gems)} เพชร และ +${fmtNum(result.reward?.gold ?? quest.reward.gold)} ทอง`
        : `Reward claimed: +${fmtNum(result.reward?.gems ?? quest.reward.gems)} Gems and +${fmtNum(result.reward?.gold ?? quest.reward.gold)} Gold`)
    } catch (e) {
      setError(e instanceof Error ? e.message : w.claimError)
    } finally {
      setBusyId(null)
    }
  }

  const totals = snapshot?.quests.reduce((sum, q) => ({ gems: sum.gems + q.reward.gems, gold: sum.gold + q.reward.gold }), { gems: 0, gold: 0 }) ?? { gems: 0, gold: 0 }
  const completed = snapshot?.quests.filter(q => q.progress >= q.target).length ?? 0

  return <main className="rd-daily-page">
    <button className="rd-daily-back" onClick={onBack}>← {w.back}</button>
    <header className="rd-daily-hero">
      <div><span>{w.kicker}</span><h1>{w.title}</h1><p>{w.sub}</p></div>
      <div className="rd-daily-total"><small>{w.total}</small><b>✦ {fmtNum(totals.gems)} {w.gems}</b><b>● {fmtNum(totals.gold)} {w.gold}</b></div>
    </header>
    {snapshot && <section className="rd-daily-cycle"><div><span>{snapshot.quest_date}</span><small>{w.reset} <b>{countdown(snapshot.resets_at, now)}</b></small></div><div className="rd-daily-cycle-track"><i style={{ width: (completed / Math.max(1, snapshot.quests.length) * 100) + '%' }} /></div><small>{completed}/{snapshot.quests.length} {w.completed}</small></section>}
    {notice && <p className="rd-daily-notice" role="status">{notice}</p>}
    {error && <div className="rd-daily-error" role="alert"><span>{error}</span><button onClick={() => { setLoading(true); void refresh() }}>{w.retry}</button></div>}
    {loading && !snapshot ? <p className="rd-daily-loading">{w.loading}</p> : <section className="rd-daily-grid">
      {(snapshot?.quests ?? []).map(quest => {
        const done = quest.progress >= quest.target
        const percent = Math.min(100, quest.progress / Math.max(1, quest.target) * 100)
        return <article className={'rd-daily-card' + (quest.claimed ? ' is-claimed' : done ? ' is-complete' : '')} key={quest.id}>
          <div className="rd-daily-card-top"><span className="rd-daily-icon">{questIcon[quest.id]}</span><span className="rd-daily-state">{quest.claimed ? w.claimed : done ? w.completed : w.progress}</span></div>
          <h2>{quest.title}</h2><p>{quest.description}</p>
          <div className="rd-daily-progress-label"><span>{w.progress}</span><b>{Math.min(quest.progress, quest.target)} / {quest.target}</b></div>
          <div className="rd-daily-progress"><i style={{ width: percent + '%' }} /></div>
          <div className="rd-daily-reward"><span>✦ <b>{fmtNum(quest.reward.gems)}</b> {w.gems}</span><span>● <b>{fmtNum(quest.reward.gold)}</b> {w.gold}</span></div>
          <button className="rd-daily-claim" disabled={!done || quest.claimed || busyId !== null} onClick={() => void onClaim(quest)}>
            {busyId === quest.id ? '…' : quest.claimed ? '✓ ' + w.claimed : done ? w.claim : lang === 'th' ? 'ทำภารกิจให้ครบก่อน' : 'IN PROGRESS'}
          </button>
        </article>
      })}
    </section>}
    <footer className="rd-daily-foot">RANGERS DARK · DAILY RESET 00:00 (ASIA/BANGKOK)</footer>
  </main>
}
