import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [sound, install, styles, coordinator] = await Promise.all([
  readFile('src/play/SoundSettings.tsx', 'utf8'),
  readFile('src/play/PWAInstall.tsx', 'utf8'),
  readFile('src/play/player.css', 'utf8'),
  readFile('src/play/topbarPopover.ts', 'utf8'),
])

assert.match(sound, /announceTopbarPopoverOpen\('sound'\)/, 'sound panel must announce when opened')
assert.match(sound, /id !== 'sound'.*removeAttribute\('open'\)/, 'sound panel must close when a sibling panel opens')
assert.match(install, /announceTopbarPopoverOpen\('install'\)/, 'install help must announce when opened')
assert.match(install, /id !== 'install'.*setShowHelp\(false\)/, 'install help must close when a sibling panel opens')
assert.match(coordinator, /rd:topbar-popover-open/, 'header popover event must be shared')
assert.match(styles, /\.ep-game-topbar\{position:sticky;top:0;z-index:80;overflow:visible\}/, 'header must create a visible overlay layer')
assert.match(styles, /\.pwa-install-help,\.rd-sound-panel\{z-index:120;max-height:min\(72dvh,560px\);overflow-y:auto/, 'panels must have independent stacking and scroll bounds')
assert.match(styles, /@media\(max-width:760px\)[\s\S]*\.pwa-install-help\{position:absolute;top:calc\(100% \+ 10px\)/, 'mobile install panel must anchor to its trigger instead of viewport top')
assert.match(styles, /@media\(max-width:760px\)[\s\S]*\.rd-sound-panel\{position:absolute;top:calc\(100% \+ 10px\)/, 'mobile sound panel must anchor to its trigger instead of viewport top')
console.log('Topbar popover overlap regression tests passed.')
