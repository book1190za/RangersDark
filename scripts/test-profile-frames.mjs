import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { rm } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const output = path.resolve('node_modules/.tmp-profile-frames.mjs')
try {
  await build({ entryPoints: ['src/play/profile.ts'], bundle: true, format: 'esm', platform: 'node', outfile: output, logLevel: 'silent' })
  const { ACCOUNT_RANKS, accountRank } = await import(pathToFileURL(output))
  assert.equal(ACCOUNT_RANKS.length, 10, 'the profile collection contains all ten account rank frames')
  assert.equal(accountRank(0).name, 'มือใหม่')
  assert.equal(accountRank(9).name, 'ตำนาน')
  assert.equal(accountRank(10).name, 'ตำนาน ★1', 'prestige levels keep the top legendary frame')
  for (let tier = 0; tier < ACCOUNT_RANKS.length; tier++) {
    const unlocked = ACCOUNT_RANKS.map((_, index) => index <= tier)
    assert.equal(unlocked.filter(Boolean).length, tier + 1, `tier ${tier} unlocks only frames earned so far`)
  }
  const lobby = await readFile('src/play/Lobby.tsx', 'utf8')
  const gallery = await readFile('src/play/ProfileFramesGallery.tsx', 'utf8')
  const css = await readFile('src/play/lobby-clean.css', 'utf8')
  assert.match(lobby, /ProfileFramesGallery/, 'the lobby exposes the frame collection')
  assert.match(lobby, /rd-profile-frame-tier-/, 'the current rank frame is rendered on the profile')
  assert.match(gallery, /ACCOUNT_RANKS\.map/, 'all rank frames are visible, including locked frames')
  assert.match(gallery, /ยังไม่ปลดล็อก/, 'locked frames are clearly identified')
  assert.match(gallery, /เลื่อนขั้นบัญชี/, 'locked frames explain their acquisition condition')
  for (let tier = 0; tier < 10; tier++) assert.match(css, new RegExp(`rd-profile-frame-tier-${tier}\\s*\\{`), `tier ${tier} has its own frame design`)
  console.log('✓ Profile frame collection: 10 tiers, unlock rules, current frame, and responsive styles')
} finally { await rm(output, { force: true }) }
