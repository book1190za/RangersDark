import React from 'react'
import ReactDOM from 'react-dom/client'
import RangerCatalog from './editor/RangerCatalog'

const shell: React.CSSProperties = {
  minHeight: '100vh',
  background: 'radial-gradient(ellipse at top, #172a46 0%, #080f1d 58%)',
  color: '#edf2fb',
  fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
  padding: 'max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(28px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left))',
  boxSizing: 'border-box',
}
function ArchiveApp() {
  return <main style={{ ...shell, maxWidth: 1600, margin: '0 auto' }}>
    <nav style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '8px 0 18px' }}>
      <strong style={{ letterSpacing: 2, color: '#e6b95b' }}>RANGER EPIC · CHARACTER ARCHIVE</strong>
      <a href="./" style={{ color: '#f6d58c', border: '1px solid #80683b', borderRadius: 8, padding: '9px 14px', textDecoration: 'none' }}>← กลับไปเล่นเกม</a>
    </nav>
    <RangerCatalog />
    <footer style={{ marginTop: 28, paddingTop: 14, borderTop: '1px solid #34445f', color: '#8496ae', fontSize: 12 }}>
      Reference archive only · Not connected to player collection, summon banners, stage drops or battle.
    </footer>
  </main>
}
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><ArchiveApp /></React.StrictMode>)
