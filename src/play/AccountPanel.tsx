import { useEffect, useState } from 'react'
import { accountConfigured, completeAuthRedirect, exportLocalPlayerSave, sendPasswordReset, signIn, signOut, signUp, updatePassword, verifySession, initializeServerProgress, validateNewPassword, signInAsGuest, linkGuestAccount, setLinkedAccountPassword, type AccountSession } from './account'
import './account.css'

type Mode = 'login' | 'register' | 'reset' | 'update' | 'link' | 'link-password'

export default function AccountPanel({ required = false, onSessionChange }: { required?: boolean; onSessionChange?: (authenticated: boolean) => void }) {
  const [session, setSession] = useState<AccountSession | null>(null)
  const [open, setOpen] = useState(required)
  const [mode, setMode] = useState<Mode>(required ? 'register' : 'login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [serverProfileStatus, setServerProfileStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [guestCountdown, setGuestCountdown] = useState('24:00:00')

  const startGuest = async () => {
    setBusy(true); setError(''); setMessage('')
    try {
      const next = await signInAsGuest()
      setSession(next); onSessionChange?.(true)
      const serverReady = await bootstrapServerProfile()
      setMessage(serverReady ? 'สร้าง Guest ID สำเร็จ · ใช้งานได้ 24 ชั่วโมง · ความคืบหน้าบันทึกบนเซิร์ฟเวอร์' : 'สร้าง Guest ID แล้ว แต่โปรไฟล์เซิร์ฟเวอร์ยังไม่พร้อม กรุณาอย่าเริ่มเล่นจนกว่าจะเชื่อมต่อสำเร็จ')
    } catch (err) { setError(err instanceof Error ? err.message : 'สร้าง Guest ID ไม่สำเร็จ') }
    finally { setBusy(false) }
  }

  useEffect(() => {
    if (!session?.user.is_anonymous || !session.user.guest_expires_at) return
    const expiry = Date.parse(session.user.guest_expires_at)
    let expiredHandled = false
    const tick = () => {
      const remaining = Math.max(0, expiry - Date.now())
      setGuestCountdown([Math.floor(remaining / 3600000), Math.floor((remaining % 3600000) / 60000), Math.floor((remaining % 60000) / 1000)].map(v => String(v).padStart(2, '0')).join(':'))
      if (remaining <= 0 && !expiredHandled) {
        expiredHandled = true
        void signOut().finally(() => { setSession(null); setServerProfileStatus('idle'); onSessionChange?.(false); setError('Guest ID หมดอายุครบ 24 ชั่วโมงแล้ว บัญชีนี้ถูกปิดการใช้งาน') })
      }
    }
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [session?.user.id, session?.user.guest_expires_at, onSessionChange])
  const bootstrapServerProfile = async (): Promise<boolean> => {
    setServerProfileStatus('loading')
    try {
      await initializeServerProgress()
      setServerProfileStatus('ready')
      return true
    } catch {
      setServerProfileStatus('error')
      return false
    }
  }

  useEffect(() => {
    let alive = true
    void (async () => {
      const result = await completeAuthRedirect()
      if (!alive) return
      setSession(result.session)
      onSessionChange?.(!!result.session)
      if (result.session) {
        setServerProfileStatus('loading')
        try {
          await initializeServerProgress()
          if (alive) setServerProfileStatus('ready')
        } catch {
          if (alive) setServerProfileStatus('error')
        }
      } else {
        setServerProfileStatus('idle')
      }
      if (result.recovery) { setMode('update'); setOpen(true) }
      if (result.emailChange && result.session && !result.session.user.is_anonymous) { setMode('link-password'); setOpen(true); setMessage('ยืนยันอีเมลแล้ว · ตั้งรหัสผ่านเพื่อให้กลับเข้าไอดีเดิมได้ทุกอุปกรณ์') }
    })()
    const refresh = window.setInterval(() => {
      void verifySession().then(next => {
        if (alive) {
          setSession(next)
          onSessionChange?.(!!next)
          if (!next) setServerProfileStatus('idle')
        }
      })
    }, 60_000)
    return () => { alive = false; window.clearInterval(refresh) }
  }, [onSessionChange])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (mode === 'register' || mode === 'update' || mode === 'link' || mode === 'link-password') {
      const passwordError = validateNewPassword(password)
      if (passwordError) { setError(passwordError); setMessage(''); return }
    }
    setBusy(true); setError(''); setMessage('')
    try {
      if (mode === 'reset') {
        await sendPasswordReset(email.trim())
        setMessage('ส่งลิงก์ตั้งรหัสผ่านใหม่ไปยังอีเมลแล้ว กรุณาตรวจกล่องจดหมาย')
      } else if (mode === 'link') {
        const result = await linkGuestAccount(email.trim(), password)
        setSession(result.session)
        setPassword('')
        if (result.confirmationRequired) {
          setMode('login')
          setMessage('ส่งอีเมลยืนยันการผูกบัญชีแล้ว กรุณากดลิงก์ในอีเมลบนอุปกรณ์นี้ จากนั้นตั้งรหัสผ่านให้เรียบร้อย · ข้อมูลเกมยังอยู่ใน Guest ID เดิม')
        } else {
          onSessionChange?.(true)
          const serverReady = await bootstrapServerProfile()
          setMode('login')
          setMessage(serverReady ? 'ผูกบัญชีสำเร็จ · ใช้ไอดีเดิมและข้อมูลเกมเดิมได้แล้ว' : 'ผูกบัญชีสำเร็จ แต่โปรไฟล์เซิร์ฟเวอร์ยังไม่พร้อม กรุณาอย่าเริ่มเล่นจนกว่าจะเชื่อมต่อสำเร็จ')
        }
      } else if (mode === 'link-password') {
        const next = await setLinkedAccountPassword(password)
        setSession(next)
        setPassword('')
        setMode('login')
        const serverReady = await bootstrapServerProfile()
        setMessage(serverReady ? 'ผูกบัญชีสำเร็จ · ไอดีเดิมและข้อมูลเกมเดิมปลอดภัยแล้ว' : 'ตั้งรหัสผ่านสำเร็จ แต่โปรไฟล์เซิร์ฟเวอร์ยังไม่พร้อม')
      } else if (mode === 'update') {
        await updatePassword(password)
        setPassword('')
        setMode('login')
        setMessage('เปลี่ยนรหัสผ่านสำเร็จแล้ว กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่')
      } else if (mode === 'register') {
        const result = await signUp(email.trim(), password)
        if (result.session) {
          setSession(result.session)
          onSessionChange?.(true)
          const serverReady = await bootstrapServerProfile()
          setMessage(serverReady
            ? 'สมัครสำเร็จ · โปรไฟล์เซิร์ฟเวอร์พร้อมใช้งาน · ความคืบหน้าหลังจากนี้บันทึกผ่านระบบเกมบนเซิร์ฟเวอร์ · เซฟเก่าในเครื่องไม่ถูกนำเข้าอัตโนมัติ'
            : 'สมัครสำเร็จ · ยังเชื่อมต่อโปรไฟล์เซิร์ฟเวอร์ไม่ได้ · กรุณาอย่าเริ่มเล่นจนกว่าจะเชื่อมต่อสำเร็จ')
        } else {
          setMessage('สมัครสำเร็จแล้ว กรุณายืนยันอีเมลก่อนเข้าสู่ระบบ')
          setMode('login')
        }
      } else {
        const next = await signIn(email.trim(), password)
        setSession(next)
        onSessionChange?.(true)
        const serverReady = await bootstrapServerProfile()
        setMessage(serverReady
          ? 'เข้าสู่ระบบสำเร็จ · โปรไฟล์เซิร์ฟเวอร์พร้อมใช้งาน · ความคืบหน้าหลังจากนี้บันทึกผ่านระบบเกมบนเซิร์ฟเวอร์ · เซฟเก่าในเครื่องไม่ถูกนำเข้าอัตโนมัติ'
          : 'เข้าสู่ระบบสำเร็จ · ยังเชื่อมต่อโปรไฟล์เซิร์ฟเวอร์ไม่ได้ · กรุณาอย่าเริ่มเล่นจนกว่าจะเชื่อมต่อสำเร็จ')
      }
      setPassword('')
    } catch (err) { setError(err instanceof Error ? err.message : 'ดำเนินการไม่สำเร็จ') }
    finally { setBusy(false) }
  }

  const logout = async () => {
    setBusy(true); setError('')
    try { await signOut(); setSession(null); setServerProfileStatus('idle'); onSessionChange?.(false); setMessage('ออกจากระบบแล้ว') }
    catch (err) { setError(err instanceof Error ? err.message : 'ออกจากระบบไม่สำเร็จ') }
    finally { setBusy(false) }
  }

  return <>
    {!required && <button className="rd-account-button" type="button" onClick={() => { setOpen(true); setError(''); setMessage('') }}>
      <span className="rd-account-avatar">{session ? (session.user.is_anonymous ? 'G' : (session.user.email?.[0] ?? 'R').toUpperCase()) : '♙'}</span>
      <span>{session ? (session.user.is_anonymous ? 'Guest ID' : 'บัญชีสมาชิก') : 'สมาชิก / เข้าสู่ระบบ'}</span>
    </button>}
    {open && <div className="rd-account-backdrop" role="presentation" onMouseDown={e => { if (!required && e.target === e.currentTarget) setOpen(false) }}>
      <section className="rd-account-dialog" role="dialog" aria-modal="true" aria-labelledby="rd-account-title">
        <div className="rd-account-kicker">RANGERS DARK · PLAYER ACCOUNT</div>
        <h2 id="rd-account-title">{mode === 'link' ? 'ผูก Guest ID เป็นบัญชีถาวร' : mode === 'link-password' ? 'ตั้งรหัสผ่านบัญชีที่ผูกแล้ว' : mode === 'update' || mode === 'reset' ? 'ตั้งรหัสผ่านใหม่' : session?.user.is_anonymous ? 'บัญชี Guest ID' : session ? 'บัญชีสมาชิก' : mode === 'register' ? 'สมัครสมาชิก' : 'เข้าสู่ระบบ'}</h2>
        {!accountConfigured ? <div className="rd-account-warning"><b>ยังไม่เปิดใช้งานระบบสมาชิก</b><p>ต้องตั้งค่า Supabase URL และ Anon Key ใน GitHub Actions ก่อน ระบบจะเปิดให้สมัครสมาชิกได้</p></div>
          : session && mode !== 'update' && mode !== 'link' && mode !== 'link-password' ? <div className="rd-account-signed">
            <div className="rd-account-avatar large">{session.user.is_anonymous ? 'G' : (session.user.email?.[0] ?? 'R').toUpperCase()}</div>
            <strong>{session.user.is_anonymous ? 'GUEST-' + session.user.id.slice(0, 8).toUpperCase() : session.user.email ?? 'RangersDark Member'}</strong>
            {session.user.is_anonymous && <div className="rd-guest-expiry"><span>เวลาคงเหลือ</span><b>{guestCountdown}</b><small>หมดอายุ {session.user.guest_expires_at ? new Date(session.user.guest_expires_at).toLocaleString('th-TH') : 'กำลังตรวจสอบ…'}</small></div>}
            <span>{serverProfileStatus === 'ready'
              ? 'บัญชีเชื่อมต่อแล้ว · ความคืบหน้าหลังจากนี้บันทึกผ่านระบบเกมบนเซิร์ฟเวอร์ · เซฟเก่าในเครื่องไม่ถูกนำเข้าอัตโนมัติ'
              : serverProfileStatus === 'loading'
                ? 'บัญชีเชื่อมต่อแล้ว · กำลังเตรียมโปรไฟล์เซิร์ฟเวอร์…'
                : serverProfileStatus === 'error'
                  ? 'บัญชีเชื่อมต่อแล้ว · โปรไฟล์เซิร์ฟเวอร์ยังไม่พร้อม · กรุณาอย่าเริ่มเล่นจนกว่าจะเชื่อมต่อสำเร็จ'
                  : 'บัญชีเชื่อมต่อแล้ว · กำลังตรวจสอบข้อมูลความคืบหน้าจากเซิร์ฟเวอร์'}</span>
            {message && <p className="rd-account-message">{message}</p>}
            {error && <p className="rd-account-error">{error}</p>}
            {session.user.is_anonymous ? <><button className="rd-account-submit" type="button" disabled={busy} onClick={() => { setMode('link'); setEmail(''); setPassword(''); setMessage('ผูกอีเมลกับ Guest ID ปัจจุบันเพื่อเก็บไอดีและข้อมูลเดิมไว้'); setError('') }}>ผูกไอดีถาวร</button><p className="rd-account-foot">Guest ID นี้ผูกกับเบราว์เซอร์เครื่องนี้ อย่าล้างข้อมูลเว็บไซต์หรือออกจากระบบก่อนผูกบัญชีให้สำเร็จ</p></> : <button className="rd-account-submit" type="button" disabled={busy} onClick={() => void logout()}>{busy ? 'กำลังดำเนินการ…' : 'ออกจากระบบ'}</button>}
          </div> : <>{!session && <button className="rd-account-guest" type="button" disabled={busy || !accountConfigured} onClick={() => void startGuest()}>{busy ? 'กำลังสร้าง Guest ID…' : 'เข้าเล่นทันทีด้วย Guest ID (24 ชั่วโมง)'}</button>}<form onSubmit={submit}>
            {mode !== 'update' && mode !== 'link-password' && <label>อีเมล<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" /></label>}
            {mode !== 'reset' && <label>{mode === 'update' || mode === 'link-password' ? 'รหัสผ่านใหม่' : 'รหัสผ่าน'}<input type="password" autoComplete={mode === 'register' || mode === 'update' || mode === 'link' || mode === 'link-password' ? 'new-password' : 'current-password'} minLength={8} required value={password} onChange={e => setPassword(e.target.value)} placeholder="8+ ตัว · พิมพ์เล็ก/ใหญ่ · ตัวเลข · สัญลักษณ์" /></label>}
            {message && <p className="rd-account-message">{message}</p>}
            {error && <p className="rd-account-error">{error}</p>}
            <button className="rd-account-submit" type="submit" disabled={busy}>{busy ? 'กำลังดำเนินการ…' : mode === 'register' ? 'สร้างบัญชีสมาชิก' : mode === 'reset' ? 'ส่งลิงก์ตั้งรหัสผ่าน' : mode === 'update' || mode === 'link-password' ? 'บันทึกรหัสผ่านใหม่' : mode === 'link' ? 'ผูกบัญชี Guest ID' : 'เข้าสู่ระบบ'}</button>
            <div className="rd-account-links">
              {mode !== 'login' && mode !== 'update' && <button type="button" onClick={() => { setMode('login'); setMessage(''); setError('') }}>กลับไปบัญชี</button>}
              {mode === 'login' && <><button type="button" onClick={() => { setMode('register'); setMessage(''); setError('') }}>สมัครสมาชิกใหม่</button><button type="button" onClick={() => { setMode('reset'); setMessage(''); setError('') }}>ลืมรหัสผ่าน?</button></>}
            </div>
          </form></>}
        <button className="rd-account-export" type="button" onClick={() => {
          try {
            const count = exportLocalPlayerSave()
            setError('')
            setMessage('ดาวน์โหลดไฟล์สำรองเซฟแล้ว (' + count + ' รายการ) · เก็บไฟล์นี้ไว้ก่อนเปลี่ยนอุปกรณ์')
          } catch (err) {
            setError(err instanceof Error ? err.message : 'สำรองเซฟไม่สำเร็จ')
          }
        }}>↓ ดาวน์โหลดไฟล์สำรองเซฟในเครื่อง</button>
        <p className="rd-account-foot">ไฟล์สำรองนี้ไม่รวมข้อมูลเข้าสู่ระบบ และไม่มีการอัปโหลดขึ้นเซิร์ฟเวอร์</p>
        {!required && <button className="rd-modal-dismiss" type="button" onClick={() => setOpen(false)}>ปิดหน้าต่าง</button>}
      </section>
    </div>}
  </>
}
