export type BattleSide = 'player' | 'enemy'
export type RangerRole = 'fighter' | 'tank' | 'ranged' | 'support'

export interface RangerDefinition {
  id: string
  name: string
  role: RangerRole
  cost: number
  hp: number
  attack: number
  range: number
  attackInterval: number
  moveSpeed: number
}

export interface BattleUnit extends RangerDefinition {
  uid: string
  side: BattleSide
  x: number
  currentHp: number
  attackTimer: number
}

export interface BattleState {
  elapsed: number
  energy: number
  energyPerSecond: number
  mineLevel: number
  playerBaseHp: number
  enemyBaseHp: number
  units: BattleUnit[]
  status: 'playing' | 'player-won' | 'enemy-won'
}

export const LINE_RANGERS_STARTER_ROSTER: RangerDefinition[] = [
  { id: 'brown_guard', name: 'Brown Guard', role: 'tank', cost: 80, hp: 520, attack: 24, range: 48, attackInterval: 1.25, moveSpeed: 42 },
  { id: 'cony_runner', name: 'Cony Runner', role: 'fighter', cost: 100, hp: 260, attack: 52, range: 52, attackInterval: 0.9, moveSpeed: 66 },
  { id: 'james_archer', name: 'James Archer', role: 'ranged', cost: 140, hp: 190, attack: 44, range: 190, attackInterval: 1.4, moveSpeed: 34 },
  { id: 'sally_medic', name: 'Sally Medic', role: 'support', cost: 160, hp: 220, attack: 18, range: 145, attackInterval: 1.8, moveSpeed: 32 },
]

const FIELD_START = 100
const FIELD_END = 1180
const ENERGY_CAP = 999
const BASE_HP = 3000
const MINE_UPGRADE_COST = [0, 180, 360, 620, 900]

export class LineRangersBattle {
  readonly state: BattleState = {
    elapsed: 0,
    energy: 240,
    energyPerSecond: 18,
    mineLevel: 1,
    playerBaseHp: BASE_HP,
    enemyBaseHp: BASE_HP,
    units: [],
    status: 'playing',
  }

  private nextUid = 1
  private definitions = new Map(LINE_RANGERS_STARTER_ROSTER.map(row => [row.id, row]))

  summon(rangerId: string): boolean {
    if (this.state.status !== 'playing') return false
    const definition = this.definitions.get(rangerId)
    if (!definition || this.state.energy < definition.cost) return false
    this.state.energy -= definition.cost
    this.state.units.push({
      ...definition,
      uid: `p-${this.nextUid++}`,
      side: 'player',
      x: FIELD_START,
      currentHp: definition.hp,
      attackTimer: 0,
    })
    return true
  }

  upgradeMine(): boolean {
    const nextLevel = this.state.mineLevel + 1
    const cost = MINE_UPGRADE_COST[nextLevel - 1]
    if (!cost || this.state.energy < cost || this.state.status !== 'playing') return false
    this.state.energy -= cost
    this.state.mineLevel = nextLevel
    this.state.energyPerSecond = 18 + (nextLevel - 1) * 7
    return true
  }

  spawnEnemy(definition: RangerDefinition, count = 1): void {
    if (this.state.status !== 'playing') return
    for (let i = 0; i < Math.max(0, Math.floor(count)); i++) {
      this.state.units.push({
        ...definition,
        uid: `e-${this.nextUid++}`,
        side: 'enemy',
        x: FIELD_END - i * 34,
        currentHp: definition.hp,
        attackTimer: 0,
      })
    }
  }

  step(deltaSeconds: number): BattleState {
    if (this.state.status !== 'playing' || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return this.state
    // Clamp large background-tab pauses so one frame cannot instantly finish a match.
    const dt = Math.min(deltaSeconds, 0.1)
    this.state.elapsed += dt
    this.state.energy = Math.min(ENERGY_CAP, this.state.energy + this.state.energyPerSecond * dt)

    for (const unit of this.state.units) {
      const direction = unit.side === 'player' ? 1 : -1
      unit.attackTimer = Math.max(0, unit.attackTimer - dt)
      const target = this.findTarget(unit)
      if (target) {
        const distance = Math.abs(target.x - unit.x)
        if (distance <= unit.range) {
          if (unit.attackTimer <= 0) {
            target.currentHp -= unit.attack
            unit.attackTimer = unit.attackInterval
          }
        } else {
          unit.x += direction * unit.moveSpeed * dt
        }
      } else {
        const baseDistance = unit.side === 'player' ? FIELD_END - unit.x : unit.x - FIELD_START
        if (baseDistance <= unit.range) {
          if (unit.attackTimer <= 0) {
            if (unit.side === 'player') this.state.enemyBaseHp -= unit.attack
            else this.state.playerBaseHp -= unit.attack
            unit.attackTimer = unit.attackInterval
          }
        } else {
          unit.x += direction * unit.moveSpeed * dt
        }
      }
    }

    this.state.units = this.state.units.filter(unit => unit.currentHp > 0)
    if (this.state.enemyBaseHp <= 0) this.state.status = 'player-won'
    else if (this.state.playerBaseHp <= 0) this.state.status = 'enemy-won'
    return this.state
  }

  private findTarget(unit: BattleUnit): BattleUnit | undefined {
    const candidates = this.state.units.filter(other =>
      other.side !== unit.side && other.currentHp > 0 &&
      (unit.side === 'player' ? other.x >= unit.x - 8 : other.x <= unit.x + 8),
    )
    candidates.sort((a, b) => Math.abs(a.x - unit.x) - Math.abs(b.x - unit.x))
    return candidates[0]
  }
}

export const LINE_RANGERS_FIELD = { start: FIELD_START, end: FIELD_END, baseHp: BASE_HP }
