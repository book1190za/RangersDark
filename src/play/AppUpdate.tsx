import { useCallback, useEffect, useRef, useState } from 'react'
import './app-update.css'

export default function AppUpdate() {
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null)
  const reloadingRef = useRef(false)
  const [available, setAvailable] = useState(false)
  const [applying, setApplying] = useState(false)
  const [message, setMessage] = useState('')

  const inspect = useCallback((registration: ServiceWorkerRegistration) => {
    registrationRef.current = registration
    // A waiting worker is an update even when this tab has not yet been
    // claimed by the active worker (common after a long-lived mobile session).
    if (registration.waiting && (registration.active || navigator.serviceWorker.controller)) {
      setAvailable(true)
    }
  }, [])

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    let alive = true
    let interval = 0
    let observedRegistration: ServiceWorkerRegistration | null = null
    let onUpdateFound: (() => void) | null = null

    const check = async () => {
      try {
        const registration = await navigator.serviceWorker.ready
        if (!alive) return
        inspect(registration)

        // Subscribe before checking so an update that installs quickly is not missed.
        if (observedRegistration !== registration) {
          if (observedRegistration && onUpdateFound) observedRegistration.removeEventListener('updatefound', onUpdateFound)
          observedRegistration = registration
          onUpdateFound = () => {
            const worker = registration.installing
            if (!worker) return
            const onStateChange = () => {
              if (worker.state === 'installed' && (registration.active || navigator.serviceWorker.controller)) {
                setAvailable(true)
                setMessage('')
              }
            }
            worker.addEventListener('statechange', onStateChange)
            onStateChange()
          }
          registration.addEventListener('updatefound', onUpdateFound)
        }

        await registration.update()
        if (!alive) return
        inspect(registration)
      } catch {
        // A first visit, offline session, or browser policy may prevent an update check.
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') void check()
    }
    const onControllerChange = () => {
      if (reloadingRef.current) return
      reloadingRef.current = true
      window.location.reload()
    }

    void check()
    interval = window.setInterval(() => { void check() }, 2 * 60 * 1000)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('focus', onVisibility)
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)

    return () => {
      alive = false
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('focus', onVisibility)
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
      if (observedRegistration && onUpdateFound) observedRegistration.removeEventListener('updatefound', onUpdateFound)
    }
  }, [inspect])

  const apply = async () => {
    const registration = registrationRef.current
    if (!registration) return
    setApplying(true)
    setMessage('')
    try {
      await registration.update()
      const waiting = registration.waiting
      if (!waiting) {
        setApplying(false)
        setMessage('ยังไม่พบไฟล์อัปเดตใหม่ กรุณาลองอีกครั้งเมื่อเชื่อมต่ออินเทอร์เน็ต')
        return
      }
      waiting.postMessage({ type: 'SKIP_WAITING' })
    } catch {
      setApplying(false)
      setMessage('อัปเดตไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง')
    }
  }

  if (!available) return null
  return <div className="rd-update-banner" role="alert" aria-live="polite">
    <span className="rd-update-icon" aria-hidden="true">↻</span>
    <span className="rd-update-copy">
      <b>มี RANGERS DARK เวอร์ชันใหม่</b>
      <small>อัปเดตเพื่อรับฟีเจอร์และการแก้ไขล่าสุด ข้อมูลบัญชีและความคืบหน้าไม่ถูกลบ</small>
      {message && <small role="status">{message}</small>}
    </span>
    <button type="button" onClick={() => void apply()} disabled={applying}>
      {applying ? 'กำลังอัปเดต…' : 'อัปเดตตอนนี้'}
    </button>
  </div>
}
