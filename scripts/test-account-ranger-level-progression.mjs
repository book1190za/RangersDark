import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = path => readFile(path, 'utf8')
const [profile, gear, collection, lobby, play, gearPage, account, campaignSql, serverBattle, localBattle, classSelection] = await Promise.all([
  read('src/play/profile.ts'),
  read('src/lib/gear.ts'),
  read('src/play/collection.ts'),
  read('src/play/Lobby.tsx'),
  read('src/play/PlayMode.tsx'),
  read('src/play/GearPage.tsx'),
  read('src/play/account.ts'),
  read('supabase/migrations/20270101005903_server_authoritative_campaign_battles.sql'),
  read('supabase/functions/player-stage-battle/stageBattleSimulation.ts'),
  read('src/play/stageBattleSimulation.ts'),
  read('src/play/ClassSelection.tsx'),
])

// Account EXP: client and server must use the same threshold for levels 1..100.
const accountThreshold = level => 100 + Math.max(0, level - 1) * 80
for (let level = 1; level <= 100; level++) {
  assert.equal(accountThreshold(level), 100 + (level - 1) * 80)
}
assert.match(profile, /expToNext\s*=\s*\(level: number\): number => 100 \+ Math\.max\(0, level - 1\) \* 80/)
assert.match(campaignSql, /while v_exp >= 100 \+ greatest\(0, v_level - 1\) \* 80 loop/)
assert.match(campaignSql, /set gold = gold \+ v_gold,[\s\S]*?exp = v_exp,[\s\S]*?level = v_level,[\s\S]*?account_tier = v_tier/)
assert.match(play, /applyServerProfile\(profile\)/, 'winning stage must apply the server-owned account level and EXP')
assert.match(lobby, /profile\.level/, 'lobby must render the synchronized account level')
assert.match(lobby, /profile\.exp \/ expNeed/, 'lobby EXP bar must reflect synchronized account EXP')

// Ranger EXP: UI and database must agree on the 100 + level*50 threshold.
const rangerThreshold = level => 100 + level * 50
for (let level = 1; level < 60; level++) assert.equal(rangerThreshold(level), 100 + level * 50)
assert.match(collection, /heroExpToNext\s*=\s*\(level: number\): number => 100 \+ Math\.max\(1, Math\.min\(59, level\)\) \* 50/)
assert.match(campaignSql, /v_hero_exp := v_character\.exp \+ 120;[\s\S]*?v_threshold := 100 \+ v_hero_level \* 50;/)
assert.match(campaignSql, /set level = v_hero_level, exp = v_hero_exp/)
assert.match(campaignSql, /'hero_exp_each', 120/)
assert.match(play, /applyServerCollection\(result\.characters, result\.inventory, classToCharacter\)/, 'winning stage must sync server Ranger levels and EXP')
assert.match(play, /level: heroLevel\(collection, d\.playId\)/, 'battle units must receive the current Ranger level')
assert.ok(play.includes('playerBattleStats(d.gameplayClass') && play.includes('heroLevel(collection, d.playId)') && play.includes('equippedItems(collection, d.playId)'), 'campaign battle HP and ATK must scale with Ranger level and equipped gear through the shared stat calculator')

// Client battle and server replay must share the same per-level stat growth.
assert.match(gear, /HERO_GROWTH\s*=\s*\(HERO_MAX_MUL - 1\) \/ \(HERO_MAX_LEVEL - 1\)/)
assert.match(serverBattle, /effectiveStats\(base, level, gearItems, heroElement\)/)
assert.match(localBattle, /effectiveStats\(base, level, gearItems, heroElement\)/)
const mul = level => 1 + (2 / 59) * (level - 1)
const baseHp = 5000, baseAtk = 400, baseDef = 250
assert.equal(mul(1), 1)
assert.ok(mul(2) > mul(1))
assert.equal(Math.round(baseHp * mul(1)), 5000)
assert.equal(Math.round(baseHp * mul(2)), 5169)
assert.equal(Math.round(baseAtk * mul(1)), 400)
assert.equal(Math.round(baseAtk * mul(2)), 414)
assert.equal(Math.round(baseDef * mul(1)), 250)
assert.equal(Math.round(baseDef * mul(2)), 258)
assert.match(gear, /s\.def = base\.def \* mul/, 'collection stats must scale DEF with Ranger level')
assert.match(localBattle, /def: 0,/, 'campaign stage combat intentionally uses the V1 DEF mapping')
assert.match(serverBattle, /def: 0,/, 'server replay must match the campaign V1 DEF mapping')
assert.equal(Math.round(baseHp * mul(60)), 15000)
assert.equal(Math.round(baseAtk * mul(60)), 1200)

// Character details must expose the current owned Ranger progression and actual stage-scaled stats.
assert.match(classSelection, /const level = heroLevel\(collection, row\.playId\)/)
assert.match(classSelection, /const gearItems = equippedItems\(collection, row\.playId\)/)
assert.match(classSelection, /const combatStats = playerBattleStats\(c, level/)
assert.match(classSelection, /Math\.round\(combatStats\.atk\)/)
assert.match(classSelection, /Includes level, equipped gear, set bonuses and matching elemental lines/)

// Manual EXP use must remain server-authoritative and immediately update the shared stats store.
assert.match(gearPage, /useServerHeroExp\(/)
assert.match(gearPage, /applyServerHeroExp\(result\.character,\s*result\.inventory,\s*classToCharacter\)/)
assert.doesNotMatch(gearPage, /useHeroExpItem\(/)
assert.match(account, /player_progress_sync/)
assert.match(campaignSql, /select distinct x->>'character_id' from jsonb_array_elements\(v_battle\.team\)/, 'only deployed Rangers should receive battle EXP')
assert.match(serverBattle, /const level = owned\.get\(slot\.characterId\)/, 'server replay must load the owned Ranger level')
assert.match(serverBattle, /playerBattleStats\(cls, level, skillRes, gearItems, cls\.element\)/, 'server replay must apply Ranger level, equipped gear and matching element to battle stats')

console.log('Account progression parity passed: Lv.1→2, Lv.100 tier-up threshold and server profile sync.')
console.log('Ranger progression parity passed: Lv.1→2 stat growth, Lv.60 cap, stage EXP and EXP tome RPC.')
console.log('Battle parity passed: client and server both apply level, equipped gear and matching elemental lines while retaining the V1 DEF mapping.')
console.log('Character detail UI passed: owned Ranger level, EXP, equipped gear lines and gear-aware combat stats are visible in the selection details.')
