import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [account, play, css, migration] = await Promise.all([
  readFile('src/play/account.ts', 'utf8'),
  readFile('src/play/PlayMode.tsx', 'utf8'),
  readFile('src/play/player.css', 'utf8'),
  readFile('supabase/migrations/20270101112816_player_online_presence.sql', 'utf8'),
])
assert.ok(account.includes('heartbeat_player_presence'), 'client must call authenticated heartbeat RPC')
assert.ok(account.includes('get_online_player_count'), 'client must have aggregate count fallback')
assert.ok(play.includes('heartbeatPlayerPresence') && play.includes('30_000'), 'game must refresh online presence every 30 seconds')
assert.ok(play.includes('ผู้เล่นออนไลน์') && play.includes('onlinePlayers.toLocaleString'), 'topbar must render the live count')
assert.ok(css.includes('.ep-online-count') && css.includes('@media (max-width: 760px)'), 'online count must be responsive')
assert.ok(migration.includes('enable row level security'), 'presence table must have RLS enabled')
assert.ok(migration.includes('revoke all on table public.player_presence from anon, authenticated'), 'clients must not access presence rows')
assert.ok(migration.includes('auth.uid()') && migration.includes("interval '90 seconds'"), 'heartbeat must be authenticated and expire stale sessions')
assert.ok(migration.includes('grant execute on function public.heartbeat_player_presence() to authenticated'), 'only authenticated users may heartbeat')
assert.ok(migration.includes('grant execute on function public.get_online_player_count() to authenticated'), 'only authenticated users may read the aggregate count')
console.log('Online player presence regression checks passed.')
