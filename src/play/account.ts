// Supabase-backed player accounts and cloud save for RangersDark.
// Only the public anon/publishable key belongs in this browser bundle. Never use service_role here.
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL ?? '').replace(/\/$/, '')
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''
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
  const body = await request('/auth/v1/signup', { method: 'POST', body: JSON.stringify({ email, password }) })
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

export async function sendPasswordReset(email: string): Promise<void> {
  await request('/auth/v1/recover', { method: 'POST', body: JSON.stringify({ email, redirect_to: window.location.href.split('#')[0] }) })
}

export async function validSession(): Promise<AccountSession | null> {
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
      restoreLocalSave(rows[0].save_data as Record<string, string>)
      return 'restored'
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
