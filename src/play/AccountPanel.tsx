import { useEffect, useRef, useState } from 'react'
import { accountConfigured, completeAuthRedirect, sendPasswordReset, signIn, signOut, signUp, syncPlayerSave, updatePassword, verifySession, type AccountSession } from './account'
import './account.css'

type Mode = 'login' | 'register' | 'reset' | 'update'

export default function AccountPanel({ required = false, onSessionChange }: { required?: boolean; onSessionChange?: (authenticated: boolean) => void }) {
  const [session, setSession] = useState<AccountSession | null>(null)
  const [open, setOpen] = useState(required)
  const [mode, setMode] = useState<Mode>(required ? 'register' : 'login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const syncTimer = useRef<number | null>(null)

  useEffect(() => {
    let alive = true
    void (async () => {
      const result = await completeAuthRedirect()
      if (result.session) {
        try {
          const sync = await syncPlayerSave('login')
          if (sync === 'restored' && sessionStorage.getItem('rd:cloud-restore-reload') !== '1') {
            sessionStorage.setItem('rd:cloud-restore-reload', '1')
            window.location.reload()
            return
          }
          sessionStorage.removeItem('rd:cloud-restore-reload')
        } catch (err) { console.warn('Initial cloud save restore failed:', err) }
      }
      if (alive) { setSession(result.session); onSessionChange?.(!!result.session); if (result.recovery) { setMode('update'); setOpen(true) } }
    })()
    const refresh = window.setInterval(() => { void verifySession().then(next => { if (alive) { setSession(next); onSessionChange?.(!!next) } }) }, 60_000)
    return () => { alive = false; window.clearInterval(refresh); if (syncTimer.current) window.clearInterval(syncTimer.current) }
  }, [onSessionChange])

  useEffect(() => {
    if (!session) {
      if (syncTimer.current) window.clearInterval(syncTimer.current)
      syncTimer.current = null
      return
    }
    let previous = ''
    syncTimer.current = window.setInterval(() => {
      const signature = Object.keys(localStorage).filter(k => k !== 'rd:supabase-session' && !k.startsWith('sb-')).sort().map(k => `${k}:${localStorage.getItem(k)}`).join('|')
      if (!signature || signature === previous) return
      previous = signature
      void syncPlayerSave('push').catch(err => console.warn('Cloud save sync failed:', err))
    }, 5000)
    return () => { if (syncTimer.current) window.clearInterval(syncTimer.current); syncTimer.current = null }
  }, [session?.user.id])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true); setError(''); setMessage('')
    try {
      if (mode === 'reset') {
        await sendPasswordReset(email.trim())
        setMessage('ส่งลิงก์ตั้งรหัสผ่านใหม่ไปยังอีเมลแล้ว กรุณาตรวจกล่องจดหมาย')
      } else if (mode === 'update') {
        await updatePassword(password)
        setPassword('')
        setMode('login')
        setMessage('เปลี่ยนรหัสผ่านสำเร็จแล้ว กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่')
      } else if (mode === 'register') {
        const result = await signUp(email.trim(), password)
        if (result.session) {
          const sync = await syncPlayerSave('login')
          if (sync === 'restored') { sessionStorage.setItem('rd:cloud-restore-reload', '1'); window.location.reload(); return }
          setSession(result.session)
          onSessionChange?.(true)
          setMessage('สมัครสำเร็จ · บันทึกข้อมูลเกมขึ้นคลาวด์แล้ว')
        } else {
          setMessage('สมัครสำเร็จแล้ว กรุณายืนยันอีเมลก่อนเข้าสู่ระบบ')
          setMode('login')
        }
      } else {
        const next = await signIn(email.trim(), password)
        const sync = await syncPlayerSave('login')
        if (sync === 'restored') { sessionStorage.setItem('rd:cloud-restore-reload', '1'); window.location.reload(); return }
        setSession(next)
        onSessionChange?.(true)
        setMessage('เข้าสู่ระบบสำเร็จ · บันทึกข้อมูลเกมขึ้นคลาวด์แล้ว')
      }
      setPassword('')
    } catch (err) { setError(err instanceof Error ? err.message : 'ดำเนินการไม่สำเร็จ') }
    finally { setBusy(false) }
  }

  const logout = async () => {
    setBusy(true); setError('')
    try { await signOut(); setSession(null); onSessionChange?.(false); setMessage('ออกจากระบบแล้ว') }
    catch (err) { setError(err instanceof Error ? err.message : 'ออกจากระบบไม่สำเร็จ') }
    finally { setBusy(false) }
  }

  return <>
    {!required && <button className="rd-account-button" type="button" onClick={() => { setOpen(true); setError(''); setMessage('') }}>
      <span className="rd-account-avatar">{session ? (session.user.email?.[0] ?? 'R').toUpperCase() : '♙'}</span>
      <span>{session ? 'บัญชีสมาชิก' : 'สมาชิก / เข้าสู่ระบบ'}</span>
    </button>}
    {open && <div className="rd-account-backdrop" role="presentation" onMouseDown={e => { if (!required && e.target === e.currentTarget) setOpen(false) }}>
      <section className="rd-account-dialog" role="dialog" aria-modal="true" aria-labelledby="rd-account-title">
        {!required && <button className="rd-account-close" type="button" onClick={() => setOpen(false)} aria-label="ปิด">×</button>}
        <div className="rd-account-kicker">RANGERS DARK · PLAYER ACCOUNT</div>
        <h2 id="rd-account-title">{mode === 'update' || mode === 'reset' ? 'ตั้งรหัสผ่านใหม่' : session ? 'บัญชีสมาชิก' : mode === 'register' ? 'สมัครสมาชิก' : 'เข้าสู่ระบบ'}</h2>
        {!accountConfigured ? <div className="rd-account-warning"><b>ยังไม่เปิดใช้งานระบบสมาชิก</b><p>ต้องตั้งค่า Supabase URL และ Anon Key ใน GitHub Actions ก่อน ระบบจะเปิดให้สมัครสมาชิกได้</p></div>
          : session && mode !== 'update' ? <div className="rd-account-signed">
            <div className="rd-account-avatar large">{(session.user.email?.[0] ?? 'R').toUpperCase()}</div>
            <strong>{session.user.email ?? 'RangersDark Member'}</strong>
            <span>เชื่อมต่อบัญชีและบันทึกเกมบนคลาวด์แล้ว</span>
            {message && <p className="rd-account-message">{message}</p>}
            {error && <p className="rd-account-error">{error}</p>}
            <button className="rd-account-submit" type="button" disabled={busy} onClick={() => void logout()}>{busy ? 'กำลังดำเนินการ…' : 'ออกจากระบบ'}</button>
          </div> : <form onSubmit={submit}>
            {mode !== 'update' && <label>อีเมล<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" /></label>}
            {mode !== 'reset' && <label>{mode === 'update' ? 'รหัสผ่านใหม่' : 'รหัสผ่าน'}<input type="password" autoComplete={mode === 'register' || mode === 'update' ? 'new-password' : 'current-password'} minLength={8} required value={password} onChange={e => setPassword(e.target.value)} placeholder="อย่างน้อย 8 ตัวอักษร" /></label>}
            {message && <p className="rd-account-message">{message}</p>}
            {error && <p className="rd-account-error">{error}</p>}
            <button className="rd-account-submit" type="submit" disabled={busy}>{busy ? 'กำลังดำเนินการ…' : mode === 'register' ? 'สร้างบัญชีสมาชิก' : mode === 'reset' ? 'ส่งลิงก์ตั้งรหัสผ่าน' : mode === 'update' ? 'บันทึกรหัสผ่านใหม่' : 'เข้าสู่ระบบ'}</button>
            <div className="rd-account-links">
              {mode !== 'login' && mode !== 'update' && <button type="button" onClick={() => { setMode('login'); setMessage(''); setError('') }}>กลับไปเข้าสู่ระบบ</button>}
              {mode === 'login' && <><button type="button" onClick={() => { setMode('register'); setMessage(''); setError('') }}>สมัครสมาชิกใหม่</button><button type="button" onClick={() => { setMode('reset'); setMessage(''); setError('') }}>ลืมรหัสผ่าน?</button></>}
            </div>
          </form>}
        <p className="rd-account-foot">ข้อมูลบัญชีถูกจัดเก็บอย่างปลอดภัยผ่าน Supabase Authentication</p>
      </section>
    </div>}
  </>
}
