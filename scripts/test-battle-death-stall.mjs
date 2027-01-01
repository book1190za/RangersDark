import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const source = await readFile(new URL('../src/play/battleScene.ts', import.meta.url), 'utf8')
const playMode = await readFile(new URL('../src/play/PlayMode.tsx', import.meta.url), 'utf8')
const raidApi = await readFile(new URL('../src/play/stageBattleApi.ts', import.meta.url), 'utf8')
const deathStart = source.indexOf('private startDeath(v: UnitView): void')
const deathEnd = source.indexOf('private syncDeaths(): void', deathStart)
assert.ok(deathStart >= 0 && deathEnd > deathStart, 'startDeath implementation must exist')
const deathBlock = source.slice(deathStart, deathEnd)
assert.match(deathBlock, /active\?\.actor === v && active\.step === 'act'/,
  'KO during an unresolved action must release the actor from act state')
assert.match(deathBlock, /if \(!active\.spawned\) active\.resolved = true/,
  'an action that has not launched must be cancelled without replaying after KO')
assert.ok(deathBlock.includes('deathCandidates.find') && deathBlock.includes('animations[clip]?.length'),
  'KO animation must fall back when an imported death clip is missing or empty')
assert.ok(deathBlock.includes('GUILD_RAID_KO_SHOT_WATCHDOG_SEC') && /active\.waitLeft = active\.spawned/.test(deathBlock),
  'a KO actor with an in-flight projectile must receive a bounded watchdog in every battle mode')

const turnStart = source.indexOf('private beginTurn(): void')
const noPlanStart = source.indexOf('const plan = this.battle.planAuto(actor)', turnStart)
const noPlanBlock = source.slice(noPlanStart, source.indexOf('const chargeTurns', noPlanStart))
assert.ok(noPlanBlock.includes('this.battle.endTurn(actor)')
  && noPlanBlock.includes("this.phase = this.battle.over ? 'ended' : 'thinking'"),
  'an actor without a legal auto plan must be skipped safely instead of soft-locking the battle scene')
assert.match(source, /if \(!this\.battle\.over\) this\.battle\.timeUp\(\)/,
  'an impossible empty actor queue must resolve by the HP-based timeout rather than leave a frozen scene')

assert.match(source, /const WAVE_EXIT_DEATH_WAIT_MAX_SEC = 3\.5/,
  'wave exit must have a maximum KO visual wait')
const waveStart = source.indexOf('private stepWaveExit(dt: number): void')
const waveEnd = source.indexOf('\n  /**', waveStart)
assert.ok(waveStart >= 0 && waveEnd > waveStart, 'stepWaveExit implementation must exist')
const waveBlock = source.slice(waveStart, waveEnd)
assert.ok(waveBlock.indexOf('state.t += dt') < waveBlock.indexOf('pendingDeaths.length && state.t < WAVE_EXIT_DEATH_WAIT_MAX_SEC'),
  'wave-exit watchdog clock must advance before the pending-death gate')
assert.match(waveBlock, /v\.gone = true[\s\S]*v\.dying = null[\s\S]*deferredDeathUntil\.delete/,
  'expired KO visuals must be cleaned up so wave progression can continue')

const runStart = source.indexOf('private stepRun(dt: number): void')
const runEnd = source.indexOf('\n  // ── คลิกเลือกเป้า', runStart)
assert.ok(runStart >= 0 && runEnd > runStart, 'stepRun implementation must exist')
const runBlock = source.slice(runStart, runEnd)
assert.ok(runBlock.includes('if (r.actor.unit.alive) return')
  && runBlock.includes('if (!r.resolved) this.resolveRun(r)')
  && runBlock.includes('this.shots = this.shots.filter(s => s.attacker !== r.actor)'),
  'a stuck projectile must resolve once and release its KO actor after the watchdog in every battle mode')

const paintStart = source.indexOf('private paintUnit(ctx: CanvasRenderingContext2D, v: UnitView): void')
const paintEnd = source.indexOf('\n  private ', paintStart + 1)
assert.ok(paintStart >= 0 && paintEnd > paintStart, 'paintUnit implementation must exist')
const paintBlock = source.slice(paintStart, paintEnd)
assert.match(playMode, /new BattleScene\(battle, kits, thumbs, rerender, \{ keepKoVisible: isGuildRaid \}\)/,
  'Guild Raid scenes must enable persistent KO sprite rendering')
assert.match(source, /v\.dying !== null && v\.dying > DEATH_KNOCK_SEC \+ SOUL_SEC && !this\.keepKoVisible/,
  'KO sprites must not be marked gone during Guild Raid')
assert.match(paintBlock, /v\.dying !== null && v\.dying > DEATH_KNOCK_SEC && !this\.keepKoVisible/,
  'Guild Raid KO sprites must remain drawable after the death animation')
assert.ok(paintBlock.includes('this.keepKoVisible && !v.unit.alive') && paintBlock.includes('Object.values(v.kit.assets.sam.animations)'),
  'Guild Raid KO sprites must fall back to an available frame when their death clip has no frame')
assert.ok(raidApi.includes('new AbortController()') && raidApi.includes('controller.abort(), 30_000')
  && raidApi.includes('กรุณากดส่งผลอีกครั้ง'),
  'a stalled Guild Raid result request must time out and expose a retryable error')

console.log('✓ battle actor KO cannot strand an action in act')
console.log('✓ Guild Raid KO sprites have animation fallback and projectile watchdog')
console.log('✓ Guild Raid result requests cannot leave an endless verification spinner')
console.log('✓ wave exit has a bounded KO-animation fallback')
