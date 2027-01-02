import assert from 'node:assert/strict'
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
  console.log('✓ Profile frame gallery: 10 unique frames, tier unlocks, and locked-frame equip protection passed')
} finally {
  await rm(output, { force: true })
}
