import { useEffect, useState } from 'react'
import './app-update.css'

export default function AppUpdate() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null)
  const [available, setAvailable] = useState(false)
  const [applying, setApplying] = useState(false)

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    let alive = true
    let timer = 0
    const check = async () => {
      try {
        const reg = await navigator.serviceWorker.ready
        if (!alive) return
        setRegistration(reg)
        if (reg.waiting && navigator.serviceWorker.controller) setAvailable(true)
        const onUpdateFound = () => {
          const worker = reg.installing
          worker?.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) setAvailable(true)
          })
        }
        reg.addEventListener('updatefound', onUpdateFound, { once: true })
        await reg.update()
        if (reg.waiting && navigator.serviceWorker.controller) setAvailable(true)
      } catch { /* offline or service worker unavailable */ }
    }
    void check()
    timer = window.setInterval(() => { void check() }, 90000)
    const onController = () => {
      if (alive && applying) window.location.reload()
    }
    navigator.serviceWorker.addEventListener('controllerchange', onController)
    return () => {
      alive = false
      window.clearInterval(timer)
      navigator.serviceWorker.removeEventListener('controllerchange', onController)
    }
  }, [applying])

  const apply = () => {
    if (!registration?.waiting) {
      void registration?.update().then(() => {
        if (registration.waiting) setAvailable(true)
      }).catch(() => undefined)
      return
    }
    setApplying(true)
    registration.waiting.postMessage({ type: 'SKIP_WAITING' })
  }

  if (!available) return null
  return <div className="rd-update-banner" role="status">
    <span className="rd-update-icon">↻</span>
    <span className="rd-update-copy"><b>มี RANGERS DARK เวอร์ชันใหม่</b><small>อัปเดตเพื่อรับฟีเจอร์และการแก้ไขล่าสุด</small></span>
    <button type="button" onClick={apply} disabled={applying}>{applying ? 'กำลังอัปเดต…' : 'อัปเดตตอนนี้'}</button>
  </div>
}
