// ── หน้าทดลองเล่น (แยกจาก editor) — bundle นี้ไม่มีโค้ด editor เลย ──
import React from 'react'
import ReactDOM from 'react-dom/client'
// โหลด CSS กลางก่อน แล้วค่อยโหลดหน้า (lobby.css มากับ PlayMode) — สไตล์หน้าหลักจะได้ทับค่ากลางได้
import './styles.css'
import './play/play.css'
import AccessGate from './play/AccessGate'
import './play/player-polish.css'
import './play/battle-polish.css'
import { preloadFonts } from './lib/fonts'
import { installGameCursor } from './lib/gameCursor'
import { installNoZoom } from './play/screen'

void preloadFonts()
installGameCursor()
installNoZoom()

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
    const scope = manifestLink ? new URL('.', manifestLink.href).pathname : '/'
    // Always revalidate sw.js instead of allowing a stale HTTP-cached worker script.
    void navigator.serviceWorker.register(`${scope}sw.js`, { scope, updateViaCache: 'none' })
      .catch(error => console.warn('RANGERS DARK offline support could not start:', error))
  }, { once: true })
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AccessGate />
  </React.StrictMode>,
)
