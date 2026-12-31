// Supabase-backed player accounts and cloud save for RangersDark.
// Only the public anon/publishable key belongs in this browser bundle. Never use service_role here.
declare global {
  interface Window { RANGERSDARK_SUPABASE?: { url?: string; anonKey?: string } }
}
const SUPABASE_URL = (window.RANGERSDARK_SUPABASE?.url ?? '').replace(/\/$/, '')
const SUPABASE_ANON_KEY = window.RANGERSDARK_SUPABASE?.anonKey ?? ''
const SESSION_KEY = 'rd:supabase-session'
const SAVE_TABLE = 'player_saves'

export type AccountUser = { id: string; email?: string }
export type AccountSession = { access_token: string; refresh_token: string; expires_at: number; user: AccountUser }

export const accountConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)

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

export async function completeAuthRedirect(): Promise<{ session: AccountSession | null; recovery: boolean }> {
  const hash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : ''
  const params = new URLSearchParams(hash)
  const accessToken = params.get('access_token')
  const refreshToken = params.get('refresh_token')
  if (!accessToken || !refreshToken) return { session: await verifySession(), recovery: false }
  try {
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
    return { session, recovery }
  } catch {
    window.history.replaceState({}, document.title, window.location.pathname + window.location.search)
    return { session: await verifySession(), recovery: false }
  }
}

export async function updatePassword(password: string): Promise<void> {
  const session = await validSession()
  if (!session) throw new Error('ลิงก์ตั้งรหัสผ่านหมดอายุ กรุณาขอลิงก์ใหม่')
  await request('/auth/v1/user', { method: 'PUT', body: JSON.stringify({ password }) }, session.access_token)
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
    const verified: AccountSession = { ...session, user: { id: user.id, email: user.email } }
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
  if (session.expires_at > Date.now() + 60_000) return session
  try {
    const body = await request('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: session.refresh_token }) })
    const next: AccountSession = { access_token: body.access_token, refresh_token: body.refresh_token, expires_at: Date.now() + Number(body.expires_in ?? 3600) * 1000, user: body.user }
    storeSession(next)
    return next
  } catch {
    storeSession(null)
    return null
  }
}

function collectLocalSave(): Record<string, string> {
  const data: Record<string, string> = {}
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (!key || key === SESSION_KEY || key.startsWith('sb-')) continue
    const value = localStorage.getItem(key)
    if (value !== null) data[key] = value
  }
  return data
}

function restoreLocalSave(data: Record<string, string>): void {
  // Replace game data only; authentication/session keys are never touched.
  const existing: string[] = []
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key && key !== SESSION_KEY && !key.startsWith('sb-')) existing.push(key)
  }
  existing.forEach(key => localStorage.removeItem(key))
  Object.entries(data).forEach(([key, value]) => {
    if (key !== SESSION_KEY && !key.startsWith('sb-')) localStorage.setItem(key, value)
  })
}

export async function syncPlayerSave(mode: 'login' | 'push' = 'login'): Promise<'restored' | 'uploaded' | 'synced'> {
  const session = await validSession()
  if (!session) throw new Error('กรุณาเข้าสู่ระบบใหม่')
  const headers = { Prefer: 'resolution=merge-duplicates,return=minimal' }
  const query = `/rest/v1/${SAVE_TABLE}?user_id=eq.${encodeURIComponent(session.user.id)}&select=user_id,save_data,updated_at`
  const rows = await request(query, { method: 'GET' }, session.access_token)
  const local = collectLocalSave()
  if (mode === 'login') {
    if (Array.isArray(rows) && rows.length && rows[0].save_data && typeof rows[0].save_data === 'object') {
      const remote = rows[0].save_data as Record<string, string>
      const stable = (value: Record<string, string>) => JSON.stringify(Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))))
      if (stable(local) !== stable(remote)) {
        restoreLocalSave(remote)
        return 'restored'
      }
      return 'synced'
    }
    await request(`/rest/v1/${SAVE_TABLE}`, {
      method: 'POST', headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ user_id: session.user.id, save_data: local, updated_at: new Date().toISOString() }),
    }, session.access_token)
    return 'uploaded'
  }
  await request(`/rest/v1/${SAVE_TABLE}`, {
    method: 'POST', headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ user_id: session.user.id, save_data: local, updated_at: new Date().toISOString() }),
  }, session.access_token)
  return 'synced'
}
