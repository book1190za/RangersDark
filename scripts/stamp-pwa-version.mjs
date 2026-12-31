import { readFile, writeFile } from 'node:fs/promises'

const path = new URL('../public/sw.js', import.meta.url)
const version = String(process.env.GITHUB_SHA || process.env.CF_PAGES_COMMIT_SHA || 'local').slice(0, 12)
const source = await readFile(path, 'utf8')
const pattern = /const CACHE_NAME = CACHE_PREFIX \\+ ['"][^'"]+['"]/
if (!pattern.test(source)) throw new Error('Could not find the service-worker cache version to stamp')
const updated = source.replace(pattern, "const CACHE_NAME = CACHE_PREFIX + 'v" + version + "'")
await writeFile(path, updated)
console.log('Stamped RANGERS DARK PWA worker version:', version)
