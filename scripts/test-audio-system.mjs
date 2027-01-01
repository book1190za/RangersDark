import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const [audio,controls,playMode,scene,css,notes,gacha,gear]=await Promise.all([
 readFile(new URL('../src/play/audio.ts',import.meta.url),'utf8'),
 readFile(new URL('../src/play/SoundSettings.tsx',import.meta.url),'utf8'),
 readFile(new URL('../src/play/PlayMode.tsx',import.meta.url),'utf8'),
 readFile(new URL('../src/play/battleScene.ts',import.meta.url),'utf8'),
 readFile(new URL('../src/play/player.css',import.meta.url),'utf8'),
 readFile(new URL('../src/play/PatchNotes.tsx',import.meta.url),'utf8'),
 readFile(new URL('../src/play/GachaPage.tsx',import.meta.url),'utf8'),
 readFile(new URL('../src/play/GearPage.tsx',import.meta.url),'utf8'),
])
for(const f of ['musicEnabled','sfxEnabled','musicVolume','sfxVolume','localStorage','AudioContext','setMusicScene','unlockGameAudio','playGameSfx'])assert.ok(audio.includes(f),`audio engine must implement ${f}`)
for(const f of ['attack','skill','hit','critical','ko','summon','victory','defeat','reward','gacha','equip'])assert.ok(audio.includes(`case '${f}'`),`missing ${f} effect`)
assert.ok(controls.includes('type="range"')&&controls.includes('type="checkbox"'),'separate toggles and volume sliders required')
assert.ok(playMode.includes("setMusicScene(stage === 'battle' ? 'battle' : 'lobby')"),'music must follow active game screen')
assert.ok(playMode.includes('SoundSettings'),'sound settings must be in the game header')
assert.ok(scene.includes("playGameSfx(action === 'attack' ? 'attack' : 'skill')"),'battle actions must play audio')
assert.ok(scene.includes("playGameSfx(hit.crit ? 'critical' : 'hit')"),'hits must play audio')
assert.ok(scene.includes("playGameSfx('ko')"),'KO must play audio')
assert.ok(css.includes('.rd-sound-panel')&&css.includes('@media(max-width:760px)'),'sound controls must be responsive')
assert.ok(notes.includes('LINE RANGERS AUDIO'),'audio patch note required')
assert.ok(gacha.includes("playGameSfx('gacha')"),'successful gacha pulls must play their reveal sound')
assert.ok(gear.includes("playGameSfx('equip')")&&gear.includes("playGameSfx('reward')"),'gear actions and hero EXP items must play feedback sounds')
console.log('Audio system regression checks passed.')
