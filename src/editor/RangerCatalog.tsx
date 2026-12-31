import { useEffect, useMemo, useState } from 'react'

type Entry = {
  id: string
  name: { en?: string | null; th?: string | null; zh?: string | null }
  grade: number | null
  tier: string
  element: string | null
  category: string | null
  stats: { hp: number | null; atk: number | null; specialAtk: number | null }
  skills: { code: string; name: { en?: string | null; th?: string | null }; description: { en?: string | null; th?: string | null } }[]
  abilities: { code: string; name: { en?: string | null; th?: string | null } }[]
}
type ReadinessEntry = { id: string; artworkReady: boolean; animationReady: boolean; gameplayReady: boolean; gameDataReady: boolean; gameplayClassIds: string[] }
type Readiness = { generatedAt: string; sourceCount: number; assetFolders: number; gameplayClassDefinitions: number; gameplayCharacterDefinitions: number; dataReady: number; artworkReady: number; animationReady: number; gameplayReady: number; missingGameplay: number; entries: ReadinessEntry[] }
type Catalog = { importedAt: string; count: number; entries: Entry[]; note?: string }
const elementNames: Record<string, string> = { fire: 'ไฟ', water: 'น้ำ', wood: 'ไม้', light: 'แสง', dark: 'มืด' }
const displayName = (entry: Entry) => entry.name.th || entry.name.en || entry.id

