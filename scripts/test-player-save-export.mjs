import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const account = await readFile('src/play/account.ts', 'utf8')
const exportStart = account.indexOf('const LEGACY_PLAYER_SAVE_KEYS')
const exportEnd = account.indexOf('\nexport async function syncPlayerSave', exportStart)
assert.ok(exportStart >= 0, 'explicit local-save export allowlist must exist')
assert.ok(exportEnd > exportStart, 'export helper must be present before account sync')
const exporter = account.slice(exportStart, exportEnd)
for (const key of ['lr:profile', 'lr:collection', 'lr:formation', 'lr:legacy-profile-before-server', 'lr:legacy-collection-before-server']) {
  assert.ok(exporter.includes("'" + key + "'"), 'export must include ' + key)
}
for (const secret of ['rd:supabase-session', 'access_token', 'refresh_token', 'rangersdark:pending-battle']) {
  assert.ok(!exporter.includes(secret), 'backup must exclude sensitive/session data: ' + secret)
}
assert.ok(exporter.includes('rangersdark-local-save'), 'backup must have a versioned format marker')
assert.ok(exporter.includes('createObjectURL'), 'backup must download a local JSON file')
assert.ok(!exporter.includes('fetch('), 'backup must never upload local saves')

const panel = await readFile('src/play/AccountPanel.tsx', 'utf8')
assert.ok(panel.includes('exportLocalPlayerSave'), 'account panel must expose the export action')
assert.ok(panel.includes('ดาวน์โหลดไฟล์สำรองเซฟในเครื่อง'), 'backup action must be visible to players')

const notes = await readFile('src/play/PatchNotes.tsx', 'utf8')
assert.ok(notes.includes('LOCAL SAVE EXPORT'), 'in-game patch notes must document the save export')
console.log('✓ Local save export is allowlisted, versioned, downloadable, and excludes credentials')
