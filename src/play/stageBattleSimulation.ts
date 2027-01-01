import type { ActionName, Row, Stats } from '@/lib/rangerConfig'
import { newGameplayEffect, type BattleRulesV1, type GameplayClass } from '@/lib/gameplaySchema'
import { effectiveStats, gearPassives, type GearItem } from '@/lib/gear'

type GameplayEnemy = {
  id: string; assetVariantId: string; names: GameplayClass['names']; stats: GameplayClass['stats']
  normalAttack: GameplayClass['normalAttack']; normalSupport?: GameplayClass['normalSupport']
  skill?: GameplayClass['skill'] | null; skillActivationRate?: number; abilities: GameplayClass['abilities']
}
type GameplayStage = { id: string; chapter: number; order: number; waves: Array<{ enemies: Array<{ enemyId: string; slot: string }> }> }
function enemyAsCombatClass(enemy: GameplayEnemy): GameplayClass {
  return {
    schemaVersion: 1, id: 'enemy:' + enemy.id, characterId: 'enemy:' + enemy.id,
    assetVariantId: enemy.assetVariantId, role: 'enemy', names: enemy.names, stats: enemy.stats,
    normalAttack: { ...enemy.normalAttack, skillGaugeGain: 0 },
    normalSupport: enemy.normalSupport ?? { target: 'singleAlly', animation: 'skill2', effects: [] },
    skillEnabled: !!enemy.skill, usesSkillGauge: false, skillActivationRate: enemy.skillActivationRate ?? 20,
    skill: enemy.skill ?? { name: '', description: '', icon: '', target: { side: 'enemy', count: 1, selector: 'random' }, effects: [newGameplayEffect('damage')] },
    abilities: enemy.abilities,
  }
}
import { Battle, type Unit, type UnitSetup } from './battle'
export { GEAR, GEAR_BY_ID, rollLines } from '@/lib/gear'

export type StageTeamSlot = { classId: string; characterId: string; row: Row; lane: number }
export type PlayerBattleAction = { actorUid: string; action: ActionName; targetUid: string; automated: boolean }
export type StageWaveActionLog = { waveIndex: number; actions: PlayerBattleAction[] }
export type PlayerCharacterLevel = { character_id: string; level: number }

export interface StageReplayInput {
  stage: GameplayStage
  enemies: GameplayEnemy[]
  classes: GameplayClass[]
  rules: BattleRulesV1
  team: StageTeamSlot[]
  characters: PlayerCharacterLevel[]
  actionLogs: StageWaveActionLog[]
  seed: number
  skillResByAsset?: Record<string, number>
  /** Server-authoritative gear captured when the battle challenge starts. */
  gearByCharacter?: Record<string, GearItem[]>
  allowIncomplete?: boolean
}

export interface StageReplayResult {
  winner: 0 | 1
  damageDealt: number
  waves: Array<{ waveIndex: number; turns: number; playerHp: number; playerMaxHp: number; enemyHp: number; enemyMaxHp: number; actionsUsed: number }>
}

type ChargeState = { action: ActionName; targetUid: string; required: number; progress: number }
const SLOT_ORDER = ['front-0', 'front-1', 'back-0', 'back-1', 'back-2'] as const
function slotKey(slot: StageTeamSlot): string { return slot.row + '-' + slot.lane }

export function playerBattleStats(cls: GameplayClass, level: number, skillRes: number, gearItems: GearItem[] = []): Stats {
  const base: Stats = {
    hp: Math.max(1, cls.stats.hp),
    atk: Math.max(0, cls.stats.attack),
    def: 0,
    spd: 100,
    crit: cls.stats.critRate,
    critDmg: cls.stats.critDamage * 100,
    evade: 0,
    hit: cls.stats.hitRate,
    skillEvade: 0,
    skillHit: cls.stats.hitRate,
    skillRes: Math.max(0, skillRes),
    skillDmgRes: 0,
  }
  return effectiveStats(base, level, gearItems)
}

