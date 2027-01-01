import { useEffect, useRef, useState } from 'react'
import { isIOS } from './screen'
import { useLang } from './uiText'
import { announceTopbarPopoverOpen, onTopbarPopoverOpen } from './topbarPopover'
import './pwa-install.css'

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
}

export default function PWAInstall() {
  const lang = useLang()
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null)
  const [standalone, setStandalone] = useState(isStandalone)
  const [showHelp, setShowHelp] = useState(false)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  useEffect(() => onTopbarPopoverOpen(id => { if (id !== 'install') setShowHelp(false) }), [])
  const ios = isIOS()
  const thai = lang === 'th'
  const english = lang === 'en'

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault()
      setPromptEvent(event as InstallPromptEvent)
    }
    const onInstalled = () => {
      setStandalone(true)
      setPromptEvent(null)
      setShowHelp(false)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    const media = window.matchMedia('(display-mode: standalone)')
    const onDisplay = () => setStandalone(isStandalone())
    media.addEventListener?.('change', onDisplay)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
      media.removeEventListener?.('change', onDisplay)
    }
  }, [])

  useEffect(() => {
    if (!showHelp) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowHelp(false)
    }
    window.addEventListener('keydown', onKeyDown)
    closeButtonRef.current?.focus()
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [showHelp])

  if (standalone) return <span className="pwa-installed" aria-label="Installed">✓ {thai ? 'ติดตั้งแล้ว' : english ? 'Installed' : 'Installed'}</span>

  const install = async () => {
    if (promptEvent) {
      await promptEvent.prompt()
      const choice = await promptEvent.userChoice
      if (choice.outcome === 'accepted') setStandalone(true)
      setPromptEvent(null)
      return
    }
    announceTopbarPopoverOpen('install')
    setShowHelp(value => !value)
  }

  const closeHelp = () => setShowHelp(false)

  return <div className="pwa-install-wrap">
    <button type="button" className="pwa-install-button" aria-expanded={showHelp} aria-haspopup="dialog" onClick={() => void install()}>
      <span aria-hidden="true">＋</span> {thai ? 'เพิ่มลงหน้าจอ' : english ? 'Install App' : 'ホーム画面に追加'}
    </button>
    {showHelp && <div className="pwa-install-overlay" role="presentation" onClick={closeHelp}>
      <section className="pwa-install-help" role="dialog" aria-modal="true" aria-labelledby="pwa-install-title" onClick={event => event.stopPropagation()}>
        <button ref={closeButtonRef} type="button" className="pwa-help-close" onClick={closeHelp} aria-label={thai ? 'ปิดหน้าต่าง' : 'Close dialog'} title={thai ? 'ปิด' : 'Close'}>×</button>
        <strong id="pwa-install-title">{ios ? (thai ? 'เพิ่ม RANGERS DARK บน iPhone / iPad' : 'Add RANGERS DARK to iPhone / iPad') : (thai ? 'ติดตั้ง RANGERS DARK' : 'Install RANGERS DARK')}</strong>
        {ios ? <ol>
          <li>{thai ? 'เปิดลิงก์นี้ด้วย Safari (ไม่ใช่ LINE หรือเบราว์เซอร์ในแอป)' : 'Open this game in Safari, not an in-app browser.'}</li>
          <li>{thai ? 'แตะปุ่มแชร์ (สี่เหลี่ยมมีลูกศรขึ้น) ด้านล่าง' : 'Tap the Share button.'}</li>
          <li>{thai ? 'เลื่อนลงแล้วเลือก “เพิ่มไปยังหน้าจอโฮม” (Add to Home Screen)' : 'Scroll down and tap “Add to Home Screen”.'}</li>
          <li>{thai ? 'เปิด “เปิดเป็นเว็บแอป” หากมี แล้วแตะ เพิ่ม' : 'Enable “Open as Web App” if shown, then tap Add.'}</li>
        </ol> : <ol>
          <li>{thai ? 'เปิดด้วย Chrome แล้วแตะเมนู ⋮' : 'Open in Chrome and tap the ⋮ menu.'}</li>
          <li>{thai ? 'เลือก “ติดตั้งแอป” หรือ “เพิ่มลงในหน้าจอหลัก”' : 'Choose “Install app” or “Add to Home screen”.'}</li>
        </ol>}
        <p>{thai ? 'เมื่อติดตั้งแล้ว ให้เปิดจากไอคอน RANGERS DARK บนหน้าจอเพื่อเล่นแบบแอป' : 'After adding it, launch the game from the RANGERS DARK icon on your Home Screen.'}</p>
        <button type="button" className="pwa-help-dismiss" onClick={closeHelp}>{thai ? 'ปิดหน้าต่าง' : 'Close'}</button>
      </section>
    </div>}
  </div>
}
