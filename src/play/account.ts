// Supabase-backed player accounts and cloud save for RangersDark.
// Only the public anon/publishable key belongs in this browser bundle. Never use service_role here.
declare global {
  interface Window { RANGERSDARK_SUPABASE?: { url?: string; anonKey?: string } }
}
const SUPABASE_URL = (window.RANGERSDARK_SUPABASE?.url ?? '').replace(/\/$/, '')
const SUPABASE_ANON_KEY = window.RANGERSDARK_SUPABASE?.anonKey ?? ''
const SESSION_KEY = 'rd:supabase-session'

export type AccountUser = { id: string; email?: string; is_anonymous?: boolean; guest_expires_at?: string }
export type AccountSession = { access_token: string; refresh_token: string; expires_at: number; user: AccountUser }

export const accountConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)

/**
 * Free-plan UI guard for new passwords. This is a usability check only:
 * Supabase Auth remains the authority and direct API requests can bypass the browser.
 */
export function validateNewPassword(password: string): string | null {
  if (password.length < 8) return 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร'
  if (!/[a-z]/.test(password)) return 'รหัสผ่านต้องมีอักษรภาษาอังกฤษตัวพิมพ์เล็กอย่างน้อย 1 ตัว'
  if (!/[A-Z]/.test(password)) return 'รหัสผ่านต้องมีอักษรภาษาอังกฤษตัวพิมพ์ใหญ่อย่างน้อย 1 ตัว'
  if (!/[0-9]/.test(password)) return 'รหัสผ่านต้องมีตัวเลขอย่างน้อย 1 ตัว'
  if (!/[^A-Za-z0-9]/.test(password)) return 'รหัสผ่านต้องมีสัญลักษณ์อย่างน้อย 1 ตัว'
  return null
}

function readSession(): AccountSession | null {
  try {
    const value = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as AccountSession | null
    return value?.access_token && value?.refresh_token && value?.user?.id ? value : null
  } catch { return null }
}

function storeSession(session: AccountSession | null): void {
  if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  else localStorage.removeItem(SESSION_KEY)
}

