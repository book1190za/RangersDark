import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

// Campaign completion is a server-owned transaction. These guards keep the
// battle result, first-clear rewards, replay rewards, and unlock state aligned.
const finishSql = await readFile('supabase/migrations/20270101061525_first_clear_rewards_and_code_redemption.sql', 'utf8')
const startSql = await readFile('supabase/migrations/20270101052525_bootstrap_starter_roster_before_stage_ownership_check.sql', 'utf8')
const failSql = await readFile('supabase/migrations/20270101005903_server_authoritative_campaign_battles.sql', 'utf8')
const drops = await readFile('src/play/stageDrops.ts', 'utf8')
const selection = await readFile('src/play/StageSelection.tsx', 'utf8')
const progress = await readFile('src/play/stageProgress.ts', 'utf8')
const play = await readFile('src/play/PlayMode.tsx', 'utf8')
const edge = await readFile('supabase/functions/player-stage-battle/index.ts', 'utf8')

const functionBody = (source, name) => {
  const start = source.toLowerCase().indexOf('create or replace function private.' + name.toLowerCase())
  assert.ok(start >= 0, 'missing SQL function ' + name)
  const end = source.indexOf('$$;', start)
  assert.ok(end > start, 'unterminated SQL function ' + name)
  return source.slice(start, end + 3)
}
const finish = functionBody(finishSql, 'player_stage_finish')
const start = functionBody(startSql, 'player_stage_start')
const fail = functionBody(failSql, 'player_stage_fail')

// A retried network submission must return the stored result before granting
// any currency, EXP, inventory, or campaign clear a second time.
assert.ok(finish.indexOf('if v_battle.result is not null then return v_battle.result; end if;') >= 0,
  'completed battle retries must return the original stored result')
assert.ok(finish.indexOf('if v_battle.result is not null then return v_battle.result; end if;') < finish.indexOf('v_first_clear :='),
  'idempotency guard must run before reward calculations')

// First-clear and replay rewards are deliberately different.
assert.match(finish, /v_first_clear := not exists\s*\(\s*select 1 from public\.player_stage_clears/s,
  'first clear must be derived from the server-owned clear table')
assert.match(finish, /v_gold := 400 \+ v_battle\.chapter \* 100 \+ v_battle\.stage_order \* 50;/,
  'every successful clear must grant the documented stage gold formula')
assert.match(finish, /v_gems := case when v_first_clear then 5 \+ v_battle\.chapter \+ case when v_battle\.stage_order % 5 = 0 then 5 else 0 end else 0 end;/,
  'first-clear gems must be withheld on replay')
assert.match(finish, /if v_first_clear then\s+insert into public\.player_inventory[\s\S]*?'exp_tome', 1\), \(p_user_id, 'basic_stone', 1\)/,
  'guaranteed EXP Tome and Basic Stone must only be granted on first clear')
assert.match(finish, /if v_battle\.stage_order % 5 = 0 then\s+insert into public\.player_inventory[\s\S]*?'advanced_stone', 1\)/,
  'boss milestone Advanced Stone must be first-clear only')
assert.match(finish, /if v_drop_id is not null then[\s\S]*?v_amount := case v_drop_id when 'basic_stone' then 2 else 1 end;/,
  'random bonus drops must use the same item quantity as the UI catalog')
assert.match(finish, /insert into public\.player_stage_clears\(user_id, stage_id, chapter, stage_order\)[\s\S]*?on conflict \(user_id, stage_id\) do nothing;/,
  'successful completion must persist the unlock record exactly once')
assert.match(finish, /'stage_clears', v_clears/,
  'finish response must return the authoritative clear snapshot')

// A loss must consume the challenge without granting rewards or unlocking a stage.
assert.match(fail, /'won', false[\s\S]*?'rewards', null/,
  'loss response must explicitly report defeat and no rewards')
assert.ok(!/player_profiles|player_inventory|player_stage_clears/.test(fail),
  'loss handling must not mutate currencies, inventory, or campaign clears')

// The next stage is checked against the previous server clear, never a client flag.
assert.match(start, /if p_previous_stage_id is not null and not exists\s*\([\s\S]*?public\.player_stage_clears[\s\S]*?c\.stage_id = p_previous_stage_id[\s\S]*?\) then\s+raise exception 'previous stage has not been cleared';/,
  'server must reject starting a locked stage')
assert.match(selection, /const isUnlocked = \(stage: GameplayStage\)[\s\S]*?clearedStages\[orderedStages\[index - 1\]\.id\]/,
  'stage map must unlock a stage only after its predecessor is cleared')
assert.ok(play.includes('syncStageClears(snapshot.stage_clears.map(item => item.stage_id))'),
  'login/bootstrap must hydrate stage unlocks from the server')
assert.ok(play.includes('syncStageClears(result.stage_clears.map(item => item.stage_id))'),
  'successful completion must refresh the client unlock snapshot')
assert.ok(progress.includes('export function syncStageClears(stageIds: string[]): void'),
  'clear synchronization must replace local cache with server-owned progress')

// Server replay failure must be converted to a no-reward loss, not a client win.
assert.match(edge, /if \(replay\.winner !== 0\)\s*\{[\s\S]*?player_stage_fail[\s\S]*?\}/,
  'authoritative replay losses must call the loss transaction')
assert.match(edge, /return \{ \.\.\.result, won: true, battle: replay \};/,
  'only server-verified wins may be returned as wins')

console.log('Campaign result integrity passed: win/loss, first-clear/replay rewards, idempotency, and server-owned unlock progression.')
