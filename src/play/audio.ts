export type AudioScene = 'lobby' | 'battle'
export type GameSfx = 'ui' | 'attack' | 'skill' | 'hit' | 'critical' | 'ko' | 'summon' | 'victory' | 'defeat' | 'reward' | 'gacha' | 'equip'
export type AudioSettings = { musicEnabled: boolean; sfxEnabled: boolean; musicVolume: number; sfxVolume: number }
const STORAGE_KEY = 'rangersdark:audio-settings:v1'
const DEFAULTS: AudioSettings = { musicEnabled: true, sfxEnabled: true, musicVolume: 0.24, sfxVolume: 0.58 }

// LINE Rangers game-resource mirror. These are the game's OGG assets, not synthesized imitations.
const SOUND_BASE = 'https://rangers.lerico.net/res/sound/'
const MUSIC: Record<AudioScene, string> = {
  lobby: 'bgm_lobby.ogg',
  battle: 'bgm_battle.ogg',
}
const SFX: Record<GameSfx, string> = {
  ui: 'click_button.ogg',
  attack: 'att_swish_a.ogg',
  skill: 'att_dist_shot_laser_circle_a.ogg',
  hit: 'hit_body_punch.ogg',
  critical: 'hit_weap_bomb_ex.ogg',
  ko: 'death.ogg',
  summon: 'click_summon.ogg',
  victory: 'end_win.ogg',
  defeat: 'end_lose.ogg',
  reward: 'get_item.ogg',
  gacha: 'gacha_start.ogg',
  equip: 'gear_equip.ogg',
}

let settings: AudioSettings = readSettings()
let musicScene: AudioScene = 'lobby'
let musicPlayer: HTMLAudioElement | null = null
let unlocked = false
const effectPlayers = new Map<GameSfx, HTMLAudioElement[]>()
const lastPlayed = new Map<GameSfx, number>()

function clamp(v: number, min: number, max: number): number {
  return Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : min
}
function readSettings(): AudioSettings {
  if (typeof localStorage === 'undefined') return { ...DEFAULTS }
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') as Partial<AudioSettings> | null
    return {
      musicEnabled: saved?.musicEnabled !== false,
      sfxEnabled: saved?.sfxEnabled !== false,
      musicVolume: clamp(Number(saved?.musicVolume ?? DEFAULTS.musicVolume), 0, 1),
      sfxVolume: clamp(Number(saved?.sfxVolume ?? DEFAULTS.sfxVolume), 0, 1),
    }
  } catch { return { ...DEFAULTS } }
}
function assetUrl(file: string): string {
  return SOUND_BASE + encodeURIComponent(file)
}
function stopMusic(): void {
  if (!musicPlayer) return
  musicPlayer.pause()
  musicPlayer.currentTime = 0
  musicPlayer = null
}
function startMusic(): void {
  if (typeof window === 'undefined' || !unlocked || !settings.musicEnabled) return
  const file = MUSIC[musicScene]
  const url = assetUrl(file)
  if (musicPlayer?.src === url || musicPlayer?.src === new URL(url, window.location.href).href) {
    musicPlayer.volume = settings.musicVolume
    if (musicPlayer.paused) void musicPlayer.play().catch(error => console.warn('LINE Rangers BGM unavailable:', error))
    return
  }
  stopMusic()
  const player = new Audio(url)
  player.preload = 'auto'
  player.loop = true
  player.volume = settings.musicVolume
  player.addEventListener('error', () => console.warn('LINE Rangers BGM failed to load:', file), { once: true })
  musicPlayer = player
  void player.play().catch(error => console.warn('LINE Rangers BGM playback blocked:', error))
}
const COMBAT_SFX = new Set<GameSfx>(['attack', 'skill', 'hit', 'critical', 'ko', 'summon'])

function stopCombatSfx(): void {
  for (const effect of COMBAT_SFX) {
    for (const player of effectPlayers.get(effect) ?? []) {
      player.pause()
      try { player.currentTime = 0 } catch { /* media may not be ready */ }
    }
  }
}

function playAsset(effect: GameSfx): void {
  if (typeof window === 'undefined' || !settings.sfxEnabled) return
  // A delayed animation callback must never restart battle sounds over the result screen.
  if (COMBAT_SFX.has(effect) && musicScene !== 'battle') return
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
  const minGap = effect === 'hit' ? 65 : effect === 'ui' ? 35 : 0
  if (minGap && now - (lastPlayed.get(effect) ?? 0) < minGap) return
  lastPlayed.set(effect, now)

  const players = effectPlayers.get(effect) ?? []
  let player = players.find(candidate => candidate.paused || candidate.ended)
  if (!player && players.length < 4) {
    player = new Audio(assetUrl(SFX[effect]))
    player.preload = 'auto'
    players.push(player)
    effectPlayers.set(effect, players)
  }
  if (!player) {
    player = players[0]
    player.pause()
  }
  player.volume = settings.sfxVolume
  try { player.currentTime = 0 } catch { /* metadata may not have loaded yet */ }
  void player.play().catch(error => console.warn('LINE Rangers SFX playback blocked:', SFX[effect], error))
}

export function getAudioSettings(): AudioSettings { return { ...settings } }
export function updateAudioSettings(patch: Partial<AudioSettings>): AudioSettings {
  settings = {
    musicEnabled: patch.musicEnabled ?? settings.musicEnabled,
    sfxEnabled: patch.sfxEnabled ?? settings.sfxEnabled,
    musicVolume: clamp(patch.musicVolume ?? settings.musicVolume, 0, 1),
    sfxVolume: clamp(patch.sfxVolume ?? settings.sfxVolume, 0, 1),
  }
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)) } catch { /* storage may be unavailable */ }
  if (musicPlayer) musicPlayer.volume = settings.musicEnabled ? settings.musicVolume : 0
  for (const players of effectPlayers.values()) {
    for (const player of players) player.volume = settings.sfxEnabled ? settings.sfxVolume : 0
  }
  if (!settings.musicEnabled) stopMusic()
  else startMusic()
  return getAudioSettings()
}

// Called by the first real pointer/key interaction to satisfy browser autoplay policies.
export function unlockGameAudio(): void {
  unlocked = true
  if (settings.musicEnabled) startMusic()
}
export function setMusicScene(scene: AudioScene): void {
  if (musicScene === scene) return
  musicScene = scene
  if (scene !== 'battle') stopCombatSfx()
  stopMusic()
  startMusic()
}
export function playGameSfx(effect: GameSfx): void {
  playAsset(effect)
}
