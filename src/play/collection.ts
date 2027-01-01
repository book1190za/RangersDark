// ====================================================
// collection.ts — ของที่ผู้เล่นมี: เลเวลฮีโร่ · ฮีโร่ที่ชอบ (กดดาว) · เซ็ตทีม · ด่านเนื้อเรื่อง · ซีซั่นพาส · กระเป๋าอุปกรณ์ · อุปกรณ์ที่ฮีโร่ใส่อยู่
//
// localStorage 'lr:collection' is a UI cache and legacy backup, not the authority for account-owned items.
// Server RPCs verify hero ownership, progression, inventory, gear ownership, equipment and enhancement.
// Legacy local-only gear is retained for display but cannot be equipped or enhanced until verified by the server.
// ทุกหน้าที่ใช้ข้อมูลนี้ (หน้าฮีโร่ · กระเป๋า · จอดวล) อ่านจาก store เดียวกัน แก้ที่ไหนเห็นทุกที่
// ====================================================

import { useEffect, useState } from 'react'
import {
  GEAR_BY_ID, clampHeroLevel, effectiveStats, gearPassives, rollLines,
  type GearItem, type GearSlot,
} from '@/lib/gear'
import type { RangerConfig, Stats } from '@/lib/rangerConfig'
import type { PassiveDef } from '@/lib/passives'
import { ui } from './uiText'
import { clampPassLevel } from '@/lib/seasonPass'
import { loadProfile, saveProfile } from './profile'
import { starterCharactersToGrant } from './starterCharacters'

export const COPIES_PER_GEAR = 5
/** จัดเซ็ตทีมได้สูงสุดกี่ทีม */
export const MAX_TEAMS = 10
export const TEAM_NAME_MAX = 20

/** ช่องในทีม (ตรงกับ TeamBuilder: แถวหน้า 2 · แถวหลัง 3 · แถวพิเศษ 2) — ว่าง = null */
export const TEAM_KEYS = ['front-0', 'front-1', 'back-0', 'back-1', 'back-2', 'sup-0', 'sup-1'] as const
export type TeamKey = typeof TEAM_KEYS[number]
export type TeamSlotMap = Record<TeamKey, string | null>
export const emptySlots = (): TeamSlotMap => Object.fromEntries(TEAM_KEYS.map(k => [k, null])) as TeamSlotMap

/** ความคืบหน้าโหมดเนื้อเรื่อง */
export interface StoryProgress {
  /** ด่านที่ผ่านแล้ว — ไม่มีคะแนนดาว */
  cleared: string[]
  /** ด่านที่เล่นอนิเมชั่นปลดล็อคไปแล้ว (เข้าแผนที่ครั้งต่อไปจะวนลูปเลย ไม่เล่นซ้ำ) */
  opened: string[]
  /** ด่านที่ตัวละครยืนอยู่บนแผนที่ */
  at: string | null
  /** เซ็ตทีมที่เลือกไว้ล่าสุดในหน้าด่าน */
  team: string | null
}
const emptyStory = (): StoryProgress => ({ cleared: [], opened: [], at: null, team: null })

/** ซีซั่นพาส: เลเวล 1–60 · ปลดล็อคพรีเมียมแล้วไหม · ช่องที่รับไปแล้ว ("f12" / "p30") */
export interface PassProgress { level: number; premium: boolean; claimed: string[] }
const emptyPass = (): PassProgress => ({ level: 1, premium: false, claimed: [] })

/** เซ็ตทีมที่จัดไว้ — เลือกใช้ได้ตอนเข้าโหมดต่างๆ */
export interface TeamPreset {
  id: string
  /** ว่าง = ใช้ชื่ออัตโนมัติ "ทีม n" ตามภาษา */
  name: string
  slots: TeamSlotMap
}

