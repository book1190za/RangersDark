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
assert.match(sound, /className="rd-modal-dismiss" type="button" onClick=\{\(\) => detailsRef\.current\?\.removeAttribute\('open'\)\}/, 'sound panel must use the shared yellow bottom close button')
assert.match(install, /className="pwa-help-dismiss rd-modal-dismiss" onClick=\{closeHelp\}/, 'install dialog must use the shared yellow bottom close button')
assert.match(install, /announceTopbarPopoverOpen\('install'\)/, 'install help must announce when opened')
assert.match(install, /id !== 'install'.*setShowHelp\(false\)/, 'install help must close when a sibling panel opens')
assert.match(coordinator, /rd:topbar-popover-open/, 'header popovers must share one coordinator')
assert.match(styles, /\.pwa-install-overlay\{position:fixed;inset:0;z-index:1000;display:grid;place-items:center/, 'install dialog must be centered above header controls')
assert.match(styles, /\.pwa-install-help\{position:relative;width:min\(420px,100%\);max-height:/, 'install dialog must remain inside the viewport and scroll')
console.log('Topbar popover interaction tests passed.')
