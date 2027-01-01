import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const api = await readFile('src/play/stageBattleApi.ts', 'utf8')
const play = await readFile('src/play/PlayMode.tsx', 'utf8')
assert.ok(api.includes("'rangersdark:pending-battle:' + session.user.id"), 'pending battle keys must be scoped to the authenticated account')
assert.ok(api.includes('localStorage.getItem(key)') && api.includes('localStorage.setItem(key, JSON.stringify(next))'), 'pending battle request IDs must survive page reloads')
assert.ok(api.includes('export async function getPendingBattleRequestId'), 'campaign and raid start requests must reuse a pending idempotency key')
assert.ok(api.includes('encodeURIComponent(identity)'), 'pending request lock must be scoped to the stage or boss, not to a changing team')
assert.ok(api.includes("saved.context !== context"), 'a changed team must not silently create a second charge while an earlier start is pending')
assert.ok(api.includes('pendingTeamHint(saved.context)'), 'the player must receive a hint describing the original team to resume')
assert.ok(api.includes('export async function clearPendingBattleRequestId'), 'terminal battle outcomes must clear their pending idempotency key')
assert.ok(play.includes("getPendingBattleRequestId('campaign', targetStage.id, requestContext)"), 'campaign start must resume its original request after reload')
assert.ok(play.includes("getPendingBattleRequestId('guild-raid', bossId, requestContext)"), 'guild raid start must resume its original request after reload')
assert.ok(play.includes("clearPendingBattleRequestId('campaign', stageRequestIdentity.current)"), 'campaign completion/failure/cancel must clear its pending request')
assert.ok(play.includes("clearPendingBattleRequestId('guild-raid', raidRequestIdentity.current)"), 'guild raid completion/cancel must clear its pending request')
assert.ok(!play.includes('stageRequestId.current ?? crypto.randomUUID()'), 'campaign start must not create a fresh request ID after a page reload')
assert.ok(!play.includes('raidRequestId.current ?? crypto.randomUUID()'), 'guild raid start must not create a fresh request ID after a page reload')
console.log('✓ Campaign and Guild Raid starts retain idempotency keys and reject changed-team duplicate charges')