export interface Collection {
  v: 1
  /** เลเวลฮีโร่ (ไม่มี = Lv.1) */
  levels: Record<string, number>
  /** EXP ที่สะสมในเลเวลปัจจุบันของฮีโร่ */
  heroExp: Record<string, number>
  /** ไอเทม EXP สำหรับเพิ่มเลเวล */
  expItems: number
  enhanceStones: number
  advancedEnhanceStones: number
  /** ฮีโร่ที่กดดาวไว้ (เรียงตามลำดับที่กด) */
  favorites: string[]
  /** เซ็ตทีม (เรียงตามลำดับที่สร้าง) */
  teams: TeamPreset[]
  story: StoryProgress
  pass: PassProgress
  gear: GearItem[]
  /** UID ของอุปกรณ์ที่ยืนยันว่ามีอยู่บนเซิร์ฟเวอร์ */
  serverGearUids?: string[]
  /** ฮีโร่ → ช่อง → uid ของอุปกรณ์ */
  equip: Record<string, Partial<Record<GearSlot, string>>>
  /** Unlocked gameplay characters, keyed by gameplayCharacter.id. */
  ownedCharacters: string[]
}

const KEY = 'lr:collection'

/** ของเริ่มต้น: ทุกแบบ แบบละ 5 ชิ้น · ค่าสุ่มผูกกับ uid จึงได้ผลเดิมทุกครั้ง */
export function starterCollection(): Collection {
  return { v: 1, levels: {}, heroExp: {}, expItems: 0, enhanceStones: 0, advancedEnhanceStones: 0, favorites: [], teams: [], story: emptyStory(), pass: emptyPass(), gear: [], serverGearUids: [], equip: {}, ownedCharacters: [] }
}

function load(): Collection {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Collection | null
    if (raw && raw.v === 1 && Array.isArray(raw.gear)) {
      // ของที่แบบถูกลบไปแล้ว → ทิ้ง · ช่องที่ชี้ไปของที่ไม่มีแล้ว → ล้าง
      const gear = raw.gear.filter(g => GEAR_BY_ID[g.tpl])
      const have = new Set(gear.map(g => g.uid))
      const equip: Collection['equip'] = {}
      for (const [id, slots] of Object.entries(raw.equip ?? {})) {
        const kept = Object.fromEntries(Object.entries(slots).filter(([, uid]) => uid && have.has(uid)))
        if (Object.keys(kept).length) equip[id] = kept
      }
      // ไฟล์ก่อนมีระบบดาว → ยังไม่มี favorites
      const favorites = Array.isArray(raw.favorites) ? raw.favorites.filter(x => typeof x === 'string') : []
      // ไฟล์ก่อนมีเซ็ตทีม → ยังไม่มี teams · ช่องที่ไม่รู้จักถูกตัดทิ้ง
      const teams = Array.isArray(raw.teams)
        ? raw.teams.filter(t => t && typeof t.id === 'string').map(t => ({
          id: t.id,
          name: typeof t.name === 'string' ? t.name.slice(0, TEAM_NAME_MAX) : '',
          slots: Object.fromEntries(TEAM_KEYS.map(k => [k, typeof t.slots?.[k] === 'string' ? t.slots[k] : null])) as TeamSlotMap,
        }))
        : []
      // ไฟล์ก่อนมีโหมดเนื้อเรื่อง → เริ่มใหม่
      const st = raw.story
      const story: StoryProgress = st && typeof st === 'object'
        ? {
          cleared: Array.isArray((st as unknown as { cleared?: unknown }).cleared)
            ? (st as unknown as { cleared: unknown[] }).cleared.filter((x): x is string => typeof x === 'string')
            : Object.entries((st as unknown as { stars?: Record<string, unknown> }).stars ?? {}).filter(([, value]) => typeof value === 'number' && value > 0).map(([id]) => id),
          opened: Array.isArray(st.opened) ? st.opened.filter(x => typeof x === 'string') : [],
          at: typeof st.at === 'string' ? st.at : null,
          team: typeof st.team === 'string' ? st.team : null,
        }
        : emptyStory()
      const ps = raw.pass
      const pass: PassProgress = ps && typeof ps === 'object'
        ? { level: clampPassLevel(ps.level), premium: ps.premium === true, claimed: Array.isArray(ps.claimed) ? ps.claimed.filter(x => typeof x === 'string') : [] }
        : emptyPass()
      return { v: 1, levels: raw.levels ?? {}, heroExp: raw.heroExp && typeof raw.heroExp === 'object' ? raw.heroExp : {}, expItems: Math.max(0, Math.floor(Number(raw.expItems) || 0)), enhanceStones: Math.max(0, Math.floor(Number(raw.enhanceStones) || 0)), advancedEnhanceStones: Math.max(0, Math.floor(Number(raw.advancedEnhanceStones) || 0)), favorites, teams, story, pass, gear, serverGearUids: Array.isArray(raw.serverGearUids) ? raw.serverGearUids.filter(x => typeof x === 'string') : [], equip, ownedCharacters: Array.isArray(raw.ownedCharacters) ? raw.ownedCharacters.filter(x => typeof x === 'string') : [] }
    }
  } catch { /* ไม่มีค่าที่จำไว้ → ของเริ่มต้น */ }
  return starterCollection()
}

