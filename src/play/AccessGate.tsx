import { useCallback, useEffect, useState } from 'react'
import PlayMode from './PlayMode'
import AccountPanel from './AccountPanel'
import AppUpdate from './AppUpdate'
import { accountConfigured, verifySession } from './account'
import './access-gate.css'

type AccessState = 'checking' | 'signed-out' | 'signed-in'

/** No game route is mounted until a real Supabase account session is verified. */
export default function AccessGate() {
  const [access, setAccess] = useState<AccessState>(accountConfigured ? 'checking' : 'signed-out')

  useEffect(() => {
    let active = true
    void verifySession().then(session => {
      if (active) setAccess(session ? 'signed-in' : 'signed-out')
    }).catch(() => {
      if (active) setAccess('signed-out')
    })
    return () => { active = false }
  }, [])

  const onSessionChange = useCallback((authenticated: boolean) => {
    setAccess(authenticated ? 'signed-in' : 'signed-out')
  }, [])

  return <>
    <AppUpdate />
    {access === 'signed-in' ? <PlayMode onSessionChange={onSessionChange} /> : <main className="rd-access-gate">
    <div className="rd-access-gate__inner">
      <div className="rd-access-gate__brand">RANGERS <span>DARK</span></div>
      <div className="rd-access-gate__eyebrow">PLAYER ACCOUNT REQUIRED</div>
      <p className="rd-access-gate__copy">กรุณาสมัครสมาชิกหรือเข้าสู่ระบบก่อนเข้าเล่นเกม ข้อมูลตัวละคร ความคืบหน้า และทรัพยากรจะผูกกับบัญชีของคุณ</p>
      {access === 'checking'
        ? <div className="rd-access-gate__loading"><div className="rd-access-gate__spinner" />กำลังตรวจสอบบัญชีสมาชิก…</div>
        : <AccountPanel required onSessionChange={onSessionChange} />}
    </div>
  </main>}
  </>
}
