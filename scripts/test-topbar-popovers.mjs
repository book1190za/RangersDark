import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [sound, install, styles, coordinator] = await Promise.all([
  readFile('src/play/SoundSettings.tsx', 'utf8'),
  readFile('src/play/PWAInstall.tsx', 'utf8'),
  readFile('src/play/pwa-install.css', 'utf8'),
  readFile('src/play/topbarPopover.ts', 'utf8'),
])

assert.match(sound, /announceTopbarPopoverOpen\('sound'\)/, 'sound panel must announce when opened')
assert.match(sound, /id !== 'sound'.*removeAttribute\('open'\)/, 'sound panel must close when a sibling panel opens')
assert.match(sound, /className="rd-modal-dismiss" type="button" onClick=\{\(\)=>detailsRef\.current\?\.removeAttribute\('open'\)\}/, 'sound panel must use the shared yellow bottom close button')
assert.match(install, /className="pwa-help-dismiss rd-modal-dismiss" onClick=\{closeHelp\}/, 'install dialog must use the shared yellow bottom close button')
assert.match(install, /announceTopbarPopoverOpen\('install'\)/, 'install help must announce when opened')
assert.match(install, /id !== 'install'.*setShowHelp\(false\)/, 'install help must close when a sibling panel opens')
assert.match(coordinator, /rd:topbar-popover-open/, 'header popovers must share one coordinator')
assert.match(styles, /\.pwa-install-overlay\{position:fixed;inset:0;z-index:1000;display:grid;place-items:center/, 'install dialog must be centered above header controls')
assert.match(styles, /\.pwa-install-help\{position:relative;width:min\(420px,100%\);max-height:/, 'install dialog must remain inside the viewport and scroll')
const playerStyles = await readFile('src/play/player.css', 'utf8')
assert.match(playerStyles, /\.ep-game-topbar \{[\s\S]*?z-index: 1000;[\s\S]*?backdrop-filter: none !important;/, 'topbar must not trap fixed dialogs in its backdrop-filter containing block')
assert.match(playerStyles, /@media \(max-width: 760px\) \{[\s\S]*?height: auto !important;[\s\S]*?flex: 0 0 auto !important;/, 'mobile topbar must grow with wrapped controls instead of clipping at a fixed height')
assert.match(playerStyles, /\.pwa-install-help \{[\s\S]*?position: relative;[\s\S]*?top: auto;/, 'mobile install dialog must center in the real viewport')
assert.match(playerStyles, /\.rd-sound-panel \{[\s\S]*?position: absolute;[\s\S]*?top: calc\(100% \+ 8px\);/, 'mobile sound panel must anchor below its trigger and scroll within viewport')
console.log('Topbar popover interaction and responsive viewport tests passed.')