// ── store เดียวทั้งเกม ──
let state: Collection = load()
const listeners = new Set<(c: Collection) => void>()

export const getCollection = (): Collection => state

function commit(next: Collection): void {
  state = next
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* จำไม่ได้ก็เล่นได้ */ }
  for (const fn of listeners) fn(next)
}

/** คอมโพเนนต์ที่เรียกจะรีเรนเดอร์เมื่อของเปลี่ยน */
export function useCollection(): Collection {
  const [c, setC] = useState<Collection>(state)
  useEffect(() => {
    listeners.add(setC)
    setC(state)
    return () => { listeners.delete(setC) }
  }, [])
  return c
}

// ── อ่าน ──

export const heroLevel = (c: Collection, id: string): number => clampHeroLevel(c.levels[id] ?? 1)
export const heroExp = (c: Collection, id: string): number => Math.max(0, Math.floor(c.heroExp[id] ?? 0))
export const heroExpToNext = (level: number): number => 100 + Math.max(1, Math.min(59, level)) * 50
export const isFavorite = (c: Collection, id: string): boolean => c.favorites.includes(id)
export const itemByUid = (c: Collection, uid: string | undefined): GearItem | undefined =>
  uid ? c.gear.find(g => g.uid === uid) : undefined

/** อุปกรณ์ที่ฮีโร่ตัวนี้ใส่อยู่ */
export function equippedItems(c: Collection, id: string): GearItem[] {
  const slots = c.equip[id] ?? {}
  return Object.values(slots).map(uid => itemByUid(c, uid)).filter((g): g is GearItem => !!g)
}

/** ชิ้นนี้ใส่อยู่กับใคร (ไม่มี = null) */
export function ownerOf(c: Collection, uid: string): string | null {
  for (const [id, slots] of Object.entries(c.equip)) if (Object.values(slots).includes(uid)) return id
  return null
}

/** ค่าพลังจริงของฮีโร่ในคลังของผู้เล่น (เลเวล + อุปกรณ์ + เซ็ต) */
export function heroStats(c: Collection, id: string, config: Pick<RangerConfig, 'stats' | 'element'>): Stats {
  return effectiveStats(config.stats, heroLevel(c, id), equippedItems(c, id), config.element)
}

/** พาสซีฟทั้งหมด = ของประจำตัว + โบนัสเซ็ต */
export function heroPassives(c: Collection, id: string, own: PassiveDef[] | undefined): PassiveDef[] {
  return [...(own ?? []), ...gearPassives(equippedItems(c, id))]
}