async function request(path: string, init: RequestInit = {}, token?: string): Promise<any> {
  if (!accountConfigured) throw new Error('ระบบสมาชิกยังไม่ได้ตั้งค่า Supabase')
  const response = await fetch(`${SUPABASE_URL}${path}`, {
    ...init,
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    const message = body.msg || body.message || body.error_description || body.error || 'เกิดข้อผิดพลาดจากระบบสมาชิก'
    throw new Error(String(message))
  }
  return body
}

export function currentSession(): AccountSession | null { return readSession() }


export type GuestAccountStatus = { is_guest: boolean; expires_at?: string; server_now: string; expired?: boolean }

async function guestStatusWithToken(token: string): Promise<GuestAccountStatus> {
  return await request('/rest/v1/rpc/guest_account_status', { method: 'POST', body: '{}' }, token) as GuestAccountStatus
}

/** Create a Supabase anonymous Auth user and register a fixed 24-hour server expiry. */
export async function signInAsGuest(): Promise<AccountSession> {
  const body = await request('/auth/v1/signup', { method: 'POST', body: JSON.stringify({ data: { account_type: 'guest' } }) })
  if (!body.access_token || !body.refresh_token || !body.user?.id || body.user.is_anonymous !== true) {
    throw new Error('สร้าง Guest ID ไม่สำเร็จ กรุณาตรวจสอบว่าเปิด Anonymous Sign-ins ในระบบ Auth แล้ว')
  }
  const session: AccountSession = { access_token: body.access_token, refresh_token: body.refresh_token, expires_at: Date.now() + Number(body.expires_in ?? 3600) * 1000, user: body.user }
  storeSession(session)
  try {
    const status = await request('/rest/v1/rpc/guest_account_register', { method: 'POST', body: '{}' }, session.access_token) as GuestAccountStatus
    if (!status?.is_guest || !status.expires_at) throw new Error('เซิร์ฟเวอร์ไม่ส่งวันหมดอายุ Guest ID กลับมา')
    const registered: AccountSession = { ...session, user: { ...session.user, is_anonymous: true, guest_expires_at: status.expires_at } }
    storeSession(registered)
    return registered
  } catch (error) {
    try { await request('/auth/v1/logout', { method: 'POST' }, session.access_token) } catch { /* cleanup is best effort */ }
    storeSession(null)
    throw error
  }
}

export async function signUp(email: string, password: string): Promise<{ session: AccountSession | null; confirmationRequired: boolean }> {
  // Always send email confirmation back to the canonical production website, never the GitHub Pages fallback.
  const redirectTo = 'https://rangersdark.pages.dev/'
  const body = await request(`/auth/v1/signup?redirect_to=${encodeURIComponent(redirectTo)}`, { method: 'POST', body: JSON.stringify({ email, password }) })
  if (!body.access_token || !body.refresh_token || !body.user?.id) {
    return { session: null, confirmationRequired: true }
  }
  const session: AccountSession = { access_token: body.access_token, refresh_token: body.refresh_token, expires_at: Date.now() + Number(body.expires_in ?? 3600) * 1000, user: body.user }
  storeSession(session)
  return { session, confirmationRequired: false }
}

export async function signIn(email: string, password: string): Promise<AccountSession> {
  const body = await request('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password }) })
  const session: AccountSession = { access_token: body.access_token, refresh_token: body.refresh_token, expires_at: Date.now() + Number(body.expires_in ?? 3600) * 1000, user: body.user }
  storeSession(session)
  return session
}

export async function signOut(): Promise<void> {
  const session = readSession()
  try { if (session) await request('/auth/v1/logout', { method: 'POST' }, session.access_token) }
  finally { storeSession(null) }
}

export async function completeAuthRedirect(): Promise<{ session: AccountSession | null; recovery: boolean; emailChange: boolean }> {
  const hash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : ''
  const params = new URLSearchParams(hash)
  const initialAccessToken = params.get('access_token')
  const initialRefreshToken = params.get('refresh_token')
  if (!initialAccessToken || !initialRefreshToken) return { session: await verifySession(), recovery: false, emailChange: false }
  let accessToken: string = initialAccessToken
  let refreshToken: string = initialRefreshToken
  try {
    const emailChange = params.get('type') === 'email_change'
    if (emailChange) {
      const refreshed = await request('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        body: JSON.stringify({ refresh_token: refreshToken }),
      })
      accessToken = refreshed.access_token
      refreshToken = refreshed.refresh_token
    }
    const user = await request('/auth/v1/user', { method: 'GET' }, accessToken)
    const session: AccountSession = {
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_at: Date.now() + Number(params.get('expires_in') ?? 3600) * 1000,
      user,
    }
    storeSession(session)
    const recovery = params.get('type') === 'recovery'
    window.history.replaceState({}, document.title, window.location.pathname + window.location.search)
    return { session, recovery, emailChange }
  } catch {
    window.history.replaceState({}, document.title, window.location.pathname + window.location.search)
    return { session: await verifySession(), recovery: false, emailChange: false }
  }
}

export async function updatePassword(password: string): Promise<void> {
  const session = await validSession()
  if (!session) throw new Error('ลิงก์ตั้งรหัสผ่านหมดอายุ กรุณาขอลิงก์ใหม่')
  await request('/auth/v1/user', { method: 'PUT', body: JSON.stringify({ password }) }, session.access_token)
}

/** Link an existing Guest identity to email/password without creating a new Auth user. */
export async function linkGuestAccount(email: string, password: string): Promise<{ session: AccountSession; confirmationRequired: boolean }> {
  const session = await validSession()
  if (!session?.user.is_anonymous) throw new Error('ต้องเข้าสู่ระบบด้วย Guest ID ที่ต้องการผูกก่อน')
  const updated = await request('/auth/v1/user?redirect_to=' + encodeURIComponent('https://rangersdark.pages.dev/'), {
    method: 'PUT',
    body: JSON.stringify({ email }),
  }, session.access_token)
  if (updated?.id !== session.user.id) throw new Error('การผูกบัญชีไม่สำเร็จ: รหัสผู้เล่นเปลี่ยนแปลง')
  if (updated.is_anonymous !== false) {
    return { session, confirmationRequired: true }
  }
  await request('/auth/v1/user', {
    method: 'PUT',
    body: JSON.stringify({ password }),
  }, session.access_token)
  const refreshed = await request('/auth/v1/token?grant_type=refresh_token', {
    method: 'POST',
    body: JSON.stringify({ refresh_token: session.refresh_token }),
  })
  const user = await request('/auth/v1/user', { method: 'GET' }, refreshed.access_token)
  if (user.id !== session.user.id || user.is_anonymous === true) {
    throw new Error('ยืนยันตัวตนหลังผูกบัญชีไม่สำเร็จ กรุณาเข้าสู่ระบบใหม่')
  }
  const next: AccountSession = {
    access_token: refreshed.access_token,
    refresh_token: refreshed.refresh_token,
    expires_at: Date.now() + Number(refreshed.expires_in ?? 3600) * 1000,
    user,
  }
  storeSession(next)
  return { session: next, confirmationRequired: false }
}

/** Set the password after the player confirms the linked email address. */
export async function setLinkedAccountPassword(password: string): Promise<AccountSession> {
  const session = await validSession()
  if (!session || session.user.is_anonymous === true) throw new Error('กรุณายืนยันอีเมลผูกบัญชีก่อน')
  await updatePassword(password)
  const refreshed = await request('/auth/v1/token?grant_type=refresh_token', {
    method: 'POST',
    body: JSON.stringify({ refresh_token: session.refresh_token }),
  })
  const user = await request('/auth/v1/user', { method: 'GET' }, refreshed.access_token)
  if (user.id !== session.user.id || user.is_anonymous === true) {
    throw new Error('ตรวจสอบบัญชีหลังตั้งรหัสผ่านไม่สำเร็จ')
  }
  const next: AccountSession = {
    access_token: refreshed.access_token,
    refresh_token: refreshed.refresh_token,
    expires_at: Date.now() + Number(refreshed.expires_in ?? 3600) * 1000,
    user,
  }
  storeSession(next)
  return next
}

export async function sendPasswordReset(email: string): Promise<void> {
  await request(`/auth/v1/recover?redirect_to=${encodeURIComponent('https://rangersdark.pages.dev/')}`, { method: 'POST', body: JSON.stringify({ email }) })
}

/** Verify the stored bearer token with Supabase before granting access to the game UI. */
export async function verifySession(): Promise<AccountSession | null> {
  if (!accountConfigured) { storeSession(null); return null }
  const session = await validSession()
  if (!session) return null
  try {
    const user = await request('/auth/v1/user', { method: 'GET' }, session.access_token)
    if (!user?.id || user.id !== session.user.id) throw new Error('บัญชีสมาชิกไม่ถูกต้อง')
    const verified: AccountSession = {
      ...session,
      user: {
        id: user.id,
        email: user.email,
        is_anonymous: user.is_anonymous === true,
        ...(session.user.guest_expires_at ? { guest_expires_at: session.user.guest_expires_at } : {}),
      },
    }
    storeSession(verified)
    return verified
  } catch {
    storeSession(null)
    return null
  }
}

export async function validSession(): Promise<AccountSession | null> {
  if (!accountConfigured) { storeSession(null); return null }
  const session = readSession()
  if (!session) return null

  const verifyGuest = async (candidate: AccountSession): Promise<AccountSession | null> => {
    if (candidate.user.is_anonymous !== true) return candidate
    try {
      const status = await guestStatusWithToken(candidate.access_token)
      if (!status?.is_guest || !status.expires_at || status.expired === true || Date.parse(status.expires_at) <= Date.parse(status.server_now)) {
        storeSession(null)
        return null
      }
      const verified = { ...candidate, user: { ...candidate.user, is_anonymous: true, guest_expires_at: status.expires_at } }
      storeSession(verified)
      return verified
    } catch {
      return null
    }
  }

  if (session.expires_at > Date.now() + 60_000) return await verifyGuest(session)

  try {
    const body = await request('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: session.refresh_token }) })
    const next: AccountSession = {
      access_token: body.access_token,
      refresh_token: body.refresh_token,
      expires_at: Date.now() + Number(body.expires_in ?? 3600) * 1000,
      user: body.user,
    }
    const verified = await verifyGuest(next)
    if (!verified) return null
    storeSession(verified)
    return verified
  } catch {
    storeSession(null)
    return null
  }
}

/**
 * Cloud progression writes are intentionally disabled. The legacy format lets
 * the browser author currencies, roster and stage progress, so syncing it would
 * let a modified client forge progression. Keep local saves intact until
 * server-owned progression commands and migration are shipped.
 */

export type ServerProgressSnapshot = {
  profile: {
    user_id: string
    display_name: string
    level: number
    account_tier: number
    exp: number
    gold: number
    gems: number
    energy: number
    energy_max: number
    energy_updated_at: string
  }
  characters: Array<{ character_id: string; level: number; exp: number; acquired_at: string; acquisition_source: string }>
  inventory: Array<{ item_id: string; quantity: number }>
  stage_clears: Array<{ stage_id: string; chapter: number; stage_order: number; cleared_at: string }>
}

/**
 * Initialize/read the authenticated account's server-owned baseline profile.
 * This does not import or overwrite localStorage progression.
 */
export async function initializeServerProgress(): Promise<ServerProgressSnapshot> {
  const session = await validSession()
  if (!session) throw new Error('กรุณาเข้าสู่ระบบใหม่')
  const result = await request('/rest/v1/rpc/player_progress_sync', {
    method: 'POST',
    body: '{}',
  }, session.access_token) as ServerProgressSnapshot
  if (!result?.profile || result.profile.user_id !== session.user.id || !Array.isArray(result.characters) || !Array.isArray(result.inventory) || !Array.isArray(result.stage_clears)) {
    throw new Error('ข้อมูลโปรไฟล์เซิร์ฟเวอร์ไม่ถูกต้อง')
  }
  const owned = new Set(result.characters.map(character => character.character_id))
  if (!['brown', 'cony', 'james'].every(id => owned.has(id))) {
    throw new Error('โปรไฟล์เซิร์ฟเวอร์ยังไม่มีตัวละครเริ่มต้นครบ')
  }
  return result
}


/** Heartbeat for the authenticated player's online status. The server returns a unique-player count only. */
export async function heartbeatPlayerPresence(): Promise<number> {
  const session = await validSession()
  if (!session) throw new Error('กรุณาเข้าสู่ระบบใหม่')
  const count = await request('/rest/v1/rpc/heartbeat_player_presence', {
    method: 'POST',
    body: '{}',
  }, session.access_token)
  const value = Number(count)
  if (!Number.isInteger(value) || value < 0) throw new Error('จำนวนผู้เล่นออนไลน์จากเซิร์ฟเวอร์ไม่ถูกต้อง')
  return value
}

/** Read the aggregate online count without exposing player identities. */
export async function getOnlinePlayerCount(): Promise<number> {
  const session = await validSession()
  if (!session) throw new Error('กรุณาเข้าสู่ระบบใหม่')
  const count = await request('/rest/v1/rpc/get_online_player_count', {
    method: 'POST',
    body: '{}',
  }, session.access_token)
  const value = Number(count)
  if (!Number.isInteger(value) || value < 0) throw new Error('จำนวนผู้เล่นออนไลน์จากเซิร์ฟเวอร์ไม่ถูกต้อง')
  return value
}


export type ServerSummonDraw = {
  kind: 'gold' | 'ranger'
  amount?: number
  character_id?: string
  is_new?: boolean
  rarity: number
}
export type ServerSummonResponse = {
  request_id: string
  results: ServerSummonDraw[]
  profile: ServerProgressSnapshot['profile']
  pity?: { banner: 'normal' | 'collab'; current: number; remaining: number }
}

export type ServerGachaPityStatus = { normal: number; collab: number }

/** Read the independent, server-persisted character pity counters for both banners. */
export async function getServerGachaPityStatus(): Promise<ServerGachaPityStatus> {
  const session = await validSession()
  if (!session) throw new Error('กรุณาเข้าสู่ระบบใหม่')
  const result = await request('/rest/v1/rpc/player_gacha_pity_status', { method: 'POST', body: '{}' }, session.access_token) as ServerGachaPityStatus
  if (!result || !Number.isInteger(result.normal) || !Number.isInteger(result.collab) || result.normal < 0 || result.normal > 99 || result.collab < 0 || result.collab > 99) {
    throw new Error('ข้อมูลการันตีจากเซิร์ฟเวอร์ไม่ถูกต้อง')
  }
  return result
}

/** Charge currency and award normal-banner draws atomically on the server. */
export async function summonServerCharacters(count: 1 | 10, requestId: string): Promise<ServerSummonResponse> {
  const session = await validSession()
  if (!session) throw new Error('กรุณาเข้าสู่ระบบใหม่')
  const result = await request('/rest/v1/rpc/player_summon', {
    method: 'POST',
    body: JSON.stringify({ p_count: count, p_request_id: requestId }),
  }, session.access_token) as ServerSummonResponse
  if (!result?.profile || result.profile.user_id !== session.user.id || !Array.isArray(result.results) || result.results.length !== count) {
    throw new Error('ผลการสุ่มจากเซิร์ฟเวอร์ไม่ถูกต้อง')
  }
  return result
}

/** Charge currency and award MHA collaboration draws atomically on the server. */
export async function summonServerCollabCharacters(count: 1 | 10, requestId: string): Promise<ServerSummonResponse> {
  const session = await validSession()
  if (!session) throw new Error('กรุณาเข้าสู่ระบบใหม่')
  const result = await request('/rest/v1/rpc/player_collab_summon', {
    method: 'POST',
    body: JSON.stringify({ p_count: count, p_request_id: requestId }),
  }, session.access_token) as ServerSummonResponse
  if (!result?.profile || result.profile.user_id !== session.user.id || !Array.isArray(result.results) || result.results.length !== count) {
    throw new Error('ผลการสุ่มคอลแลปจากเซิร์ฟเวอร์ไม่ถูกต้อง')
  }
  return result
}

/** The authenticated account is backed by server-owned progression actions; never upload browser-authored legacy JSON. */
export async function syncPlayerSave(_mode: 'login' | 'push' = 'login'): Promise<'server-authoritative'> {
  await initializeServerProgress()
  return 'server-authoritative'
}


/**
 * Export only known legacy gameplay-save keys. Authentication tokens and
 * pending battle request IDs are deliberately excluded from the backup.
 * Export is local-only and never uploads player-authored progression.
 */
const LEGACY_PLAYER_SAVE_KEYS = [
  'lr:profile',
  'lr:collection',
  'lr:formation',
  'lr:legacy-profile-before-server',
  'lr:legacy-collection-before-server',
] as const

export function exportLocalPlayerSave(): number {
  const saves: Record<string, unknown> = {}
  for (const key of LEGACY_PLAYER_SAVE_KEYS) {
    const raw = localStorage.getItem(key)
    if (raw === null) continue
    try { saves[key] = JSON.parse(raw) }
    catch { saves[key] = raw }
  }
  const keys = Object.keys(saves)
  if (!keys.length) throw new Error('この端末に書き出せるプレイヤーセーブがありません')
  const payload = {
    format: 'rangersdark-local-save',
    version: 1,
    exported_at: new Date().toISOString(),
    save_count: keys.length,
    saves,
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'rangersdark-save-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json'
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  return keys.length
}
