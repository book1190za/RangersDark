import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  attackGuildBoss, createGuild, joinGuild, leaveGuild, loadGuildSnapshot, manageGuildMember, transferGuildLeadership, disbandGuild,
  reconcileGuildRewards, type GuildSnapshot, type GuildMember,
} from './guildApi'
import './guild.css'

const fmt = (value: number) => Math.max(0, Math.floor(value || 0)).toLocaleString('en-US')
const shortId = (id: string) => id.slice(0, 6).toUpperCase()
const timeLeft = (end: string, now: number) => {
  const ms = Math.max(0, new Date(end).getTime() - now)
  const days = Math.floor(ms / 86400000)
  const hours = Math.floor(ms % 86400000 / 3600000)
  const minutes = Math.floor(ms % 3600000 / 60000)
  const seconds = Math.floor(ms % 60000 / 1000)
  return days ? days + ' วัน ' + String(hours).padStart(2, '0') + ':' + String(minutes).padStart(2, '0') : [hours, minutes, seconds].map(x => String(x).padStart(2, '0')).join(':')
}
const rewardFor = (rank: number) => rank === 1 ? 1500 : rank === 2 ? 1200 : rank === 3 ? 1000 : rank === 4 ? 800 : rank === 5 ? 700 : rank <= 10 ? 500 : 0