/** Grant the fixed Brown, Cony and James starter trio without removing existing ownership. */
export function ensureStarterCharacters(ids: string[]): void {
  const missing = starterCharactersToGrant(ids, state.ownedCharacters)
  if (!missing.length) return
  commit({ ...state, ownedCharacters: [...state.ownedCharacters, ...missing] })
}
export const ownsCharacter = (c: Collection, id: string): boolean => c.ownedCharacters.includes(id)

/** Replace progression caches with the authenticated server snapshot; keep local-only cosmetic/team settings intact. */
export function backupLegacyCollection(): void {
  try {
    const backupKey = 'lr:legacy-collection-before-server'
    const raw = localStorage.getItem(KEY)
    if (raw && !localStorage.getItem(backupKey)) localStorage.setItem(backupKey, raw)
  } catch { /* keep the server snapshot usable even if local backup storage is unavailable */ }
}

export function applyServerCollection(
  characters: Array<{ character_id: string; level: number; exp: number }>,
  inventory: Array<{ item_id: string; quantity: number }>,
  classToCharacter: Record<string, string>,
): void {
  backupLegacyCollection()
  const owned = new Map(characters.map(row => [row.character_id, row]))
  const levels: Record<string, number> = {}
  const heroExp: Record<string, number> = {}
  for (const [classId, characterId] of Object.entries(classToCharacter)) {
    const row = owned.get(characterId)
    if (!row) continue
    levels[classId] = clampHeroLevel(row.level)
    heroExp[classId] = Math.max(0, Math.floor(Number(row.exp) || 0))
  }
  const quantity = (id: string) => Math.max(0, Math.floor(Number(inventory.find(row => row.item_id === id)?.quantity) || 0))
  commit({
    ...state,
    levels,
    heroExp,
    expItems: quantity('exp_tome'),
    enhanceStones: quantity('basic_stone'),
    advancedEnhanceStones: quantity('advanced_stone'),
    ownedCharacters: characters.map(row => row.character_id),
  })
}
export function applyServerGear(
  serverGear: GearItem[],
  equipment: Array<{ character_id: string; slot: GearSlot; gear_uid: string }>,
  inventory: Array<{ item_id: string; quantity: number }>,
  classToCharacter: Record<string, string>,
): void {
  backupLegacyCollection()
  const previousServerUids = new Set(state.serverGearUids ?? [])
  const nextServerUids = new Set(serverGear.map(item => item.uid))
  // Keep old local gear visible as read-only legacy inventory; never silently discard it.
  const legacyGear = state.gear.filter(item => !previousServerUids.has(item.uid) && !nextServerUids.has(item.uid))
  const characterToClasses = new Map<string, string[]>()
  for (const [classId, characterId] of Object.entries(classToCharacter)) {
    const classes = characterToClasses.get(characterId) ?? []
    classes.push(classId)
    characterToClasses.set(characterId, classes)
  }
  const nextEquip: Collection['equip'] = {}
  // Preserve local-only legacy equipment mappings, then mirror authoritative gear
  // to every playable class variant backed by the same canonical character.
  for (const [classId, slots] of Object.entries(state.equip)) {
    const kept: Partial<Record<GearSlot, string>> = {}
    for (const slot of ['weapon', 'armor', 'acc'] as GearSlot[]) {
      const uid = slots[slot]
      if (uid && legacyGear.some(item => item.uid === uid)) kept[slot] = uid
    }
    if (Object.keys(kept).length) nextEquip[classId] = kept
  }
  for (const item of equipment) {
    for (const classId of characterToClasses.get(item.character_id) ?? []) {
      nextEquip[classId] = { ...(nextEquip[classId] ?? {}), [item.slot]: item.gear_uid }
    }
  }
  const quantity = (id: string) => Math.max(0, Math.floor(Number(inventory.find(item => item.item_id === id)?.quantity) || 0))
  commit({
    ...state,
    gear: [...serverGear, ...legacyGear],
    serverGearUids: [...nextServerUids],
    equip: nextEquip,
    expItems: quantity('exp_tome'),
    enhanceStones: quantity('basic_stone'),
    advancedEnhanceStones: quantity('advanced_stone'),
  })
}

