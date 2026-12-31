import fs from 'node:fs'

// Supabase publishable keys are intended for browser use and are protected by RLS.
// Keep environment overrides for maintainers, but provide the live project defaults
// so GitHub Pages deploys work even before repository Actions Variables are added.
const config = {
  url: process.env.SUPABASE_URL || 'https://jxbkckjlnykvalsylrgr.supabase.co',
  anonKey: process.env.SUPABASE_ANON_KEY || 'sb_publishable_V-ck-Ho5gi2tHt0Sq7ctvw_dA_lMSS8',
}
fs.writeFileSync('public/rangersdark-config.js', `window.RANGERSDARK_SUPABASE = ${JSON.stringify(config)};\\n`)
console.log(config.url && config.anonKey ? 'Supabase public runtime configured.' : 'Supabase not configured; member sign-up remains disabled.')
