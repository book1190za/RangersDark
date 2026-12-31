import fs from 'node:fs'

const config = {
  url: process.env.SUPABASE_URL || '',
  anonKey: process.env.SUPABASE_ANON_KEY || '',
}
fs.writeFileSync('public/rangersdark-config.js', `window.RANGERSDARK_SUPABASE = ${JSON.stringify(config)};\\n`)
console.log(config.url && config.anonKey ? 'Supabase public runtime configured.' : 'Supabase not configured; member sign-up remains disabled.')
