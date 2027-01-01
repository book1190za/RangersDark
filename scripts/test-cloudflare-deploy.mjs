const base = (process.env.PAGES_BASE_URL || 'https://rangersdark.pages.dev').replace(/\/+$/, '')
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

async function get(path) {
  const url = base + path
  let lastError
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const response = await fetch(url, { cache: 'no-store', redirect: 'follow' })
      if (response.ok) return response
      lastError = new Error(url + ' returned HTTP ' + response.status)
      if (response.status < 500 && response.status !== 404) break
      if (response.status === 404) break
    } catch (error) {
      lastError = new Error(url + ' failed: ' + (error instanceof Error ? error.message : String(error)))
    }
    if (attempt < 6) await sleep(attempt * 3000)
  }
  throw lastError || new Error('Request failed: ' + url)
}

async function json(path) {
  const response = await get(path)
  try { return await response.json() }
  catch { throw new Error(path + ' returned invalid JSON') }
}

const home = await get('/')
const html = await home.text()
if (!html.includes('<html') && !html.includes('<!doctype html')) {
  throw new Error('Cloudflare root did not return the play-site HTML')
}

const rangerIndex = await json('/rangers/index.json')
const gameplay = await json('/gameplay/index.json')
const adventure = await json('/gameplay/adventure.json')
const replayResponse = await get('/engine/server-stage-battle.js?v=campaign-replay-v1')
const replayBundle = await replayResponse.text()
if (!replayBundle.includes('simulateStageBattle')) throw new Error('Published server battle replay bundle is missing or invalid')
if (!replayBundle.includes('missing player action in replay') || !replayBundle.includes('planAuto')) throw new Error('Published server battle replay bundle is missing AUTO replay validation/RNG synchronization')
if (!Array.isArray(rangerIndex.rangers) || !Array.isArray(gameplay.classes) ||
    !Array.isArray(adventure.enemies) || !Array.isArray(adventure.stages)) {
  throw new Error('Published static catalog schema is invalid')
}

const approved = new Set(rangerIndex.rangers.filter(row => row.approved === true).map(row => row.id))
const assetIds = [...new Set(gameplay.classes.map(row => row.assetVariantId))]
if (!assetIds.length) throw new Error('No playable class assets were published')

let next = 0
const failures = []
const workers = Array.from({ length: Math.min(8, assetIds.length) }, async () => {
  while (next < assetIds.length) {
    const id = assetIds[next++]
    if (!approved.has(id)) {
      failures.push(id + ': asset is not approved in ranger index')
      continue
    }
    try {
      const config = await json('/rangers/' + encodeURIComponent(id) + '/ranger.json')
      if (config.id !== id || config.approved !== true) throw new Error('ranger config id/approval mismatch')
      for (const file of ['body.sam', 'body.plist', 'body.png', 'thumb.png']) {
        await get('/rangers/' + encodeURIComponent(id) + '/' + file)
      }
    } catch (error) {
      failures.push(id + ': ' + (error instanceof Error ? error.message : String(error)))
    }
  }
})
await Promise.all(workers)
if (failures.length) throw new Error('Published Ranger assets failed: ' + failures.join(' | '))

console.log('Cloudflare runtime smoke test passed:', rangerIndex.rangers.length, 'Ranger entries,',
  gameplay.classes.length, 'playable classes,', assetIds.length, 'complete Ranger asset sets,',
  adventure.stages.length, 'stages.')
