import type { BattleRulesV1, GameplayCharacter, GameplayClass } from './gameplaySchema'
import { listRangers } from './rangerApi'

export type GameplayIconKind = 'skill' | 'ability'
export type GameplayIconSource = 'builtin' | 'custom'

export interface GameplayIconAsset {
  kind: GameplayIconKind
  name: string
  url: string
  source: GameplayIconSource
}

export interface GameplayIconLibrary {
  skill: GameplayIconAsset[]
  ability: GameplayIconAsset[]
}

export interface GameplayCatalog {
  characters: GameplayCharacter[]
  classes: GameplayClass[]
  rules: BattleRulesV1
}

function withAssetElements(value: GameplayCatalog, rangers: Awaited<ReturnType<typeof listRangers>>): GameplayCatalog {
  const elements = new Map(rangers.filter(row => row.element).map(row => [row.id, row.element!] as const))
  return {
    ...value,
    classes: value.classes.map(cls => ({
      ...cls,
      element: cls.element ?? elements.get(cls.assetVariantId) ?? undefined,
    })),
  }
}

function checkedCatalog(value: GameplayCatalog): GameplayCatalog {
  if (!Array.isArray(value.characters) || !Array.isArray(value.classes) || value.rules?.schemaVersion !== 1) {
    throw new Error('角色職業目錄格式錯誤')
  }
  return value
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

export const listGameplayCharacters = async (): Promise<GameplayCharacter[]> =>
  (await request<{ characters: GameplayCharacter[] }>('/api/gameplay/characters')).characters

export const listGameplayClasses = async (): Promise<GameplayClass[]> =>
  (await request<{ classes: GameplayClass[] }>('/api/gameplay/classes')).classes

export const loadGameplayRules = async (): Promise<BattleRulesV1> =>
  (await request<{ rules: BattleRulesV1 }>('/api/gameplay/rules')).rules


/**
 * Player-side gameplay catalog loader.
 *
 * Static Cloudflare/GitHub Pages builds must read the generated catalog first:
 * these hosts do not provide the editor's /api/gameplay endpoints. In Vite dev,
 * prefer the live API so edits are immediately visible.
 */
export async function loadGameplayCatalog(): Promise<GameplayCatalog> {
  const loadStatic = async (): Promise<GameplayCatalog> => {
    let lastError: unknown = null
    const cacheBust = Date.now().toString(36)
    for (const url of ['/gameplay/index.json?v=' + cacheBust, 'gameplay/index.json?v=' + cacheBust]) {
      try {
        const res = await fetch(url, { cache: 'no-store', headers: { 'Cache-Control': 'no-store' } })
        if (!res.ok) throw new Error('HTTP ' + res.status + ' loading ' + url)
        const [catalog, rangers] = await Promise.all([
          res.json() as Promise<GameplayCatalog>,
          listRangers(),
        ])
        return checkedCatalog(withAssetElements(catalog, rangers))
      } catch (error) {
        lastError = error
      }
    }
    throw lastError instanceof Error ? lastError : new Error('無法載入靜態角色職業資料')
  }

  const loadApi = async (): Promise<GameplayCatalog> => {
    const [characters, classes, rules, rangers] = await Promise.all([
      listGameplayCharacters(),
      listGameplayClasses(),
      loadGameplayRules(),
      listRangers(),
    ])
    return checkedCatalog(withAssetElements({ characters, classes, rules }, rangers))
  }

  if ((import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV === true) {
    try { return await loadApi() } catch { return loadStatic() }
  }

  // Production is a static site. Avoid requesting nonexistent /api routes first.
  try { return await loadStatic() } catch (staticError) {
    try { return await loadApi() } catch (apiError) {
      const detail = staticError instanceof Error ? staticError.message : String(staticError)
      throw new Error('角色職業資料載入失敗：' + detail + '；API fallback: ' + (apiError instanceof Error ? apiError.message : String(apiError)))
    }
  }
}

export const saveGameplayCharacter = async (data: GameplayCharacter): Promise<void> => {
  await request('/api/gameplay/character/' + encodeURIComponent(data.id), { method: 'POST', body: JSON.stringify(data) })
}

export const deleteGameplayCharacter = async (id: string): Promise<void> => {
  await request('/api/gameplay/character/' + encodeURIComponent(id), { method: 'DELETE' })
}

export const saveGameplayClass = async (data: GameplayClass): Promise<void> => {
  await request('/api/gameplay/class/' + encodeURIComponent(data.id), { method: 'POST', body: JSON.stringify(data) })
}

export const deleteGameplayClass = async (id: string): Promise<void> => {
  await request('/api/gameplay/class/' + encodeURIComponent(id), { method: 'DELETE' })
}

export const saveGameplayRules = async (data: BattleRulesV1): Promise<void> => {
  await request('/api/gameplay/rules', { method: 'POST', body: JSON.stringify(data) })
}


export const listGameplayIcons = async (): Promise<GameplayIconLibrary> =>
  await request<GameplayIconLibrary>('/api/gameplay/icons')

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error ?? new Error('無法讀取圖示檔案'))
    reader.onload = () => typeof reader.result === 'string'
      ? resolve(reader.result)
      : reject(new Error('無法讀取圖示檔案'))
    reader.readAsDataURL(file)
  })
}

export const uploadGameplayIcon = async (kind: GameplayIconKind, file: File): Promise<GameplayIconAsset> => {
  const dataUrl = await fileToDataUrl(file)
  const result = await request<{ icon: GameplayIconAsset }>('/api/gameplay/icon/' + kind, {
    method: 'POST',
    body: JSON.stringify({ name: file.name, dataUrl }),
  })
  return result.icon
}
