import fs from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'

const root = path.resolve(process.argv[2] || 'dist-play')
const read = file => fs.readFile(path.join(root, file), 'utf8')
const manifest = JSON.parse(await read('manifest.webmanifest'))
const html = await read('index.html')
const sw = await read('sw.js')
assert.equal(manifest.name, 'RANGERS DARK', 'PWA name must use the official brand')
assert.equal(manifest.short_name, 'RANGERS DARK', 'PWA short name must use the official brand')
assert.equal(manifest.display, 'standalone', 'PWA must launch as a standalone app')
assert.match(html, /apple-mobile-web-app-title[\"'] content=[\"']RANGERS DARK/i, 'iOS app title must use the official brand')
assert.match(sw, /const CACHE_PREFIX = ['\"]rangers-dark-pwa-/, 'Service worker cache prefix must use the official brand')
assert.match(sw, /const CACHE_NAME = CACHE_PREFIX \+ ['\"]v[a-z0-9-]+/, 'Service worker cache version must be refreshed')
assert.ok(manifest.start_url.startsWith(manifest.scope), 'start_url must be inside manifest scope')
assert.ok(manifest.icons.some(icon => icon.sizes === '192x192' && icon.type === 'image/png'))
assert.ok(manifest.icons.some(icon => icon.sizes === '512x512' && icon.type === 'image/png'))
assert.match(html, /apple-mobile-web-app-capable["'] content=["']yes/i, 'iOS standalone metadata is required')
assert.match(html, /apple-touch-icon\.png/i, 'iOS home screen icon link is required')
assert.match(html, /manifest\.webmanifest/i, 'Web app manifest must be linked')
assert.match(html, /pwa-192\.png|pwa-icon\.svg/i, 'App icon must be linked')
assert.match(sw, /addEventListener\(['"]fetch['"]/i, 'Service worker must handle fetch requests')
assert.match(sw, /addEventListener\(['"]message['"]/i, 'Service worker must accept explicit update activation messages')
assert.match(sw, /SKIP_WAITING/, 'Service worker must support the in-app update action')
assert.match(sw, /fetch\(new Request\(request, \{ cache: 'no-store' \}\)\)/, 'Navigation must bypass stale browser HTTP cache before offline fallback')
assert.doesNotMatch(sw, /await self\.skipWaiting\(\)/, 'New service workers must wait for player confirmation')
for (const file of ['apple-touch-icon.png', 'pwa-192.png', 'pwa-512.png']) {
  const bytes = await fs.readFile(path.join(root, file))
  assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], file + ' must be a valid PNG')
}
console.log('PWA artifact checks passed: manifest, iOS metadata, PNG icons and service worker.')
