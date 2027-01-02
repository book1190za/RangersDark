import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [component, styles, popovers] = await Promise.all([
  readFile('src/play/PWAInstall.tsx', 'utf8'),
  readFile('src/play/pwa-install.css', 'utf8'),
  readFile('src/play/topbarPopover.ts', 'utf8'),
])

assert.match(component, /role="dialog" aria-modal="true"/, 'install help must be exposed as a modal dialog')
assert.match(component, /className="pwa-install-overlay" role="presentation" onClick={closeHelp}/, 'backdrop click must close the dialog')
assert.match(component, /onClick=\{event => event\.stopPropagation\(\)\}/, 'clicks inside the dialog must not trigger backdrop dismissal')
assert.match(component, /className="pwa-help-dismiss rd-modal-dismiss" onClick=\{closeHelp\}/, 'yellow bottom close button must close the dialog')
assert.match(component, /event\.key === 'Escape'/, 'Escape key must close the dialog')
assert.match(component, /closeButtonRef\.current\?\.focus\(\)/, 'dialog must focus its close control when opened')
assert.match(component, /aria-expanded=\{showHelp\} aria-haspopup="dialog"/, 'install trigger must expose expanded state')
assert.match(component, /onTopbarPopoverOpen\(id => \{ if \(id !== 'install'\) setShowHelp\(false\) \}\)/, 'opening a sibling popover must close install dialog')
assert.match(styles, /\.pwa-install-overlay\{position:fixed;inset:0;z-index:1000;display:grid;place-items:center/, 'dialog backdrop must center the panel above page controls')
assert.match(styles, /\.pwa-install-help\{position:relative;width:min\(420px,100%\);max-height:/, 'dialog must fit viewport and scroll internally')
assert.match(popovers, /rd:topbar-popover-open/, 'topbar popovers must share one coordinator')
console.log('Centered install dialog interaction tests passed.')

const accessGate = await readFile('src/play/AccessGate.tsx', 'utf8')
const updateComponent = await readFile('src/play/AppUpdate.tsx', 'utf8')
const playEntry = await readFile('src/playMain.tsx', 'utf8')
assert.match(accessGate, /<AppUpdate\s*\/>/, 'update prompt must be mounted outside the signed-in game so signed-out players also receive updates')
assert.match(updateComponent, /registration\.addEventListener\('updatefound'/, 'update checker must observe newly installing workers')
assert.match(updateComponent, /registration\.waiting && \(registration\.active \|\| navigator\.serviceWorker\.controller\)/, 'waiting updates must be shown even when the tab has not yet been claimed')
assert.match(updateComponent, /visibilitychange/, 'update checker must re-check when the app returns to foreground')
assert.match(updateComponent, /SKIP_WAITING/, 'update action must activate the waiting worker')
assert.match(updateComponent, /controllerchange/, 'page must reload after the new worker takes control')
assert.match(playEntry, /updateViaCache: 'none'/, 'service worker script must bypass stale HTTP cache during update checks')
console.log('PWA update prompt lifecycle and cache-bypass checks passed.')
