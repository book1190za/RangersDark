import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const paths = [
  'src/play/AccountPanel.tsx',
  'src/play/RedeemCode.tsx',
  'src/play/StageSelection.tsx',
  'src/play/PlayMode.tsx',
  'src/play/PWAInstall.tsx',
  'src/play/SoundSettings.tsx',
  'src/play/player.css',
  'src/play/account.css',
  'src/play/redeem-code.css',
  'src/play/pwa-install.css',
]
const files = Object.fromEntries(await Promise.all(paths.map(async path => [path, await readFile(path, 'utf8')])))
const account = files['src/play/AccountPanel.tsx']
const redeem = files['src/play/RedeemCode.tsx']
const stages = files['src/play/StageSelection.tsx']
const play = files['src/play/PlayMode.tsx']
const pwa = files['src/play/PWAInstall.tsx']
const sound = files['src/play/SoundSettings.tsx']
const playerCss = files['src/play/player.css']

assert.match(account, /!required && <button className="rd-modal-dismiss" type="button" onClick=\{\(\) => setOpen\(false\)\}>ปิดหน้าต่าง/, 'optional account dialog must close with a bottom button')
assert.doesNotMatch(account, /rd-account-close|>×<|>×<\//, 'account dialog must not render an X close icon')
assert.match(redeem, /<button className="rd-modal-dismiss" type="button" onClick=\{\(\) => setOpen\(false\)\} disabled=\{busy\}>ปิดหน้าต่าง/, 'redeem dialog must close at the bottom and prevent dismissal while submitting')
assert.doesNotMatch(redeem, /rd-code-close|>×<|>×<\//, 'redeem dialog must not render an X close icon')
assert.match(stages, /ep-drop-modal-action rd-modal-dismiss" onClick=\{\(\) => setDetailStage\(null\)\}>\{lang === 'th' \? 'ปิดหน้าต่าง'/, 'stage rewards dialog must use bottom close button')
assert.doesNotMatch(stages, /ep-drop-modal-close|>×<|>×<\//, 'stage rewards dialog must not render an X close icon')
assert.match(play, /className="rd-modal-dismiss" onClick=\{onClose\}/, 'unit details dialog must close using the bottom button')
assert.match(play, /className="inapp-notice-dismiss" type="button" title=\{ui\('close'\)\} onClick=\{\(\) => setHidden\(true\)\}>\{ui\('close'\)\}/, 'in-app browser notice must use a text close button')
assert.doesNotMatch(play, /IconClose|aria-label=\{label\('關閉', 'Close', 'ปิด'\)\}>×/, 'game dialogs must not use X close icons')
assert.match(pwa, /className="pwa-help-dismiss rd-modal-dismiss" onClick=\{closeHelp\}/, 'install dialog must use the shared bottom close button')
assert.match(sound, /className="rd-modal-dismiss" type="button" onClick=\{\(\) => detailsRef\.current\?\.removeAttribute\('open'\)\}/, 'sound settings panel must use the shared yellow bottom close button')
assert.doesNotMatch(sound, /rd-sound-close|×/, 'sound settings panel must not render an X close icon')
assert.doesNotMatch(pwa, /pwa-help-close|>×<|>×<\//, 'install dialog must not render an X close icon')
assert.match(playerCss, /\.rd-modal-dismiss\{display:block;width:100%;min-height:46px[^}]*linear-gradient\(135deg,#ffe5a0,#c9903d\)/, 'shared close button must be full-width, touch-friendly, and gold')
assert.doesNotMatch(files['src/play/account.css'], /rd-account-close/, 'obsolete account X styles must be removed')
assert.doesNotMatch(files['src/play/redeem-code.css'], /rd-code-close/, 'obsolete redeem X styles must be removed')
assert.doesNotMatch(files['src/play/pwa-install.css'], /pwa-help-close/, 'obsolete install X styles must be removed')
console.log('Yellow bottom close button regression tests passed.')
