import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const migration = readFileSync('supabase/migrations/20270101002631_server_authoritative_normal_summon.sql', 'utf8')
const page = readFileSync('src/play/GachaPage.tsx', 'utf8')
const account = readFileSync('src/play/account.ts', 'utf8')

assert.match(migration, /for update/i, 'wallet row must be locked during a summon')
assert.match(migration, /on conflict \(user_id, request_id\) do nothing/i, 'summon request must be idempotent')
assert.match(migration, /random\(\)/i, 'outcomes must be generated on the database')
assert.match(migration, /'regular_lifeguard_bernard'/, 'the curated normal Ranger pool must be explicit')
assert.match(migration, /security invoker/i, 'public RPC wrapper must remain SECURITY INVOKER')
assert.match(migration, /revoke all on table public\.player_summon_requests from public, anon, authenticated/i)
assert.match(page, /summonServerCharacters\(count,crypto\.randomUUID\(\)\)/, 'browser must call the server summon RPC')
assert.doesNotMatch(page, /rollGachaGold|saveProfile\(p\)|addGear\(/, 'browser must not generate summon outcomes or award inventory')
assert.match(account, /\/rest\/v1\/rpc\/player_summon/, 'account client must call the protected RPC')
assert.match(account, /validSession\(\)/, 'summon RPC must require a verified session')
console.log('Server-authoritative normal summon regression checks passed.')
