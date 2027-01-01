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
for(const f of ['musicEnabled','sfxEnabled','musicVolume','sfxVolume','localStorage','Audio','setMusicScene','unlockGameAudio','playGameSfx'])assert.ok(audio.includes(f),`audio engine must implement ${f}`)
for(const f of ['bgm_lobby.ogg','bgm_battle.ogg','click_button.ogg','att_swish_a.ogg','att_dist_shot_laser_circle_a.ogg','hit_body_punch.ogg','hit_weap_bomb_ex.ogg','death.ogg','click_summon.ogg','end_win.ogg','end_lose.ogg','get_item.ogg','gacha_start.ogg','gear_equip.ogg'])assert.ok(audio.includes(f),`missing LINE Rangers asset ${f}`)
for(const f of ['attack','skill','hit','critical','ko','summon','victory','defeat','reward','gacha','equip'])assert.ok(audio.includes(`${f}:`),`missing ${f} effect mapping`)
assert.ok(controls.includes('type="range"')&&controls.includes('type="checkbox"'),'separate toggles and volume sliders required')
assert.ok(playMode.includes("setMusicScene(stage === 'battle' && !stageComplete ? 'battle' : 'lobby')"),'battle music must stop when the result screen appears')
assert.ok(audio.includes('const COMBAT_SFX = new Set<GameSfx>'), 'combat SFX must be centrally classified')
assert.ok(audio.includes('function stopCombatSfx()'), 'active combat sounds must be stopped on leaving battle')
assert.ok(audio.includes('COMBAT_SFX.has(effect) && musicScene !== \'battle\''), 'late combat callbacks must be ignored outside battle')
assert.ok(playMode.includes('SoundSettings'),'sound settings must be in the game header')
assert.ok(scene.includes("playGameSfx(action === 'attack' ? 'attack' : 'skill')"),'battle actions must play audio')
assert.ok(scene.includes("playGameSfx(hit.crit ? 'critical' : 'hit')"),'hits must play audio')
assert.ok(scene.includes("playGameSfx('ko')"),'KO must play audio')
assert.ok(css.includes('.rd-sound-panel')&&css.includes('@media(max-width:760px)'),'sound controls must be responsive')
assert.ok(notes.includes('LINE RANGERS ORIGINAL AUDIO'),'original audio patch note required')
assert.ok(gacha.includes("playGameSfx('gacha')"),'successful gacha pulls must play their reveal sound')
assert.ok(gear.includes("playGameSfx('equip')")&&gear.includes("playGameSfx('reward')"),'gear actions and hero EXP items must play feedback sounds')

// Result audio must follow the server-confirmed result, never the client-side animation alone.
assert.ok(playMode.includes("const won = !stageFailed && !raidFailed && !stageSubmitError && !raidError"),'result audio must classify failed or unsubmitted battles as defeat')
assert.ok(playMode.includes("playGameSfx(won ? 'victory' : 'defeat')"),'result screen must play the matching win/loss sound')
assert.ok(playMode.includes("if (won) window.setTimeout(() => playGameSfx('reward'), 420)"),'reward sound must only follow a confirmed win')
assert.ok(audio.includes("lobby: 'bgm_lobby.ogg'") && audio.includes("battle: 'bgm_battle.ogg'"),'lobby and battle must use distinct verified LINE Rangers tracks')

console.log('LINE Rangers original audio regression checks passed.')
