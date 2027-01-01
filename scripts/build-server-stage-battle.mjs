import { build } from 'esbuild'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const outfile = path.resolve('public/engine/server-stage-battle.js')
await mkdir(path.dirname(outfile), { recursive: true })
await build({
  entryPoints: ['src/play/stageBattleSimulation.ts'],
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  minify: true,
  treeShaking: true,
  alias: { '@': path.resolve('src') },
  outfile,
})
console.log('Server campaign replay engine bundled for Edge Functions')
