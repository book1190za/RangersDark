import fs from 'node:fs/promises'
import path from 'node:path'

const OUT_DIR = path.resolve('dist-play')

function normalizeBase(value) {
  const parts = String(value || '/RangersDark/').split('/').filter(Boolean)
  return parts.length ? `/${parts.join('/')}/` : '/'
}

const base = normalizeBase(process.env.PAGES_BASE_PATH)
const baseNoSlash = base.replace(/\/$/, '')

const entries = await fs.readdir(OUT_DIR, { withFileTypes: true })
const staticDirs = entries
  .filter(entry => entry.isDirectory() && entry.name !== 'assets')
  .map(entry => entry.name)

const textExtensions = new Set([
  '.html', '.js', '.mjs', '.css', '.json', '.webmanifest', '.svg', '.txt', '.xml',
])

async function walk(dir) {
  const found = []
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) found.push(...await walk(full))
    else if (textExtensions.has(path.extname(entry.name))) found.push(full)
  }
  return found
}

function prefixQuotedPath(text, from, to) {
  for (const quote of ['"', "'", '`']) {
    text = text.split(`${quote}${from}`).join(`${quote}${to}`)
  }
  return text
}

function rewrite(text) {
  for (const dir of staticDirs) {
    text = prefixQuotedPath(text, `/${dir}/`, `${base}${dir}/`)
    text = text.split(`url(/${dir}/`).join(`url(${base}${dir}/`)
  }

  // Files copied directly from public/ that are referenced from HTML.
  text = prefixQuotedPath(text, '/manifest.webmanifest', `${base}manifest.webmanifest`)

  // The play UI uses pathname-based routes. GitHub Pages project sites live
  // under /RangersDark/, so keep those routes inside the repository base path.
  for (const route of ['/lobby', '/stages', '/team', '/characters']) {
    text = prefixQuotedPath(text, route, `${baseNoSlash}${route}`)
  }

  return text
}

for (const file of await walk(OUT_DIR)) {
  const before = await fs.readFile(file, 'utf8')
  const after = rewrite(before)
  if (after !== before) await fs.writeFile(file, after, 'utf8')
}


/** Generate crisp PNG icons with Node built-ins so iOS receives a real apple-touch-icon. */
const zlib = await import('node:zlib')
function makePng(size) {
  const pixels = Buffer.alloc(size * size * 4)
  const scale = size / 512
  const put = (x, y, color) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return
    const i = (y * size + x) * 4
    pixels[i] = color[0]; pixels[i + 1] = color[1]; pixels[i + 2] = color[2]; pixels[i + 3] = color[3] ?? 255
  }
  const insidePoly = (x, y, points) => {
    let inside = false
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i], b = points[j]
      if (((a[1] > y) !== (b[1] > y)) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside
    }
    return inside
  }
  const star = Array.from({ length: 10 }, (_, i) => {
    const angle = -Math.PI / 2 + i * Math.PI / 5
    const radius = i % 2 ? 82 : 176
    return [256 + Math.cos(angle) * radius, 222 + Math.sin(angle) * radius]
  })
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const px = (x + .5) / scale, py = (y + .5) / scale
    const dx = Math.max(0, Math.abs(px - 256) - 144)
    const dy = Math.max(0, Math.abs(py - 256) - 144)
    if (dx * dx + dy * dy > 112 * 112) continue
    const glow = Math.max(0, 1 - Math.hypot(px - 256, py - 220) / 360)
    put(x, y, [Math.round(8 + glow * 15), Math.round(16 + glow * 39), Math.round(32 + glow * 55), 255])
    const radius = Math.hypot(px - 256, py - 230)
    if (radius > 162 && radius < 178) put(x, y, [239, 190, 91, 255])
    if (insidePoly(px, py, star)) put(x, y, [255, 211, 104, 255])
  }
  // Small pixel-style "RE" monogram in the lower plaque.
  const glyphs = {
    R: ['11110','10001','10001','11110','10100','10010','10001'],
    E: ['11111','10000','10000','11110','10000','10000','11111'],
  }
  const drawGlyph = (letter, ox) => glyphs[letter].forEach((row, gy) => [...row].forEach((bit, gx) => {
    if (bit === '1') for (let yy = 0; yy < 5; yy++) for (let xx = 0; xx < 5; xx++) {
      const x = Math.round((ox + gx * 6 + xx) * scale), y = Math.round((360 + gy * 6 + yy) * scale)
      put(x, y, [255, 244, 211, 255])
    }
  }))
  drawGlyph('R', 222); drawGlyph('E', 258)
  const crcTable = makePng.crcTable ?? (makePng.crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    return c >>> 0
  }))
  const crc32 = buffer => {
    let crc = 0xffffffff
    for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8)
    return (crc ^ 0xffffffff) >>> 0
  }
  const chunk = (type, data) => {
    const name = Buffer.from(type)
    const out = Buffer.alloc(12 + data.length)
    out.writeUInt32BE(data.length, 0); name.copy(out, 4); data.copy(out, 8)
    out.writeUInt32BE(crc32(Buffer.concat([name, data])), 8 + data.length)
    return out
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4)
  header[8] = 8; header[9] = 6
  const scanlines = Buffer.alloc(size * (size * 4 + 1))
  for (let y = 0; y < size; y++) pixels.copy(scanlines, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  return Buffer.concat([
    Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(scanlines)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
await fs.writeFile(path.join(OUT_DIR, 'apple-touch-icon.png'), makePng(180))
await fs.writeFile(path.join(OUT_DIR, 'pwa-192.png'), makePng(192))
await fs.writeFile(path.join(OUT_DIR, 'pwa-512.png'), makePng(512))

const manifestPath = path.join(OUT_DIR, 'manifest.webmanifest')
try {
  const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'))
  manifest.start_url = base
  manifest.scope = base
  manifest.display = 'standalone'
  manifest.icons = [
    { src: `${base}pwa-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: `${base}pwa-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
  ]
  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8')
} catch {
  // The manifest is optional for deployment.
}

// GitHub Pages has no SPA rewrite rule. Serving the same app as 404.html lets
// direct visits/refreshes at /rangerepic/lobby and /rangerepic/team boot the SPA.
await fs.copyFile(path.join(OUT_DIR, 'index.html'), path.join(OUT_DIR, '404.html'))
await fs.writeFile(path.join(OUT_DIR, '.nojekyll'), '', 'utf8')

console.log(`Prepared GitHub Pages output for base ${base}`)
console.log(`Static directories rewritten: ${staticDirs.join(', ')}`)