export function applyServerHeroExp(
  character: { character_id: string; level: number; exp: number },
  inventory: Array<{ item_id: string; quantity: number }>,
  classToCharacter: Record<string, string>,
): void {
  const classId = Object.entries(classToCharacter).find(([, characterId]) => characterId === character.character_id)?.[0]
  const quantity = (id: string) => Math.max(0, Math.floor(Number(inventory.find(item => item.item_id === id)?.quantity) || 0))
  commit({
    ...state,
    levels: classId ? { ...state.levels, [classId]: clampHeroLevel(character.level) } : state.levels,
    heroExp: classId ? { ...state.heroExp, [classId]: Math.max(0, Math.floor(Number(character.exp) || 0)) } : state.heroExp,
    expItems: quantity('exp_tome'),
    enhanceStones: quantity('basic_stone'),
    advancedEnhanceStones: quantity('advanced_stone'),
  })
}

export function unlockCharacter(id: string): boolean {
  if (state.ownedCharacters.includes(id)) return false
  commit({ ...state, ownedCharacters: [...state.ownedCharacters, id] })
  return true
}

// ── เขียน ──

export function setHeroLevel(id: string, lv: number): void {
  const level = clampHeroLevel(lv)
  commit({ ...state, levels: { ...state.levels, [id]: level }, heroExp: { ...state.heroExp, [id]: 0 } })
}

/** รับ EXP จากการผ่านด่าน; เลเวลอัปอัตโนมัติจนถึง Lv.60 */
export function grantHeroExp(id: string, amount: number): number {
  if (!id || !Number.isFinite(amount) || amount <= 0) return 0
  let level = heroLevel(state, id)
  if (level >= 60) return 0
  let exp = heroExp(state, id) + Math.floor(amount)
  const gained = exp
  while (level < 60 && exp >= heroExpToNext(level)) { exp -= heroExpToNext(level); level++ }
  if (level >= 60) exp = 0
  commit({ ...state, levels: { ...state.levels, [id]: level }, heroExp: { ...state.heroExp, [id]: exp } })
  return gained
}

/** ไอเทม EXP: ได้จากการผ่านด่าน ใช้เพิ่ม EXP 250 ให้ฮีโร่หนึ่งตัว */
export function addExpItems(amount = 1): void {
  const n = Math.max(0, Math.floor(amount))
  if (n) commit({ ...state, expItems: state.expItems + n })
}
export function useHeroExpItem(id: string): boolean {
  if (!id || state.expItems <= 0 || heroLevel(state, id) >= 60) return false
  const next = { ...state, expItems: state.expItems - 1 }
  state = next
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* เล่นต่อได้แม้บันทึกไม่ได้ */ }
  for (const fn of listeners) fn(next)
  grantHeroExp(id, 250)
  return true
}

/** กดดาว = เพิ่มเป็นฮีโร่ที่ชอบ · กดอีกที = เอาออก */
export function toggleFavorite(id: string): void {
  const favorites = state.favorites.includes(id) ? state.favorites.filter(x => x !== id) : [...state.favorites, id]
  commit({ ...state, favorites })
}

export interface GearEnhancementQuote {
  currentLevel: number
  targetLevel: number
  gold: number
  basicStones: number
  advancedStones: number
  successRate: number
  capped: boolean
}
export type GearEnhancementResult =
  | { ok: true; success: boolean; level: number; quote: GearEnhancementQuote }
  | { ok: false; success: false; level: number; quote: GearEnhancementQuote | null; reason: 'missing-item' | 'max-level' | 'not-enough-gold' | 'not-enough-stones' }

