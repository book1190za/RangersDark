import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const repo = process.env.GITHUB_REPOSITORY
const token = process.env.GITHUB_TOKEN
if (!repo || !token) throw new Error('GITHUB_REPOSITORY and GITHUB_TOKEN are required')
const api = 'https://api.github.com/repos/' + repo
const headers = {
  Authorization: 'Bearer ' + token,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
}
async function json(url) {
  const response = await fetch(url, { headers })
  if (!response.ok) throw new Error('GitHub API ' + response.status + ' for ' + url)
  return response.json()
}

const runs = await json(api + '/actions/workflows/pages.yml/runs?status=success&per_page=20')
const previous = (runs.workflow_runs || []).find(run =>
  run.head_branch === 'main' && run.conclusion === 'success' && run.id !== Number(process.env.GITHUB_RUN_ID),
)
if (!previous) throw new Error('No previous successful GitHub Pages deployment is available as a catalog cache')
const artifactList = await json(api + '/actions/runs/' + previous.id + '/artifacts?per_page=100')
const artifact = (artifactList.artifacts || []).find(item => item.name === 'github-pages' && !item.expired)
if (!artifact) throw new Error('Previous successful Pages deployment has no downloadable github-pages artifact')

const download = await fetch(artifact.archive_download_url, { headers })
if (!download.ok) throw new Error('Could not download previous Pages artifact: HTTP ' + download.status)
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'ranger-catalog-cache-'))
try {
  const zipPath = path.join(temp, 'pages.zip')
  const tarPath = path.join(temp, 'artifact.tar')
  await fs.writeFile(zipPath, Buffer.from(await download.arrayBuffer()))
  const tar = execFileSync('unzip', ['-p', zipPath, 'artifact.tar'], { maxBuffer: 100 * 1024 * 1024 })
  await fs.writeFile(tarPath, tar)
  const catalog = execFileSync('tar', ['-xOf', tarPath, './ranger-catalog/index.json'], { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 })
  const output = path.join(process.cwd(), 'public', 'ranger-catalog')
  await fs.mkdir(output, { recursive: true })
  await fs.writeFile(path.join(output, 'index.json'), catalog, 'utf8')
  const parsed = JSON.parse(catalog)
  if (!Array.isArray(parsed.entries) || parsed.entries.length < 400) {
    throw new Error('Restored catalog cache is incomplete')
  }
  console.log('Restored ' + parsed.entries.length + ' Ranger records from successful Pages run ' + previous.id + ' (' + previous.head_sha.slice(0, 7) + ')')
} finally {
  await fs.rm(temp, { recursive: true, force: true })
}
