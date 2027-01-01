export type AudioScene = 'lobby' | 'battle'
export type GameSfx = 'ui' | 'attack' | 'skill' | 'hit' | 'critical' | 'ko' | 'summon' | 'victory' | 'defeat' | 'reward' | 'gacha' | 'equip'
export type AudioSettings = { musicEnabled: boolean; sfxEnabled: boolean; musicVolume: number; sfxVolume: number }
const STORAGE_KEY = 'rangersdark:audio-settings:v1'
const DEFAULTS: AudioSettings = { musicEnabled: true, sfxEnabled: true, musicVolume: 0.24, sfxVolume: 0.58 }
// Original upbeat chiptune motifs composed for RangersDark (not copied from LINE Rangers).
const MELODY: Record<AudioScene, number[]> = {
  lobby: [76,79,83,88,86,83,79,83,74,78,81,86,84,81,78,81],
  battle: [79,79,86,90,88,86,83,86,78,78,85,90,88,85,81,85],
}
const BASS: Record<AudioScene, number[]> = {
  lobby: [40,40,47,47,36,36,43,43],
  battle: [38,38,45,45,34,34,41,41],
}
const CHORDS: Record<AudioScene, number[][]> = {
  lobby: [[52,59,64],[55,62,67],[48,55,60],[50,57,62]],
  battle: [[50,57,62],[45,52,57],[46,53,58],[41,48,53]],
}
let settings: AudioSettings = readSettings()
let context: AudioContext | null = null
let musicBus: GainNode | null = null
let sfxBus: GainNode | null = null
let musicTimer: number | null = null
let musicScene: AudioScene = 'lobby'
let musicStep = 0
let nextMusicTime = 0
let lastSfxAt = 0
function clamp(v: number, min: number, max: number): number { return Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : min }
function readSettings(): AudioSettings {
  if (typeof localStorage === 'undefined') return { ...DEFAULTS }
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') as Partial<AudioSettings> | null
    return { musicEnabled: saved?.musicEnabled !== false, sfxEnabled: saved?.sfxEnabled !== false, musicVolume: clamp(Number(saved?.musicVolume ?? DEFAULTS.musicVolume),0,1), sfxVolume: clamp(Number(saved?.sfxVolume ?? DEFAULTS.sfxVolume),0,1) }
  } catch { return { ...DEFAULTS } }
}
function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (context) return context
  const Ctor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  try {
    context = new Ctor()
    musicBus = context.createGain(); sfxBus = context.createGain()
    musicBus.gain.value = settings.musicEnabled ? settings.musicVolume : 0
    sfxBus.gain.value = settings.sfxEnabled ? settings.sfxVolume : 0
    musicBus.connect(context.destination); sfxBus.connect(context.destination)
    return context
  } catch { return null }
}
function tone(ctx: AudioContext, frequency: number, at: number, duration: number, volume: number, wave: OscillatorType, bus: GainNode, slideTo?: number): void {
  const osc = ctx.createOscillator(), gain = ctx.createGain()
  osc.type = wave; osc.frequency.setValueAtTime(Math.max(30,frequency),at)
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30,slideTo),at+duration)
  gain.gain.setValueAtTime(0.0001,at); gain.gain.exponentialRampToValueAtTime(Math.max(0.0002,volume),at+Math.min(0.018,duration*0.2)); gain.gain.exponentialRampToValueAtTime(0.0001,at+duration)
  osc.connect(gain); gain.connect(bus); osc.start(at); osc.stop(at+duration+0.025)
}
function noise(ctx: AudioContext, at: number, duration: number, volume: number, bus: GainNode): void {
  const length=Math.max(1,Math.floor(ctx.sampleRate*duration)), buffer=ctx.createBuffer(1,length,ctx.sampleRate), channel=buffer.getChannelData(0)
  for(let i=0;i<length;i++) channel[i]=(Math.random()*2-1)*(1-i/length)
  const source=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain()
  source.buffer=buffer; filter.type='lowpass'; filter.frequency.value=1800; gain.gain.setValueAtTime(volume,at); gain.gain.exponentialRampToValueAtTime(0.0001,at+duration)
  source.connect(filter); filter.connect(gain); gain.connect(bus); source.start(at); source.stop(at+duration+0.01)
}
function startMusicScheduler(ctx: AudioContext): void {
  if(musicTimer!==null||!settings.musicEnabled||!musicBus) return
  musicStep=0; nextMusicTime=ctx.currentTime+0.08
  const tick=()=>{
    if(!context||context.state!=='running'||!settings.musicEnabled||!musicBus) return
    const interval=60/(musicScene==='battle'?126:98)/2
    while(nextMusicTime<ctx.currentTime+0.18){
      const step=musicStep%16, melody=MELODY[musicScene][step], bass=BASS[musicScene][Math.floor(step/2)%8], chord=CHORDS[musicScene][Math.floor(step/4)%4]
      const leadHz=440*Math.pow(2,(melody-69)/12)
      tone(ctx,leadHz,nextMusicTime,interval*.78,.105,'triangle',musicBus)
      if(step%4===1) tone(ctx,leadHz*2,nextMusicTime,interval*.34,.026,'sine',musicBus)
      if(step%2===0) {
        const bassHz=440*Math.pow(2,(bass-69)/12)
        tone(ctx,bassHz,nextMusicTime,interval*1.75,.15,'sine',musicBus)
        // Soft kick pulse gives the original loop a lively LINE-Rangers-like arcade bounce.
        tone(ctx,Math.max(42,bassHz*.72),nextMusicTime,.115,musicScene==='battle'?.16:.10,'sine',musicBus,48)
      }
      if(step%4===0) chord.forEach(note=>tone(ctx,440*Math.pow(2,(note-69)/12),nextMusicTime,interval*3.5,.027,'sine',musicBus!))
      if(step%4===2) noise(ctx,nextMusicTime,.052,musicScene==='battle'?.052:.026,musicBus)
      if(musicScene==='battle'&&step%8===6) {
        noise(ctx,nextMusicTime,.085,.055,musicBus)
        tone(ctx,185,nextMusicTime,.07,.045,'square',musicBus,92)
      }
      nextMusicTime+=interval; musicStep++
    }
  }
  tick(); musicTimer=window.setInterval(tick,45)
}
function resumeAudio(run?: (ctx: AudioContext)=>void): void {
  const ctx=ensureContext(); if(!ctx) return
  if(ctx.state==='suspended') void ctx.resume().then(()=>{if(ctx.state==='running'){if(settings.musicEnabled)startMusicScheduler(ctx);run?.(ctx)}}).catch(()=>{})
  else {if(settings.musicEnabled)startMusicScheduler(ctx);run?.(ctx)}
}
export function getAudioSettings(): AudioSettings { return { ...settings } }
export function updateAudioSettings(patch: Partial<AudioSettings>): AudioSettings {
  settings={musicEnabled:patch.musicEnabled??settings.musicEnabled,sfxEnabled:patch.sfxEnabled??settings.sfxEnabled,musicVolume:clamp(patch.musicVolume??settings.musicVolume,0,1),sfxVolume:clamp(patch.sfxVolume??settings.sfxVolume,0,1)}
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(settings))}catch{/* storage may be unavailable */}
  if(musicBus&&context)musicBus.gain.setTargetAtTime(settings.musicEnabled?settings.musicVolume:0,context.currentTime,.04)
  if(sfxBus&&context)sfxBus.gain.setTargetAtTime(settings.sfxEnabled?settings.sfxVolume:0,context.currentTime,.025)
  if(!settings.musicEnabled&&musicTimer!==null){window.clearInterval(musicTimer);musicTimer=null}
  if(settings.musicEnabled||settings.sfxEnabled)resumeAudio()
  return getAudioSettings()
}
export function unlockGameAudio(): void { resumeAudio() }
export function setMusicScene(scene: AudioScene): void {
  if(musicScene===scene)return
  musicScene=scene;musicStep=0
  if(musicTimer!==null){window.clearInterval(musicTimer);musicTimer=null}
  if(settings.musicEnabled)resumeAudio()
}
export function playGameSfx(effect: GameSfx): void {
  if(!settings.sfxEnabled)return
  const now=typeof performance!=='undefined'?performance.now():Date.now(), minGap=effect==='hit'?75:effect==='ui'?45:0
  if(minGap&&now-lastSfxAt<minGap)return
  lastSfxAt=now
  resumeAudio(ctx=>{
    if(!sfxBus||!settings.sfxEnabled)return
    const bus=sfxBus
    const at=ctx.currentTime+.004
    switch(effect){
      case 'ui': tone(ctx,740,at,.055,.10,'sine',bus,920);break
      case 'attack': noise(ctx,at,.095,.13,bus);tone(ctx,210,at,.12,.11,'triangle',bus,92);break
      case 'skill': tone(ctx,440,at,.16,.14,'triangle',bus,880);tone(ctx,660,at+.055,.2,.10,'sine',bus,990);tone(ctx,990,at+.11,.22,.07,'sine',bus,1320);break
      case 'hit': noise(ctx,at,.075,.12,bus);tone(ctx,145,at,.075,.07,'square',bus,75);break
      case 'critical': noise(ctx,at,.11,.18,bus);tone(ctx,520,at,.18,.12,'sawtooth',bus,105);tone(ctx,1040,at+.035,.12,.07,'triangle',bus,160);break
      case 'ko': tone(ctx,260,at,.28,.14,'triangle',bus,55);noise(ctx,at,.12,.07,bus);break
      case 'summon': [523,659,784,1046].forEach((f,i)=>tone(ctx,f,at+i*.055,.2,.085,'sine',bus));break
      case 'victory': case 'reward': [523,659,784,1046].forEach((f,i)=>tone(ctx,f,at+i*.11,.3,.10,'triangle',bus));break
      case 'defeat': [392,330,262,196].forEach((f,i)=>tone(ctx,f,at+i*.13,.32,.10,'triangle',bus));break
      case 'gacha': [440,554,659,880,1109].forEach((f,i)=>tone(ctx,f,at+i*.075,.28,.09,'sine',bus));break
      case 'equip': tone(ctx,660,at,.09,.10,'triangle',bus,880);tone(ctx,880,at+.08,.12,.08,'sine',bus,1175);break
    }
  })
}