export function gearEnhancementQuote(uid: string): GearEnhancementQuote | null {
  const item = itemByUid(state, uid)
  if (!item) return null
  const targetLevel = item.level + 1
  const capped = targetLevel > 20
  const level = Math.min(20, targetLevel)
  return {
    currentLevel: item.level, targetLevel: level, capped,
    gold: capped ? 0 : 250 + level * level * 100,
    basicStones: capped || level >= 11 ? 0 : 1,
    advancedStones: !capped && level >= 11 ? 1 : 0,
    successRate: level <= 5 ? 1 : level <= 10 ? 0.85 : level <= 15 ? 0.65 : 0.45,
  }
}

/** Transaction: one level only; failure consumes the quoted resources but never downgrades or destroys gear. */
export function enhanceGear(uid: string, random: () => number = Math.random): GearEnhancementResult {
  const item = itemByUid(state, uid)
  const quote = gearEnhancementQuote(uid)
  if (!item || !quote) return { ok: false, success: false, level: 0, quote: null, reason: 'missing-item' }
  if (quote.capped) return { ok: false, success: false, level: item.level, quote, reason: 'max-level' }
  const profile = loadProfile()
  if (profile.gold < quote.gold) return { ok: false, success: false, level: item.level, quote, reason: 'not-enough-gold' }
  if (state.enhanceStones < quote.basicStones || state.advancedEnhanceStones < quote.advancedStones) {
    return { ok: false, success: false, level: item.level, quote, reason: 'not-enough-stones' }
  }
  const success = random() < quote.successRate
  profile.gold -= quote.gold
  saveProfile(profile)
  commit({
    ...state,
    enhanceStones: state.enhanceStones - quote.basicStones,
    advancedEnhanceStones: state.advancedEnhanceStones - quote.advancedStones,
    gear: state.gear.map(g => g.uid === uid && success ? { ...g, level: quote.targetLevel } : g),
  })
  return { ok: true, success, level: success ? quote.targetLevel : item.level, quote }
}

export function addEnhancementMaterials(basic = 0, advanced = 0): void {
  const b = Math.max(0, Math.floor(Number(basic) || 0))
  const a = Math.max(0, Math.floor(Number(advanced) || 0))
  if (b || a) commit({ ...state, enhanceStones: state.enhanceStones + b, advancedEnhanceStones: state.advancedEnhanceStones + a })
}

/** ใส่อุปกรณ์ — ถ้าชิ้นนี้อยู่กับฮีโร่ตัวอื่น ถอดออกจากตัวนั้นก่อน · ของเดิมในช่องกลับเข้ากระเป๋า */
export function equipGear(id: string, uid: string): void {
  const item = itemByUid(state, uid)
  if (!item) return
  const slot = GEAR_BY_ID[item.tpl].slot
  const equip: Collection['equip'] = {}
  for (const [h, slots] of Object.entries(state.equip)) {
    const kept = Object.fromEntries(Object.entries(slots).filter(([, u]) => u !== uid))
    if (Object.keys(kept).length) equip[h] = kept
  }
  equip[id] = { ...(equip[id] ?? {}), [slot]: uid }
  commit({ ...state, equip })
}

export function unequipGear(id: string, slot: GearSlot): void {
  const slots = { ...(state.equip[id] ?? {}) }
  delete slots[slot]
  const equip = { ...state.equip }
  if (Object.keys(slots).length) equip[id] = slots
  else delete equip[id]
  commit({ ...state, equip })
}

// ── เซ็ตทีม ──

/** ชื่อทีม — ยังไม่ตั้ง = "ทีม n" ตามภาษา */
export const teamName = (t: TeamPreset, index: number): string =>
  t.name.trim() || ui('teamDefaultName', { n: String(index + 1) })

/** เพิ่มทีมว่างต่อท้าย · เกินเพดานแล้ว = ไม่เพิ่ม (คืน null) */
let teamIdCounter = 0