function playerSetup(slot: StageTeamSlot, cls: GameplayClass, level: number, rules: BattleRulesV1, skillRes: number, gearItems: GearItem[] = []): UnitSetup {
  const stats: Stats = {
    hp: Math.max(1, cls.stats.hp),
    atk: Math.max(0, cls.stats.attack),
    def: 0,
    spd: 100,
    crit: cls.stats.critRate,
    critDmg: cls.stats.critDamage * 100,
    evade: 0,
    hit: cls.stats.hitRate,
    skillEvade: 0,
    skillHit: cls.stats.hitRate,
    skillRes: Math.max(0, skillRes),
    skillDmgRes: 0,
  }
  const combatStats = playerBattleStats(cls, level, skillRes, gearItems)
  return {
    rangerId: cls.assetVariantId,
    characterId: cls.characterId,
    classId: cls.id,
    assetVariantId: cls.assetVariantId,
    gameplayClass: cls,
    gameplayRules: rules,
    row: slot.row,
    lane: slot.lane,
    stats: combatStats,
    passives: gearPassives(gearItems),
    level,
  }
}

/** Keep campaign enemy stats identical in the live client and authoritative server replay. */
export function enemyBattleStats(stats: GameplayClass['stats'], skillRes = 0): Stats {
  return {
    hp: Math.max(1, stats.hp),
    atk: Math.max(0, stats.attack),
    def: 0,
    spd: 100,
    crit: stats.critRate,
    critDmg: stats.critDamage * 100,
    evade: 0,
    hit: stats.hitRate,
    skillEvade: 0,
    skillHit: stats.hitRate,
    skillRes: Math.max(0, Number(skillRes) || 0),
    skillDmgRes: 0,
  }
}