export default function GuildPage() {
  const [snapshot, setSnapshot] = useState<GuildSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [now, setNow] = useState(Date.now())
  const [search, setSearch] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [guildName, setGuildName] = useState('')
  const [description, setDescription] = useState('')
  const [displayName, setDisplayName] = useState('Ranger')
  const [lastDamage, setLastDamage] = useState<number | null>(null)

  const refresh = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true)
    setError('')
    try {
      const next = await loadGuildSnapshot()
      setSnapshot(next)
      await reconcileGuildRewards(next.rewards)
    } catch (err) {
      const text = err instanceof Error ? err.message : 'โหลดข้อมูลกิลไม่สำเร็จ'
      if (text === 'LOGIN_REQUIRED' || text.includes('กรุณาเข้าสู่ระบบ')) setError('กรุณาเข้าสู่ระบบผ่านปุ่มบัญชีสมาชิกด้านบนก่อนใช้งานกิล')
      else setError(text)
    } finally { if (!quiet) setLoading(false) }
  }, [])

  useEffect(() => {
    void refresh()
    const poll = window.setInterval(() => { void refresh(true) }, 20000)
    const clock = window.setInterval(() => setNow(Date.now()), 1000)
    return () => { window.clearInterval(poll); window.clearInterval(clock) }
  }, [refresh])

  const guild = snapshot?.guild ?? null
  const member = snapshot?.members.find(item => item.user_id === snapshot.session.user.id) ?? null
  const score = snapshot?.scores.find(item => item.guild_id === guild?.id)
  const remainingHp = score?.boss_hp_remaining ?? snapshot?.boss.base_hp ?? 0
  const damage = score?.damage ?? 0
  const hpPercent = snapshot?.boss.base_hp ? Math.max(0, Math.min(100, remainingHp / snapshot.boss.base_hp * 100)) : 100
  const myContribution = snapshot?.contribution
  const attempts = myContribution?.daily_date === new Date(now - 22 * 60 * 60 * 1000).toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' }) ? myContribution.daily_attempts : 0
  const rankedGuilds = useMemo(() => (snapshot?.guilds ?? []).slice().sort((a, b) => b.raid_points - a.raid_points || a.created_at.localeCompare(b.created_at)), [snapshot?.guilds])
  const guildRanks = useMemo(() => (snapshot?.scores ?? []).slice().sort((a, b) => b.damage - a.damage || a.first_attack_at.localeCompare(b.first_attack_at)), [snapshot?.scores])
  const rank = guild ? guildRanks.findIndex(item => item.guild_id === guild.id) + 1 : 0
  const filteredGuilds = rankedGuilds.filter(item => item.name.toLowerCase().includes(search.toLowerCase())).slice(0, 30)

  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true); setError(''); setMessage('')
    try { await action(); setMessage(success); await refresh(true) }
    catch (err) { setError(err instanceof Error ? err.message : 'ดำเนินการไม่สำเร็จ') }
    finally { setBusy(false) }
  }

  const create = () => run(async () => {
    await createGuild(guildName, description, displayName)
    setShowCreate(false); setGuildName(''); setDescription('')
  }, 'สร้างกิลสำเร็จแล้ว')
  const join = (id: string) => run(() => joinGuild(id, displayName), 'เข้าร่วมกิลสำเร็จแล้ว')
  const leave = () => {
    if (!window.confirm('ยืนยันออกจากกิล? คะแนนกิลเรดที่คุณทำไว้ในรอบนี้จะถูกหักออก')) return
    void run(leaveGuild, 'ออกจากกิลแล้ว')
  }
  const transfer = (target: GuildMember) => {
    if (!window.confirm('โอนตำแหน่งหัวหน้ากิลให้ ' + target.display_name + ' ? คุณจะกลายเป็นสมาชิกทั่วไป')) return
    void run(() => transferGuildLeadership(target.user_id), 'โอนตำแหน่งหัวหน้ากิลแล้ว')
  }
  const disband = () => {
    if (!window.confirm('ยืนยันยุบกิล ' + (guild?.name ?? '') + ' ? สมาชิกทุกคนจะถูกนำออก และคะแนนรอบนี้จะถูกลบ')) return
    void run(disbandGuild, 'ยุบกิลเรียบร้อยแล้ว')
  }
  const attack = async () => {
    setBusy(true); setError(''); setMessage(''); setLastDamage(null)
    try {
      const result = await attackGuildBoss()
      setLastDamage(result.damage)
      setMessage('โจมตีสำเร็จ · สร้างความเสียหาย ' + fmt(result.damage) + ' หน่วย')
      await refresh(true)
    } catch (err) { setError(err instanceof Error ? err.message : 'โจมตีบอสไม่สำเร็จ') }
    finally { setBusy(false) }
  }
  const manage = (target: GuildMember, action: 'promote' | 'demote' | 'kick') => {
    const label = action === 'promote' ? 'แต่งตั้งเป็นรองหัวหน้า' : action === 'demote' ? 'ปลดตำแหน่งรองหัวหน้า' : 'นำสมาชิกออกจากกิล'
    if (!window.confirm(label + ' · ' + target.display_name + ' ?')) return
    void run(() => manageGuildMember(target.user_id, action), 'อัปเดตสมาชิกแล้ว')
  }

  if (loading && !snapshot) return <section className="guild-page"><div className="guild-loading"><span className="guild-spinner" />กำลังโหลดระบบกิลและกิลเรด…</div></section>

  return <section className="guild-page">
    <header className="guild-heading">
      <div><span className="guild-eyebrow">RANGERS DARK · COMMUNITY</span><h1>กิล & กิลเรด</h1><p>รวมทีมเรนเจอร์ ต่อสู้บอสประจำสัปดาห์ และไต่อันดับกิลไปด้วยกัน</p></div>
      <div className="guild-cycle-pill"><i /> WEEKLY RAID <b>{snapshot ? timeLeft(snapshot.cycle.ends_at, now) : '--:--:--'}</b></div>
    </header>
    {error && <div className="guild-alert error" role="alert">{error}</div>}
    {message && <div className="guild-alert success" role="status">{message}</div>}

    {snapshot && <div className="guild-layout">
      <div className="guild-main">
        <article className="guild-boss-card">
          <div className="guild-boss-top"><div><span className="guild-eyebrow">WEEKLY GUILD RAID</span><h2>{snapshot.boss.name}</h2><p>{snapshot.boss.description}</p></div><div className="guild-boss-badge">BOSS <b>01</b></div></div>
          <div className="guild-boss-art"><div className="guild-boss-aura" /><img src={'/rangers/' + snapshot.boss.asset_variant_id + '/thumb.png'} alt={snapshot.boss.name} onError={event => { (event.currentTarget as HTMLImageElement).style.visibility = 'hidden' }} /><span>WEEKLY GUARDIAN</span></div>
          <div className="guild-boss-hp"><div><span>บอสคงเหลือ</span><b>{fmt(remainingHp)} <small>/ {fmt(snapshot.boss.base_hp)} HP</small></b></div><div className="guild-hp-track"><i style={{ width: hpPercent + '%' }} /></div><div className="guild-boss-meta"><span>ความเสียหายสะสมของกิล <b>{fmt(damage)}</b></span><span>เปลี่ยนบอสใน <b>{timeLeft(snapshot.cycle.ends_at, now)}</b></span></div></div>
          {guild ? <div className="guild-raid-actions"><div><span>สิทธิ์โจมตีวันนี้</span><strong>{Math.max(0, 3 - attempts)} <small>/ 3 ครั้ง</small></strong><small>รีเซ็ตทุกวัน เวลา 22:00 น. (เวลาไทย)</small></div><button className="guild-attack-button" disabled={busy || attempts >= 3 || remainingHp <= 0} onClick={() => void attack()}>{busy ? 'กำลังโจมตี…' : remainingHp <= 0 ? 'ปราบบอสสำเร็จ' : '⚔ โจมตีบอส'}</button></div> : <div className="guild-join-prompt">เข้าร่วมหรือสร้างกิลก่อน จึงจะร่วมโจมตีบอสประจำสัปดาห์ได้</div>}
          {lastDamage !== null && <div className="guild-last-hit">⚡ โจมตีครั้งล่าสุด <b>{fmt(lastDamage)}</b> DMG</div>}
        </article>

        <article className="guild-panel">
          <div className="guild-panel-head"><div><span className="guild-eyebrow">GLOBAL RANKING</span><h2>อันดับกิลเรด</h2></div><span className="guild-season-tag">รอบปัจจุบัน</span></div>
          <div className="guild-rank-list">
            {guildRanks.length ? guildRanks.slice(0, 10).map((item, index) => {
              const row = rankedGuilds.find(g => g.id === item.guild_id)
              return <div className={'guild-rank-row ' + (item.guild_id === guild?.id ? 'mine' : '')} key={item.guild_id}><b className={'guild-rank-no rank-' + (index + 1)}>{index + 1}</b><span className="guild-rank-emblem">✦</span><span className="guild-rank-name"><b>{row?.name ?? 'Guild ' + shortId(item.guild_id)}</b><small>{row?.member_count ?? 0} สมาชิก</small></span><strong>{fmt(item.damage)} <small>DMG</small></strong></div>
            }) : <div className="guild-empty">ยังไม่มีคะแนนในรอบนี้ เป็นกิลแรกที่เริ่มโจมตีบอสได้เลย</div>}
          </div>
        </article>

        <article className="guild-panel guild-reward-panel">
          <div className="guild-panel-head"><div><span className="guild-eyebrow">WEEKLY REWARDS</span><h2>เพชรรางวัลอันดับกิล</h2></div><span className="guild-season-tag">ผู้ร่วมโจมตีเท่านั้น</span></div>
          <div className="guild-reward-grid">{Array.from({ length: 10 }, (_, i) => <div className="guild-reward-item" key={i}><span>#{i + 1}</span><b>💎 {fmt(rewardFor(i + 1))}</b></div>)}</div>
          <p className="guild-footnote">แจกเพชรให้สมาชิกที่มีส่วนร่วมโจมตีของกิลที่ติดอันดับ 1–10 อัตโนมัติเมื่อครบ 7 วัน จากนั้นคะแนนรอบใหม่เริ่มที่ 0 และเก็บประวัติรอบเดิมไว้</p>
        </article>
      </div>

      <aside className="guild-side">
        {guild ? <article className="guild-panel guild-my-card">
          <div className="guild-panel-head"><div><span className="guild-eyebrow">YOUR GUILD</span><h2>{guild.name}</h2></div><span className="guild-rank-chip">#{rank || '—'}</span></div>
          <p>{guild.description || 'ไม่มีคำอธิบายกิล'}</p>
          <div className="guild-my-stats"><div><span>สมาชิก</span><b>{guild.member_count}/50</b></div><div><span>คะแนนกิล</span><b>{fmt(guild.raid_points)}</b></div><div><span>คะแนนส่วนตัว</span><b>{fmt(myContribution?.damage ?? 0)}</b></div></div>
          <div className="guild-member-head"><b>สมาชิกกิล</b><span>{snapshot.members.length} คน</span></div>
          <div className="guild-member-list">{snapshot.members.map(item => <div className="guild-member-row" key={item.user_id}><span className="guild-member-avatar">{item.role === 'leader' ? '♛' : item.role === 'officer' ? '✦' : '♙'}</span><span><b>{item.display_name}</b><small>{item.role === 'leader' ? 'หัวหน้ากิล' : item.role === 'officer' ? 'รองหัวหน้า' : 'สมาชิก'}</small></span>
            {member && member.role === 'leader' && item.role === 'member' && <button onClick={() => manage(item, 'promote')} disabled={busy} title="แต่งตั้งรองหัวหน้า">＋</button>}
            {member && member.role === 'leader' && item.user_id !== member.user_id && <button onClick={() => transfer(item)} disabled={busy} title="โอนตำแหน่งหัวหน้ากิล">♛</button>}
            {member && member.role === 'leader' && item.role === 'officer' && <button onClick={() => manage(item, 'demote')} disabled={busy} title="ปลดรองหัวหน้า">−</button>}
            {member && (member.role === 'leader' || member.role === 'officer') && item.role !== 'leader' && item.user_id !== member.user_id && <button className="kick" onClick={() => manage(item, 'kick')} disabled={busy} title="นำออกจากกิล">×</button>}
          </div>)}</div>
          {member?.role !== 'leader' && <button className="guild-leave" onClick={leave} disabled={busy}>ออกจากกิล</button>}
          {member?.role === 'leader' && <div className="guild-leader-actions"><small className="guild-footnote">โอนตำแหน่งหัวหน้าก่อนออกจากกิล หรือยุบกิลหากต้องการปิดถาวร</small><button className="guild-disband" onClick={disband} disabled={busy}>ยุบกิล</button></div>}
        </article> : <article className="guild-panel guild-create-card">
          <span className="guild-eyebrow">FIND YOUR ALLIES</span><h2>เริ่มต้นกิลของคุณ</h2><p>สร้างกิลใหม่ หรือค้นหากิลที่เปิดรับสมาชิก สูงสุด 50 คนต่อกิล</p>
          <label className="guild-field">ชื่อที่ใช้แสดงในกิล<input value={displayName} maxLength={24} onChange={e => setDisplayName(e.target.value)} placeholder="ชื่อผู้เล่น" /></label>
          <button className="guild-create-button" onClick={() => setShowCreate(v => !v)} disabled={busy}>{showCreate ? 'ปิดแบบฟอร์ม' : '+ สร้างกิลใหม่'}</button>
          {showCreate && <div className="guild-create-form"><label className="guild-field">ชื่อกิล (3–24 ตัวอักษร)<input value={guildName} maxLength={24} onChange={e => setGuildName(e.target.value)} placeholder="เช่น DARK LEGION" /></label><label className="guild-field">คำอธิบาย<textarea value={description} maxLength={160} onChange={e => setDescription(e.target.value)} placeholder="บอกแนวทางและเป้าหมายของกิล" /></label><button className="guild-attack-button" onClick={() => void create()} disabled={busy || guildName.trim().length < 3}>ยืนยันสร้างกิล</button></div>}
        </article>}
        {!guild && <article className="guild-panel guild-discover"><div className="guild-panel-head"><div><span className="guild-eyebrow">GUILD DIRECTORY</span><h2>ค้นหากิล</h2></div><span>{rankedGuilds.length} กิล</span></div><input className="guild-search" value={search} onChange={e => setSearch(e.target.value)} placeholder="พิมพ์ชื่อกิลที่ต้องการค้นหา" /><div className="guild-discover-list">{filteredGuilds.map(item => <div className="guild-discover-row" key={item.id}><span className="guild-discover-icon">✦</span><span><b>{item.name}</b><small>{item.member_count}/50 สมาชิก · {fmt(item.raid_points)} คะแนน</small></span><button onClick={() => void join(item.id)} disabled={busy || item.member_count >= 50}>{item.member_count >= 50 ? 'เต็ม' : 'เข้าร่วม'}</button></div>)}{!filteredGuilds.length && <div className="guild-empty">ไม่พบกิลที่ค้นหา</div>}</div></article>}
        <article className="guild-panel guild-rules"><span className="guild-eyebrow">RAID RULES</span><h2>กติกากิลเรด</h2><ul><li>บอส 1 ตัว สุ่มเปลี่ยนทุก 7 วัน</li><li>สมาชิกโจมตีได้ 3 ครั้งต่อวัน</li><li>คะแนนรวมของสมาชิกนับเป็นคะแนนกิล</li><li>อันดับ 1–10 ได้เพชรเมื่อจบรอบ</li><li>คะแนนกิลรีเซ็ตเมื่อเปลี่ยนบอส</li></ul></article>
        {snapshot.rewards.length > 0 && <article className="guild-panel"><span className="guild-eyebrow">YOUR REWARDS</span><h2>ประวัติรางวัลล่าสุด</h2>{snapshot.rewards.slice(0, 3).map(item => <div className="guild-reward-history" key={item.id}><span>อันดับ #{item.guild_rank}</span><b>💎 {fmt(item.diamonds)}</b></div>)}</article>}
      </aside>
    </div>}
  </section>
}