export function addTeam(): string | null {
  if (state.teams.length >= MAX_TEAMS) return null
  let id = ''
  do {
    teamIdCounter += 1
    id = `t${Date.now().toString(36)}${teamIdCounter.toString(36)}`
  } while (state.teams.some(team => team.id === id))
  commit({ ...state, teams: [...state.teams, { id, name: '', slots: emptySlots() }] })
  return id
}

export function renameTeam(id: string, name: string): void {
  commit({ ...state, teams: state.teams.map(t => (t.id === id ? { ...t, name: name.slice(0, TEAM_NAME_MAX) } : t)) })
}

/**
 * ใส่ฮีโร่ลงช่อง (null = ถอดออก) · ทีมเดียวกันห้ามซ้ำ:
 * ตัวนี้อยู่ช่องอื่นในทีมนี้แล้ว → ย้ายมา แล้วช่องเดิมได้ตัวที่อยู่ช่องนี้แทน (= สลับกัน)
 */
export function setTeamSlot(id: string, key: TeamKey, hero: string | null): void {
  commit({
    ...state,
    teams: state.teams.map(t => {
      if (t.id !== id) return t
      const slots = { ...t.slots }
      if (hero) for (const k of TEAM_KEYS) if (k !== key && slots[k] === hero) slots[k] = slots[key]
      slots[key] = hero
      return { ...t, slots }
    }),
  })
}

export function deleteTeam(id: string): void {
  commit({ ...state, teams: state.teams.filter(t => t.id !== id) })
}

// ── ซีซั่นพาส ──

export const setPassLevel = (lv: number): void => commit({ ...state, pass: { ...state.pass, level: clampPassLevel(lv) } })
export const setPassPremium = (on: boolean): void => commit({ ...state, pass: { ...state.pass, premium: on } })
/** จำว่ารับช่องเหล่านี้แล้ว (ของที่ได้ให้หน้าจอเป็นคนแจก — เงิน/เพชรอยู่ในโปรไฟล์) */
export function markPassClaimed(keys: string[]): void {
  const claimed = [...new Set([...state.pass.claimed, ...keys])]
  commit({ ...state, pass: { ...state.pass, claimed } })
}
/** ล้างซีซั่นพาส (ทดสอบ): เลเวล 1 · ยังไม่ปลดพรีเมียม · ยังไม่รับอะไร */
export const resetPass = (): void => commit({ ...state, pass: emptyPass() })

// ── โหมดเนื้อเรื่อง ──

export function setStory(patch: Partial<StoryProgress>): void {
  commit({ ...state, story: { ...state.story, ...patch } })
}

/** บันทึกผลด่านแบบผ่าน/ไม่ผ่าน โดยไม่ให้คะแนนดาว */
export function recordStage(stageId: string): { firstClear: boolean } {
  const firstClear = !state.story.cleared.includes(stageId)
  if (firstClear) commit({ ...state, story: { ...state.story, cleared: [...state.story.cleared, stageId] } })
  return { firstClear }
}

/** เพิ่มอุปกรณ์ชิ้นใหม่เข้ากระเป๋า (ของดรอป) — ค่าสุ่มผูกกับ uid · คืน uid */
export function addGear(tplId: string): string | null {
  const tpl = GEAR_BY_ID[tplId]
  if (!tpl) return null
  const n = state.gear.filter(g => g.tpl === tplId).reduce((m, g) => Math.max(m, Number(g.uid.split('#')[1]) || 0), 0) + 1
  const uid = `${tplId}#${n}`
  const seed = [...uid].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0, 7)
  const { subs, elem } = rollLines(tpl, seed)
  commit({ ...state, gear: [...state.gear, { uid, tpl: tplId, level: 0, subs, elem }] })
  return uid
}

/** ล้างทั้งหมดกลับเป็นของเริ่มต้น */
export const resetCollection = (): void => commit(starterCollection())
