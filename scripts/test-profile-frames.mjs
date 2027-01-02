import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { rm } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import path from 'node:path'

const output = path.resolve('node_modules/.tmp-profile-frame-test.mjs')
try {
  await build({ entryPoints: ['src/play/ProfileFrameCollection.tsx'], bundle: true, format: 'esm', platform: 'node', outfile: output, packages: 'external', loader: { '.css': 'empty' }, logLevel: 'silent' })
  const { PROFILE_FRAMES, getUnlockedProfileFrames, getProfileFrame } = await import(pathToFileURL(output))
  assert.equal(PROFILE_FRAMES.length, 10, 'gallery must expose all ten rank frames')
  assert.equal(getUnlockedProfileFrames(0).length, 1, 'new accounts start with only the rookie frame')
  assert.equal(getUnlockedProfileFrames(4).length, 5, 'account tier 4 unlocks five frames')
  assert.equal(getUnlockedProfileFrames(9).length, 10, 'legend tier unlocks every frame')
  assert.ok(PROFILE_FRAMES.every((frame, index) => frame.tier === index), 'frame unlock tiers must be ordered and gap-free')
  assert.equal(new Set(PROFILE_FRAMES.map(frame => frame.id)).size, 10, 'frame ids must be unique')
  assert.equal(new Set(PROFILE_FRAMES.map(frame => frame.className)).size, 10, 'each frame must have a distinct visual style')
  globalThis.localStorage = { getItem: () => 'eternal', setItem: () => {} }
  assert.equal(getProfileFrame(8).id, 'rookie', 'locked frames cannot be equipped')
  assert.equal(getProfileFrame(9).id, 'eternal', 'unlocked selected frame is retained')
  const component = await readFile('src/play/ProfileFrameCollection.tsx', 'utf8')
  assert.match(component, /type="search"/, 'collection must include a working frame search input')
  assert.match(component, /setPreview\(frame\)/, 'each frame must open a profile preview')
  assert.match(component, /rd-frame-close/, 'full-screen collection must expose a close button in its header')
  assert.match(component, /Escape/, 'Escape key must close the preview or collection')
  assert.match(component, /setEquipped\(frame.id\)/, 'equip action must update selected frame')
  const css = await readFile('src/play/profile-frames.css', 'utf8')
  for (const id of PROFILE_FRAMES.map(frame => frame.className)) {
    assert.match(css, new RegExp('\\.rd-profile-frame\\.' + id + '(?:\\{|:)'), id + ' needs its own silhouette/ornament rules')
  }
  assert.match(css, /height:100dvh/, 'collection must occupy the full dynamic viewport')
  assert.match(css, /overflow-y:auto/, 'collection content must scroll vertically')
  assert.match(css, /overscroll-behavior-y:contain/, 'gallery scroll must be contained inside dialog')
  assert.match(css, /-webkit-overflow-scrolling:touch/, 'gallery must support smooth touch scrolling')
  assert.match(css, /safe-area-inset-bottom/, 'mobile footer must respect the device safe area')
  assert.match(css, /rd-frame-profile-preview/, 'profile preview must have a dedicated presentation')
  assert.match(css, /prefers-reduced-motion/, 'animation must respect reduced-motion preferences')
  console.log('✓ Profile frames: 10 distinct designs, unlock/equip rules, search, profile preview, close/Escape, full-screen and mobile scrolling passed')
} finally {
  await rm(output, { force: true })
}

const frameCss = await readFile('src/play/profile-frames.css', 'utf8')
assert.match(frameCss, /\.rd-frame-dialog\{position:absolute;inset:0;width:auto;height:auto;max-height:none;min-height:0\}/, 'gallery dialog must resize with fixed backdrop on orientation changes')
assert.match(frameCss, /\.rd-frame-preview \.rd-profile-frame\{width:112px;height:112px\}/, 'frame artwork must be large enough to inspect in gallery cards')
assert.match(frameCss, /@media\(orientation:landscape\) and \(max-height:600px\)/, 'short landscape screens need a dedicated layout')
assert.match(frameCss, /\.rd-frame-footer\{display:none\}/, 'short landscape layout must reclaim vertical space for scrollable cards')
assert.match(frameCss, /\.rd-frame-scroll\{min-height:0;flex:1 1 0%;overscroll-behavior:contain;touch-action:pan-y pinch-zoom\}/, 'scroll area must remain touch-scrollable after viewport resize')
console.log('✓ Profile frame visibility and landscape orientation regression checks passed')


const previewComponent = await readFile('src/play/ProfileFrameCollection.tsx', 'utf8')
assert.match(previewComponent, /createPortal\(<div className="rd-frame-preview-backdrop"/, 'profile preview must render in a body portal outside transformed game layout')
assert.match(previewComponent, /document\.body\)/, 'profile preview portal must attach directly to document body')
assert.match(previewComponent, /zIndex: 2147483647/, 'preview overlay must set its top-level stacking order inline')
assert.match(previewComponent, /placeItems: 'center'/, 'preview overlay must center itself inline without depending on stylesheet load order')
assert.match(previewComponent, /width: 'clamp\(112px, 34vh, 224px\)'/, 'preview artwork must scale with viewport height for portrait and landscape')
assert.match(previewComponent, /maxHeight: 'calc\(100dvh - 24px\)'/, 'preview card must fit within the visible dynamic viewport')
const previewCss = await readFile('src/play/profile-frames.css', 'utf8')
assert.match(previewCss, /z-index:2147483000!important/, 'profile preview must sit above every game overlay')
assert.match(previewCss, /place-items:center!important/, 'profile preview must be centered in the viewport')
assert.match(previewCss, /width:224px!important;height:224px!important/, 'desktop profile preview frame must be large and clearly visible')
assert.match(previewCss, /width:184px!important;height:184px!important/, 'mobile portrait profile preview frame must remain large')
assert.match(previewCss, /width:126px!important;height:126px!important/, 'mobile landscape profile preview frame must remain visible')
console.log('✓ Profile preview portal, centered viewport placement, and large frame visibility checks passed')
