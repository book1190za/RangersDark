import { useEffect, useRef, useState } from 'react'
import { announceTopbarPopoverOpen, onTopbarPopoverOpen } from './topbarPopover'
import { getAudioSettings, playGameSfx, unlockGameAudio, updateAudioSettings, type AudioSettings } from './audio'
export default function SoundSettings() {
  const [settings,setSettings]=useState<AudioSettings>(getAudioSettings)
  const detailsRef = useRef<HTMLDetailsElement>(null)
  useEffect(() => onTopbarPopoverOpen(id => { if (id !== 'sound') detailsRef.current?.removeAttribute('open') }), [])
  const apply=(patch:Partial<AudioSettings>)=>{unlockGameAudio();setSettings(updateAudioSettings(patch))}
  return <details ref={detailsRef} className="rd-sound-settings">
    <summary aria-label="ตั้งค่าเสียง" title="ตั้งค่าเสียง" onClick={() => announceTopbarPopoverOpen('sound')}><span aria-hidden="true">{settings.musicEnabled||settings.sfxEnabled?'♫':'♪̸'}</span><small>เสียง</small></summary>
    <div className="rd-sound-panel" role="group" aria-label="ตั้งค่าเสียงเกม">
      <div className="rd-sound-heading"><b>ตั้งค่าเสียงเกม</b><span className="rd-sound-heading-actions"><button type="button" onClick={()=>{playGameSfx('ui');setSettings(updateAudioSettings({musicEnabled:true,sfxEnabled:true,musicVolume:.24,sfxVolume:.58}))}}>คืนค่า</button><button className="rd-sound-close" type="button" onClick={()=>detailsRef.current?.removeAttribute('open')} aria-label="ปิดแผงตั้งค่าเสียง" title="ปิด">ปิด ×</button></span></div>
      <label className="rd-sound-toggle"><span><b>เพลงพื้นหลัง</b><small>เพลงเมนูและสนามรบ</small></span><input type="checkbox" checked={settings.musicEnabled} onChange={e=>apply({musicEnabled:e.currentTarget.checked})}/></label>
      <label className="rd-sound-slider"><span>ระดับเพลง <b>{Math.round(settings.musicVolume*100)}%</b></span><input type="range" min="0" max="100" value={Math.round(settings.musicVolume*100)} onChange={e=>apply({musicVolume:Number(e.currentTarget.value)/100})}/></label>
      <label className="rd-sound-toggle"><span><b>เอฟเฟกต์เสียง</b><small>ปุ่มโจมตี สกิล และรางวัล</small></span><input type="checkbox" checked={settings.sfxEnabled} onChange={e=>apply({sfxEnabled:e.currentTarget.checked})}/></label>
      <label className="rd-sound-slider"><span>ระดับเอฟเฟกต์ <b>{Math.round(settings.sfxVolume*100)}%</b></span><input type="range" min="0" max="100" value={Math.round(settings.sfxVolume*100)} onChange={e=>apply({sfxVolume:Number(e.currentTarget.value)/100})}/></label>
      <button className="rd-sound-test" type="button" onClick={()=>{unlockGameAudio();playGameSfx('skill')}}>ทดสอบเสียง</button>
      <p>เพลงจะเริ่มหลังจากแตะหน้าจอครั้งแรก ตามข้อจำกัดของเบราว์เซอร์</p>
    </div>
  </details>
}