function enemySetup(enemy: GameplayEnemy, slot: string, rules: BattleRulesV1, skillResByAsset: Record<string, number> = {}): UnitSetup {
  const [row, laneText] = slot.split('-') as [Row, string]
  const cls = enemyAsCombatClass(enemy)
  const stats = enemyBattleStats(cls.stats, skillResByAsset[enemy.assetVariantId] ?? 0)
  return {
    rangerId: enemy.assetVariantId,
    characterId: cls.characterId,
    classId: cls.id,
    assetVariantId: enemy.assetVariantId,
    gameplayClass: cls,
    gameplayRules: rules,
    row,
    lane: Number(laneText),
    stats,
    passives: [],
    level: 1,
  }
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

export function simulateStageBattle(input: StageReplayInput): StageReplayResult {
  const { stage, enemies, classes, rules, team, characters, actionLogs, seed } = input
  assert(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff, 'invalid battle seed')
  assert(Array.isArray(stage.waves) && stage.waves.length > 0, 'stage has no waves')
  assert(team.length >= 1 && team.length <= 3, 'team size must be 1..3')
  assert(actionLogs.length === stage.waves.length, 'one action log is required for each wave')
  const owned = new Map(characters.map(row => [row.character_id, Math.max(1, Math.min(60, Math.floor(row.level || 1)))]))
  const seenCharacters = new Set<string>()
  const seenSlots = new Set<string>()
  const playerSetups = team.map(slot => {
    assert(SLOT_ORDER.includes(slotKey(slot) as typeof SLOT_ORDER[number]), 'invalid team slot')
    assert(!seenSlots.has(slotKey(slot)), 'duplicate team slot')
    assert(!seenCharacters.has(slot.characterId), 'duplicate character in team')
    seenSlots.add(slotKey(slot))
    seenCharacters.add(slot.characterId)
    const level = owned.get(slot.characterId)
    assert(level !== undefined, 'character is not owned')
    const cls = classes.find(row => row.id === slot.classId)
    assert(cls && cls.characterId === slot.characterId, 'class does not belong to selected character')
    const skillRes = Number(input.skillResByAsset?.[cls.assetVariantId] ?? 0)
    return playerSetup(slot, cls, level, rules, skillRes, input.gearByCharacter?.[slot.characterId] ?? [])
  }).sort((a, b) => SLOT_ORDER.indexOf((a.row + '-' + a.lane) as typeof SLOT_ORDER[number]) - SLOT_ORDER.indexOf((b.row + '-' + b.lane) as typeof SLOT_ORDER[number]))

  const enemyById = new Map(enemies.map(enemy => [enemy.id, enemy]))
  const waveResults: StageReplayResult['waves'] = []
  let carryHp: Map<string, number> | null = null
  let carryGauge = 0
  let finalDamage = 0

  for (let waveIndex = 0; waveIndex < stage.waves.length; waveIndex++) {
    const wave = stage.waves[waveIndex]
    const waveLog = actionLogs[waveIndex]
    assert(waveLog.waveIndex === waveIndex && Array.isArray(waveLog.actions), 'wave action log order is invalid')
    assert(waveLog.actions.length <= 1000, 'too many player actions')
    const enemySetups = wave.enemies.map(entry => {
      const enemy = enemyById.get(entry.enemyId)
      assert(enemy, 'unknown stage enemy: ' + entry.enemyId)
      assert(SLOT_ORDER.includes(entry.slot as typeof SLOT_ORDER[number]), 'invalid enemy slot')
      return enemySetup(enemy, entry.slot, rules, input.skillResByAsset)
    })
    assert(enemySetups.length > 0 && enemySetups.length <= 5, 'invalid enemy wave size')
    const battle = new Battle([playerSetups, enemySetups], (seed + waveIndex) >>> 0)
    if (carryHp) {
      for (const unit of battle.units.filter(row => row.team === 0)) {
        const hp = carryHp.get(unit.uid)
        if (hp !== undefined) {
          unit.hp = Math.max(0, Math.min(unit.maxHp, hp))
          unit.alive = unit.hp > 0
        }
      }
      battle.gameplayGauge[0] = carryGauge
    }

    const charges = new Map<string, ChargeState>()
    let actionIndex = 0
    const replayDiagnostic = (actor: Unit | null = null, details: Record<string, unknown> = {}) => JSON.stringify({
      waveIndex,
      actionIndex,
      actorUid: actor?.uid ?? null,
      phaseTeam: battle.gameplayPhase,
      eligiblePlayerActors: battle.gameplayActorChoices(0).map(unit => unit.uid),
      playerGauge: battle.gameplayGauge[0],
      enemyGauge: battle.gameplayGauge[1],
      playerUnits: battle.units.filter(unit => unit.team === 0).map(unit => ({
        uid: unit.uid, alive: unit.alive, hp: unit.hp,
        statuses: unit.statuses.map(status => status.gameplayType ?? status.type),
      })),
      enemyUnits: battle.units.filter(unit => unit.team === 1).map(unit => ({
        uid: unit.uid, alive: unit.alive, hp: unit.hp,
        statuses: unit.statuses.map(status => status.gameplayType ?? status.type),
      })),
      ...details,
    })
    let guard = 0
    let endedByTimeout = false
    while (!battle.over && guard++ < 2000) {
      let actor = battle.nextActor()
      if (!actor) break
      // Client AUTO logs the actor it actually dispatched. In Gameplay V1,
      // any unacted player unit may be selected within the current player phase.
      // Reconcile that recorded choice before beginTurn so a harmless ordering
      // difference cannot reject a legitimate clear or tick the wrong actor.
      const recorded = actor.team === 0 ? waveLog.actions[actionIndex] : undefined
      if (recorded && battle.usesGameplayPhases) {
        const selected = battle.gameplayActorChoices(0).find(unit => unit.uid === recorded.actorUid)
        if (selected) actor = selected
      }
      const start = battle.beginTurn(actor)
      if (battle.over) break
      if (start.killed || start.stunned || !actor.alive) {
        battle.endTurn(actor)
        continue
      }

      if (actor.team === 0) {
        const entry = waveLog.actions[actionIndex]
        if (!entry) {
          // A live battle can finish resolving an already-dispatched manual or
          // AUTO action after its final log entry was captured. Once at least one
          // real player action is present, complete only the missing tail with
          // deterministic server-legal actions. Empty logs remain rejected, and
          // this never grants unavailable skills or accepts a forged actor/target.
          if (input.allowIncomplete) {
            // A legitimate three-minute timeout can occur before the first
            // player action is recorded (for example, a manual/paused round).
            // Preserve the attempt with zero damage rather than rejecting it.
            endedByTimeout = true
            break
          }
          assert(waveLog.actions.length > 0, 'missing player action in replay: ' + replayDiagnostic(actor, { recordedActionCount: waveLog.actions.length }))
          const fallbackPlan = battle.planAuto(actor)
          assert(fallbackPlan, 'server replay produced no legal fallback action')
          battle.perform(actor, fallbackPlan)
          battle.endTurn(actor)
          if (input.allowIncomplete && actionIndex >= waveLog.actions.length) { endedByTimeout = true; break }
          continue
        }
        actionIndex += 1
        // The live AUTO controller calls planAuto before executing and recording its choice.
        // Even though the server replays the recorded action/target (never a fresh AI choice),
        // it must consume the same RNG draws or later enemy turns drift and valid wins can fail.
        // AUTO can emit a duplicate/stale actor record after its animation queue
        // advances. If that actor has already acted in this phase, resolve this
        // AUTO tick for the server's currently eligible actor instead of rejecting
        // an otherwise valid clear. Manual logs remain strictly actor-ordered.
        const autoPlan = entry.automated ? battle.planAuto(actor) : null
        const actionIsValid = entry.action === 'attack' || entry.action === 'skill1' || entry.action === 'skill2'
        const recordedTarget = battle.unit(entry.targetUid)
        const recoverAutomatedTick = entry.automated && (
          entry.actorUid !== actor.uid
          || !actionIsValid
          || !battle.canUse(actor, entry.action)
          || !recordedTarget
        )
        if (recoverAutomatedTick) {
          assert(autoPlan, 'AUTO replay could not recover stale actor action: ' + replayDiagnostic(actor, {
            recordedActorUid: entry.actorUid,
            recordedAction: entry.action,
            recordedTargetUid: entry.targetUid,
            automated: true,
          }))
          battle.perform(actor, autoPlan)
          battle.endTurn(actor)
          if (input.allowIncomplete && actionIndex >= waveLog.actions.length) { endedByTimeout = true; break }
          continue
        }
        if (!entry.automated) {
          // A manual action is still replayed as the exact submitted action and target.
          // When client/server phase ordering differs, bind it to the server's current
          // eligible player actor, but only if the recorded UID belongs to this player's
          // roster. Action availability and target legality are validated below.
          const recordedActor = battle.unit(entry.actorUid)
          assert(recordedActor?.team === 0, 'recorded player actor does not exist: ' + replayDiagnostic(actor, { recordedActorUid: entry.actorUid, automated: false }))
        }
        assert(actionIsValid, 'invalid player action')
        // AUTO decisions are deterministic from the authoritative battle state.
        // Always execute the server's freshly computed plan, not a stale-but-still-
        // legal client action/target. Previously only invalid AUTO records were
        // recovered; a valid stale action could silently desynchronize every later
        // RNG draw and turn, causing the server to declare a visible client win lost.
        // Manual actions remain bound to the exact submitted action and target.
        if (entry.automated) {
          assert(autoPlan, 'AUTO replay produced no legal plan: ' + replayDiagnostic(actor, {
            recordedAction: entry.action,
            recordedTargetUid: entry.targetUid,
          }))
          battle.perform(actor, autoPlan)
          battle.endTurn(actor)
          if (input.allowIncomplete && actionIndex >= waveLog.actions.length) { endedByTimeout = true; break }
          continue
        }
        const action = entry.action
        if (!battle.canUse(actor, action)) {
          // Never grant an unavailable manual skill. Recover only the affected
          // tick with a deterministic server-legal action rather than rejecting
          // an otherwise completed battle.
          const fallbackPlan = battle.planAuto(actor)
          assert(fallbackPlan, 'unavailable player action has no legal fallback: ' + replayDiagnostic(actor, {
            requestedAction: action,
            automated: false,
            canUse: false,
            gauge: battle.gameplayGauge[actor.team],
            gaugeMax: battle.gameplayGaugeMax(actor),
            usesSkillGauge: actor.gameplayClass?.usesSkillGauge !== false,
            skillEnabled: actor.gameplayClass?.skillEnabled !== false,
            silenced: battle.has(actor, 'silence'),
          }))
          battle.perform(actor, fallbackPlan)
          battle.endTurn(actor)
          if (input.allowIncomplete && actionIndex >= waveLog.actions.length) { endedByTimeout = true; break }
          continue
        }
        const selectable = battle.selectableTargets(actor, action)
        assert(recordedTarget, 'player target does not exist: ' + replayDiagnostic(actor, { action, targetUid: entry.targetUid }))
        const target = selectable.includes(recordedTarget)
          ? recordedTarget
          : !recordedTarget.alive
            ? selectable[0]
            : undefined
        assert(target, 'player target is not selectable: ' + replayDiagnostic(actor, { action, targetUid: entry.targetUid, targetAlive: recordedTarget.alive, selectableTargetUids: selectable.map(unit => unit.uid), automated: false }))
        battle.perform(actor, { action, target })
        battle.endTurn(actor)
        if (input.allowIncomplete && actionIndex >= waveLog.actions.length) { endedByTimeout = true; break }
        continue
      }

      const charge = charges.get(actor.uid)
      if (charge) {
        const targets = battle.selectableTargets(actor, charge.action)
        const locked = battle.unit(charge.targetUid)
        const target = locked?.alive && targets.includes(locked) ? locked : battle.autoPlanTarget(actor, charge.action)
        if (!target) {
          charges.delete(actor.uid)
          battle.endTurn(actor)
          continue
        }
        charge.progress += 1
        if (charge.progress >= charge.required) {
          charges.delete(actor.uid)
          battle.perform(actor, { action: charge.action, target })
        }
        battle.endTurn(actor)
        continue
      }

      const plan = battle.planAuto(actor)
      if (!plan) {
        battle.endTurn(actor)
        continue
      }
      const chargeTurns = plan.caster ? 0 : battle.enemyChargeTurns(actor, plan.action)
      if (chargeTurns > 0) {
        charges.set(actor.uid, { action: plan.action, targetUid: plan.target.uid, required: chargeTurns, progress: 1 })
        battle.endTurn(actor)
        continue
      }
      battle.perform(actor, plan)
      battle.endTurn(actor)
    }

    assert(guard < 2000 && (battle.over || endedByTimeout), 'battle replay did not finish: ' + replayDiagnostic(null, { guard, winner: battle.winner, turn: battle.turn, endedByTimeout }))
    // The live AUTO controller can enqueue/record another player action while
    // the final hit is resolving. Once the authoritative battle is over, those
    // trailing records cannot affect the result; validate their shape/identity
    // and safely ignore them instead of rejecting a legitimate clear.
    const trailingActions = waveLog.actions.slice(actionIndex)
    const playerUids = new Set(battle.units.filter(row => row.team === 0).map(row => row.uid))
    const invalidTrailingActions = trailingActions.filter(entry =>
      !playerUids.has(entry.actorUid)
      || (entry.action !== 'attack' && entry.action !== 'skill1' && entry.action !== 'skill2')
      || typeof entry.targetUid !== 'string'
      || !battle.unit(entry.targetUid)
      || typeof entry.automated !== 'boolean'
    )
    assert(invalidTrailingActions.length === 0, 'invalid trailing player actions in replay: ' + replayDiagnostic(null, {
      trailingActionCount: trailingActions.length,
      invalidTrailingActions: invalidTrailingActions.map(entry => ({ actorUid: entry.actorUid, action: entry.action, targetUid: entry.targetUid, automated: entry.automated })),
    }))
    const playerUnits = battle.units.filter(row => row.team === 0)
    const enemyUnits = battle.units.filter(row => row.team === 1)
    const playerHp = playerUnits.reduce((sum, row) => sum + (row.alive ? row.hp : 0), 0)
    const playerMaxHp = playerUnits.reduce((sum, row) => sum + row.maxHp, 0)
    const enemyHp = enemyUnits.reduce((sum, row) => sum + (row.alive ? row.hp : 0), 0)
    const enemyMaxHp = enemyUnits.reduce((sum, row) => sum + row.maxHp, 0)
    finalDamage += battle.damageDealt[0]
    waveResults.push({ waveIndex, turns: battle.turn, playerHp, playerMaxHp, enemyHp, enemyMaxHp, actionsUsed: actionIndex })
    if (battle.over && battle.winner !== 0) return { winner: battle.winner ?? 1, damageDealt: finalDamage, waves: waveResults }
    carryHp = new Map(playerUnits.map(row => [row.uid, row.hp]))
    carryGauge = battle.gameplayGauge[0]
  }

  return { winner: 0, damageDealt: finalDamage, waves: waveResults }
}
