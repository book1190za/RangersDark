import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const account = await readFile('src/play/account.ts', 'utf8')
const config = await readFile('scripts/write-supabase-config.mjs', 'utf8')
const canonical = 'https://rangersdark.pages.dev/'
assert.ok(account.includes("const redirectTo = '" + canonical + "'"), 'signup confirmation must return to the canonical Cloudflare Pages site')
assert.ok(account.includes("encodeURIComponent(redirectTo)"), 'signup must pass redirect_to to Supabase Auth')
assert.ok(account.includes("redirect_to=${encodeURIComponent('"+canonical+"')}"), 'password reset must return to the canonical Cloudflare Pages site')
assert.ok(account.includes('export async function completeAuthRedirect()'), 'auth callback handler must exist')
assert.ok(account.includes("params.get('access_token')") && account.includes("params.get('refresh_token')"), 'auth callback must consume Supabase token hash')
assert.ok(account.includes("request('/auth/v1/user'") && account.includes('storeSession(session)'), 'auth callback must validate the returned access token before storing session')
assert.ok(config.includes('https://jxbkckjlnykvalsylrgr.supabase.co'), 'production Supabase project URL must be configured')
assert.ok(config.includes('sb_publishable_'), 'public publishable key must be present (not a service-role key)')
assert.ok(!config.toLowerCase().includes('service_role'), 'service-role credentials must never be written to browser config')
console.log('✓ Signup confirmation and password recovery use https://rangersdark.pages.dev/')
console.log('✓ Auth callback validates Supabase user before storing session')
console.log('✓ Browser runtime config uses only the public Supabase key')
console.log('NOTE: static checks do not replace a real inbox/email-confirmation end-to-end test.')