export default function RangerCatalog() {
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [grade, setGrade] = useState('all')
  const [element, setElement] = useState('all')
  const [selected, setSelected] = useState<string | null>(null)
  const [readiness, setReadiness] = useState<Readiness | null>(null)
  const [status, setStatus] = useState('all')
  useEffect(() => {
    const loadCatalog = async () => {
      const response = await fetch('./ranger-catalog/index.json')
      if (!response.ok) throw new Error('ยังไม่มีข้อมูลคลัง กรุณารัน npm run catalog:sync')
      const manifest = await response.json() as Catalog & { chunks?: string[] }
      if (Array.isArray(manifest.chunks) && manifest.chunks.length) {
        const parts = await Promise.all(manifest.chunks.map(async file => {
          const part = await fetch('./ranger-catalog/' + file)
          if (!part.ok) throw new Error('โหลดข้อมูลคลังไม่ครบ: ' + file)
          const data = await part.json() as { entries?: Entry[] }
          if (!Array.isArray(data.entries)) throw new Error('รูปแบบข้อมูลคลังไม่ถูกต้อง: ' + file)
          return data.entries
        }))
        manifest.entries = parts.flat()
      }
      if (!Array.isArray(manifest.entries)) throw new Error('รูปแบบข้อมูลคลังไม่ถูกต้อง')
      setCatalog(manifest)
    }
    loadCatalog().catch(e => setError(e instanceof Error ? e.message : String(e)))
    fetch('./ranger-catalog/readiness.json').then(r => { if (!r.ok) throw new Error('missing'); return r.json() }).then(setReadiness).catch(() => {})
  }, [])
  const filtered = useMemo(() => (catalog?.entries || []).filter(entry => {
    const q = query.trim().toLowerCase()
    const match = !q || [entry.id, entry.name.en, entry.name.th, entry.name.zh].some(v => String(v || '').toLowerCase().includes(q))
    const ready = readiness?.entries.find(row => row.id === entry.id)
    const statusMatch = status === 'all' || (status === 'playable' ? ready?.gameplayReady : status === 'assets' ? ready?.artworkReady || ready?.animationReady : !ready?.gameplayReady)
    return match && statusMatch && (grade === 'all' || String(entry.grade) === grade) && (element === 'all' || entry.element === element)
  }), [catalog, readiness, query, grade, element, status])
  const active = catalog?.entries.find(entry => entry.id === selected) || null
  return <section style={{ color: '#edf2fb' }}>
    <header style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', padding: '20px 0', borderBottom: '1px solid #34445f' }}>
      <div><small style={{ color: '#e6b95b', letterSpacing: 2 }}>REFERENCE DATABASE · NOT IN GAME</small><h1>คลังตัวละคร LINE Rangers</h1>
        <p style={{ color: '#aab8cc' }}>ข้อมูลต้นฉบับแยกจากเกมหลัก ทุกตัวถูกล็อกเป็น Unreleased</p></div>
      <div style={{ padding: 16, background: '#142238', borderRadius: 12, minWidth: 130, textAlign: 'center' }}>
        <strong style={{ fontSize: 28 }}>{catalog?.count.toLocaleString() || '—'}</strong><div>ตัวละครในคลัง</div>
      </div>
    </header>
    {error && <p style={{ padding: 14, background: '#492c2c', borderRadius: 8 }}>{error}</p>}
    {catalog && <>
      {readiness && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(145px,1fr))', gap: 9, padding: '16px 0' }}>
        {[['มีข้อมูล',readiness.dataReady],['มีภาพ',readiness.artworkReady],['มี Animation',readiness.animationReady],['พร้อมเล่น',readiness.gameplayReady],['ยังขาดงาน',readiness.missingGameplay]].map(([label,value]) => <div key={String(label)} style={{ background: '#142238', border: '1px solid #34445f', borderRadius: 10, padding: 12 }}><strong style={{ fontSize: 23 }}>{Number(value).toLocaleString()}</strong><small style={{ display: 'block', color: '#aab8cc' }}>{label}</small></div>)}
      </div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', padding: '16px 0' }}>
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder="ค้นหาชื่อ / ID" style={{ flex: 1, minWidth: 180, padding: 10 }} />
        <select value={grade} onChange={e => setGrade(e.target.value)}><option value="all">ทุกระดับดาว</option>{Array.from({ length: 9 }, (_, i) => i + 1).map(n => <option key={n} value={String(n)}>{n} ดาว</option>)}</select>
        <select value={element} onChange={e => setElement(e.target.value)}><option value="all">ทุกธาตุ</option>{Object.entries(elementNames).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select value={status} onChange={e => setStatus(e.target.value)}><option value="all">ทุกสถานะ</option><option value="playable">พร้อมเล่นแล้ว</option><option value="assets">มีภาพหรือ Animation</option><option value="missing">ยังไม่พร้อมเล่น</option></select>
        <span>{filtered.length.toLocaleString()} รายการ</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(260px, 340px)', gap: 14, alignItems: 'start' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(160px,1fr))', gap: 9 }}>
          {filtered.map(entry => <button key={entry.id} onClick={() => setSelected(entry.id)} style={{ textAlign: 'left', padding: 12, borderRadius: 10, border: selected === entry.id ? '1px solid #e6b95b' : '1px solid #34445f', background: '#142238', color: '#edf2fb', cursor: 'pointer' }}>
            <small style={{ color: '#e6b95b' }}>{entry.grade ? '★'.repeat(Math.min(entry.grade, 9)) : 'ไม่ระบุ'}</small>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '6px 0' }}><img src={'./rangers/' + entry.id + '/thumb.png'} alt="" loading="lazy" onError={e => { e.currentTarget.style.display = 'none' }} style={{ width: 48, height: 48, objectFit: 'contain', background: '#0b1525', borderRadius: 8 }} /><strong>{displayName(entry)}</strong></div>
            <small>{entry.id}</small>
            <small style={{ display: 'block', marginTop: 8 }}>{elementNames[entry.element || ''] || 'ไม่ระบุธาตุ'} · {entry.category?.toUpperCase() || '—'}</small>
            <small style={{ display: 'block', color: '#e6b95b', marginTop: 8 }}>🔒 ยังไม่เปิดใช้</small>
            <small style={{ display: 'block', color: readiness?.entries.find(r => r.id === entry.id)?.gameplayReady ? '#7bdba0' : '#f0bd70', marginTop: 4 }}>{readiness?.entries.find(r => r.id === entry.id)?.gameplayReady ? '✓ พร้อมเชื่อมระบบเกม' : 'ยังขาดภาพ / Animation / Gameplay'}</small>
          </button>)}
        </div>
        <aside style={{ background: '#142238', border: '1px solid #34445f', borderRadius: 10, padding: 14 }}>
          {active ? <>
            <small style={{ color: '#e6b95b' }}>UNRELEASED CHARACTER</small><h2>{displayName(active)}</h2><small>{active.id}</small>
            <p>ระดับ: {active.grade || '—'} ดาว</p><p>ธาตุ: {elementNames[active.element || ''] || '—'}</p><p>ประเภท: {active.category?.toUpperCase() || '—'}</p>
            {readiness && (() => { const r = readiness.entries.find(x => x.id === active.id); return r ? <div style={{ border: '1px solid #34445f', borderRadius: 8, padding: 10, margin: '12px 0' }}><b>สถานะความพร้อม</b><p>ภาพ: {r.artworkReady ? '✓ ครบ' : '✕ ขาด'}</p><p>Animation: {r.animationReady ? '✓ ครบ' : '✕ ขาด'}</p><p>ข้อมูลเกม: {r.gameDataReady ? '✓ มี' : '✕ ขาด'}</p><p>Gameplay Class: {r.gameplayClassIds.length ? r.gameplayClassIds.join(', ') : 'ยังไม่ได้สร้าง'}</p><p style={{ color: '#e6b95b' }}>สถานะ: {r.gameplayReady ? 'พร้อมเล่น (แต่ยังล็อกไม่เปิดตัว)' : 'ยังไม่สมบูรณ์'}</p></div> : null })()}
            <h3>ค่าสถานะต้นฉบับ</h3><p>HP: {active.stats.hp?.toLocaleString() || '—'}</p><p>ATK: {active.stats.atk?.toLocaleString() || '—'}</p><p>Special ATK: {active.stats.specialAtk?.toLocaleString() || '—'}</p>
            <h3>สกิล</h3>{active.skills.map(s => <div key={s.code} style={{ borderTop: '1px solid #34445f', padding: '8px 0' }}><b>{s.name.th || s.name.en || s.code}</b><small style={{ display: 'block' }}>{s.code}</small><p>{s.description.th || s.description.en || 'ไม่มีคำอธิบาย'}</p></div>)}
            <h3>ความสามารถ</h3>{active.abilities.map(a => <p key={a.code}>{a.name.th || a.name.en || a.code}</p>)}
            <p style={{ color: '#e6b95b', border: '1px solid #755c2e', borderRadius: 8, padding: 10 }}>🔒 ไม่เชื่อมต่อกับทีม ตู้สุ่ม ด่าน หรือระบบต่อสู้</p>
          </> : <p style={{ color: '#9eafc7', textAlign: 'center', padding: 30 }}>เลือกตัวละครเพื่อดูรายละเอียด</p>}
        </aside>
      </div>
      <small style={{ display: 'block', color: '#93a4bc', marginTop: 16 }}>นำเข้าล่าสุด: {new Date(catalog.importedAt).toLocaleString()} · อ้างอิงข้อมูล Lerico API</small>
    </>}
  </section>
}
