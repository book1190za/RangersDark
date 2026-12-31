import { STAGE_ENEMY_ASSET_IDS, type GameplayEnemy, type GameplayStage } from './adventureSchema'

function assertDedicatedMonsterAssets(enemies: GameplayEnemy[]): GameplayEnemy[] {
  const invalid = enemies.filter(enemy => !(STAGE_ENEMY_ASSET_IDS as readonly string[]).includes(enemy.assetVariantId))
  if (invalid.length) throw new Error('Stage enemies may only use dedicated monster assets: ' + invalid.map(enemy => `${enemy.id}=${enemy.assetVariantId}`).join(', '))
  return enemies
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const detail = Array.isArray(data?.errors) ? ': ' + data.errors.join(' · ') : data?.error ? ': ' + data.error : ''
    throw new Error('HTTP ' + res.status + detail)
  }
  if (data?.git?.ok === false) {
    throw new Error('資料已寫入管理伺服器，但 GitHub 同步失敗：' + (data.git.error || '未知 Git 錯誤'))
  }
  return data as T
}

export const listGameplayEnemies = async (): Promise<GameplayEnemy[]> =>
  (await request<{ enemies: GameplayEnemy[] }>('/api/gameplay/enemies')).enemies

export const listGameplayStages = async (): Promise<GameplayStage[]> =>
  (await request<{ stages: GameplayStage[] }>('/api/gameplay/stages')).stages

export const saveGameplayEnemy = async (data: GameplayEnemy): Promise<void> => {
  await request('/api/gameplay/enemy/' + encodeURIComponent(data.id), { method: 'POST', body: JSON.stringify(data) })
}

export const deleteGameplayEnemy = async (id: string): Promise<void> => {
  await request('/api/gameplay/enemy/' + encodeURIComponent(id), { method: 'DELETE' })
}

export const saveGameplayStage = async (data: GameplayStage): Promise<void> => {
  await request('/api/gameplay/stage/' + encodeURIComponent(data.id), { method: 'POST', body: JSON.stringify(data) })
}

export const deleteGameplayStage = async (id: string): Promise<void> => {
  await request('/api/gameplay/stage/' + encodeURIComponent(id), { method: 'DELETE' })
}

export async function loadAdventureCatalog(): Promise<{ enemies: GameplayEnemy[]; stages: GameplayStage[] }> {
  const loadStatic = async () => {
    let lastError: unknown = null
    for (const url of ['/gameplay/adventure.json', 'gameplay/adventure.json']) {
      try {
        const res = await fetch(url, { cache: 'no-cache' })
        if (!res.ok) throw new Error('HTTP ' + res.status + ' loading ' + url)
        const data = await res.json() as { enemies?: GameplayEnemy[]; stages?: GameplayStage[] }
        if (!Array.isArray(data.enemies) || !Array.isArray(data.stages)) throw new Error('關卡資料格式錯誤')
        return { enemies: assertDedicatedMonsterAssets(data.enemies), stages: data.stages }
      } catch (error) { lastError = error }
    }
    throw lastError instanceof Error ? lastError : new Error('無法載入關卡資料')
  }
  const loadApi = async () => {
    const [enemies, stages] = await Promise.all([listGameplayEnemies(), listGameplayStages()])
    return { enemies: assertDedicatedMonsterAssets(enemies), stages }
  }
  if (!(import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV === true) return loadStatic()
  try { return await loadApi() } catch { return loadStatic() }
}
