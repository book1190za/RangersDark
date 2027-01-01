import { useMemo, useState } from 'react'
import './patch-notes.css'

type Category = 'all' | 'gameplay' | 'characters' | 'security' | 'system'
type Note = { date: string; version: string; title: string; category: Exclude<Category, 'all'>; tag: string; summary: string; items: string[] }

const notes: Note[] = [
  {
    date: '01 JAN 2027', version: 'COLLAB SUMMON & COMPLETE ROSTER', title: 'เปิดตู้คอลแลปและใช้งานตัวละครได้ครบ', category: 'characters', tag: 'COLLAB ROSTER',
    summary: 'เปิดตู้ My Hero Academia แยกจากตู้ปกติ พร้อมตรวจสอบและเปิดใช้สกิลของตัวละครที่มีอยู่ในระบบให้ครบ',
    items: [
      'เปิดตู้คอลแลปแบบสุ่ม 1 ครั้งและ 10 ครั้ง โดยใช้การหักเพชรและสุ่มผลจากเซิร์ฟเวอร์',
      'คงตัวละคร My Hero Academia ทั้ง 6 คนและคลาสวิวัฒนาการทั้ง 23 แบบ พร้อมภาพและแอนิเมชันต้นฉบับ',
      'เปิดใช้สกิลของ Deku, Bakugo, Todoroki, Ochaco, Shigaraki และ All Might ในระบบต่อสู้',
      'เปิดใช้สกิลตัวเริ่มต้น Brown, Cony และ James พร้อมเพิ่ม Hero Duncan เข้าในตู้ปกติ',
      'แยกคำขอสุ่มตู้คอลแลปจากตู้ปกติ ป้องกันการสุ่มซ้ำและตรวจสอบการครอบครอง/ทองชดเชยบนเซิร์ฟเวอร์',
    ],
  },
  {
    date: '01 JAN 2027', version: 'LOCAL SAVE EXPORT', title: 'เพิ่มระบบดาวน์โหลดไฟล์สำรองเซฟ', category: 'security', tag: 'SAVE BACKUP',
    summary: 'เพิ่มเครื่องมือสำรองข้อมูลความคืบหน้าเดิมจากอุปกรณ์ โดยไม่ส่งข้อมูลเซฟที่แก้ไขจากเบราว์เซอร์ขึ้นเซิร์ฟเวอร์',
    items: [
      'ดาวน์โหลดโปรไฟล์ คลังเรนเจอร์ เซ็ตทีม และข้อมูลสำรองเดิมเป็นไฟล์ JSON',
      'เปิดให้สำรองได้จากหน้าบัญชีสมาชิก ทั้งก่อนและหลังเข้าสู่ระบบ',
      'ไม่รวม access token, refresh token หรือรหัสคำขอต่อสู้',
      'ไม่ลบหรือเขียนทับข้อมูลเดิม และยังไม่เปิดนำเข้าเซฟขึ้นบัญชีจนกว่าจะตรวจสอบความเป็นเจ้าของและความถูกต้องได้',
    ],
  },
  {
    date: '01 JAN 2027', version: 'BATTLE RETRY SAFETY', title: 'ป้องกันการเริ่มด่านซ้ำเมื่อเครือข่ายขัดข้อง', category: 'system', tag: 'BATTLE RELIABILITY',
    summary: 'บันทึกรหัสคำขอเริ่มต่อสู้แยกตามบัญชีและทีม เพื่อให้กลับมาทำรายการเดิมต่อได้หลังรีโหลดหน้าเกม',
    items: [
      'Campaign และ Guild Raid ใช้รหัสคำขอเดิมเมื่อเริ่มรายการเดิมซ้ำหลังหน้าเกมถูกรีโหลด',
      'ล็อกคำขอที่ยังค้างไว้กับด่านหรือบอสเดิม และไม่เปิดคำขอใหม่เมื่อเปลี่ยนทีมระหว่างที่รายการเดิมยังไม่ยืนยัน',
      'แสดงข้อมูลทีมเดิมเพื่อให้ผู้เล่นกลับมาดำเนินรายการที่ค้างไว้ได้อย่างถูกต้อง',
      'ล้างรหัสคำขอเมื่อผลการต่อสู้หรือการยกเลิกได้รับการยืนยันจากเซิร์ฟเวอร์',
    ],
  },
  {
    date: '01 JAN 2027', version: 'PASSWORD SECURITY UPDATE', title: 'เพิ่มตัวช่วยตรวจความแข็งแรงรหัสผ่าน', category: 'security', tag: 'ACCOUNT SECURITY',
    summary: 'เพิ่มการตรวจรูปแบบรหัสผ่านใหม่ในหน้าสมัครสมาชิกและตั้งรหัสผ่านใหม่ โดยยังคงใช้ Supabase Auth เป็นผู้ตรวจสอบบัญชีหลัก',
    items: [
      'กำหนดรหัสผ่านใหม่อย่างน้อย 8 ตัวอักษร',
      'ต้องมีอักษรภาษาอังกฤษตัวพิมพ์เล็ก ตัวพิมพ์ใหญ่ ตัวเลข และสัญลักษณ์',
      'ใช้กับการสมัครสมาชิกและการตั้งรหัสผ่านใหม่ ไม่บังคับเปลี่ยนรหัสผ่านของสมาชิกเดิม',
    ],
  },
  {
    date: '01 JAN 2027', version: 'GUILD REWARD HOTFIX', title: 'ปรับการรับเพชรกิลเรดเข้าบัญชีเซิร์ฟเวอร์', category: 'gameplay', tag: 'GUILD REWARDS',
    summary: 'แก้การจ่ายเพชรรางวัลกิลเรดให้เข้ากระเป๋าเพชรของบัญชีบนเซิร์ฟเวอร์โดยตรง แทนการเพิ่มเฉพาะข้อมูลในอุปกรณ์',
    items: [
      'รับเพชรรางวัลจากรายการรางวัลที่เซิร์ฟเวอร์ออกให้ตามอันดับกิล',
      'บันทึกสถานะรับรางวัลและเพิ่ม Gems ในโปรไฟล์เซิร์ฟเวอร์ภายในธุรกรรมเดียว',
      'ป้องกันการรับซ้ำจากการรีเฟรชหน้าเกม การกดซ้ำ หรือการเชื่อมต่อขัดข้อง',
      'เก็บรายการรางวัลเดิมไว้และเปิดให้รับเข้ากระเป๋าเซิร์ฟเวอร์ได้โดยไม่ลบประวัติ',
    ],
  },
  {
    date: '01 JAN 2027', version: 'ACCOUNT SYNC HOTFIX', title: 'แก้ไขการโหลดโปรไฟล์หลังเข้าสู่ระบบ', category: 'security', tag: 'ACCOUNT SYNC',
    summary: 'แก้รูปแบบข้อมูลจากเซิร์ฟเวอร์ให้ตรงกับข้อมูลที่หน้าเกมต้องใช้ เพื่อให้การเริ่มต้นบัญชีและโหลดความคืบหน้าทำงานครบถ้วน',
    items: [
      'โหลดโปรไฟล์ ตัวละคร คลังไอเทม และรายการด่านที่ผ่านจากเซิร์ฟเวอร์ครบในคำขอเดียว',
      'คงการตรวจสอบสิทธิ์ผู้เล่นและการอ่านข้อมูลผ่านฟังก์ชันฝั่งเซิร์ฟเวอร์',
      'ไม่เปิดสิทธิ์ให้เบราว์เซอร์แก้ไขยอดเงิน ตัวละคร หรือความคืบหน้าบนฐานข้อมูลโดยตรง',
      'ข้อมูลเซฟเดิมในอุปกรณ์ยังไม่ถูกย้ายหรือเขียนทับอัตโนมัติ',
    ],
  },
  {
    date: '01 JAN 2027', version: 'GUILD RAID UPDATE', title: 'เปิดกิลเรดแบบ Turn-Based พร้อมตรวจผลบนเซิร์ฟเวอร์', category: 'gameplay', tag: 'GUILD RAID',
    summary: 'กลับมาเปิดระบบกิลเรดด้วยการต่อสู้เป็นเทิร์น เซิร์ฟเวอร์ตรวจสอบลำดับการกระทำและคำนวณผลก่อนบันทึกคะแนนจริง',
    items: [
      'เริ่มการโจมตีด้วย Server Challenge ที่ผูกกับผู้เล่น รอบบอส และทีมที่เลือก',
      'ส่งบันทึกการกระทำเพื่อให้เซิร์ฟเวอร์จำลองการต่อสู้ซ้ำและตรวจผลชนะหรือแพ้',
      'ไม่รับค่าดาเมจที่คำนวณหรือส่งมาจากเบราว์เซอร์โดยตรง',
      'จำกัดความเสียหายสูงสุด 20,000 ต่อการโจมตี และบันทึกคะแนนเมื่อการโจมตีผ่านการตรวจสอบเท่านั้น',
      'รองรับการส่งผลซ้ำอย่างปลอดภัยเมื่อเครือข่ายขัดข้อง พร้อมป้องกันการบันทึกซ้ำและปัญหาชนกันตอนเปลี่ยนรอบบอส',
    ],
  },

  {
    date: '01 JAN 2027', version: 'SERVER GEAR UPDATE', title: 'สุ่มและพัฒนาอุปกรณ์ผ่านเซิร์ฟเวอร์', category: 'gameplay', tag: 'GEAR SYSTEM',
    summary: 'ปรับระบบสุ่มอุปกรณ์ การสวมใส่ การตีบวก และการใช้ตำรา EXP ให้เซิร์ฟเวอร์เป็นผู้ตรวจสอบและบันทึกผล',
    items: [
      'ผลสุ่มอุปกรณ์และการหัก Gold คำนวณและบันทึกจากฝั่งเซิร์ฟเวอร์',
      'การสวมใส่และถอดอุปกรณ์ตรวจสอบเจ้าของอุปกรณ์และตัวละครก่อนบันทึก',
      'การตีบวกตรวจสอบ Gold หินตีบวก ระดับสูงสุด และโอกาสสำเร็จจากระบบเซิร์ฟเวอร์',
      'การใช้ตำรา EXP หักไอเทมและเพิ่มเลเวลตัวละครผ่านคำสั่งฝั่งเซิร์ฟเวอร์',
      'เพิ่มการป้องกันคำขอซ้ำและรองรับการส่งคำขอเดิมซ้ำเมื่อเครือข่ายขัดข้อง',
      'อุปกรณ์เก่าที่อยู่ในเครื่องยังคงเก็บไว้ให้ตรวจดู แต่ไม่ถูกนำมาเขียนทับข้อมูลอุปกรณ์บนเซิร์ฟเวอร์',
    ],
  },
  {
    date: '01 JAN 2027', version: 'SERVER BATTLE UPDATE', title: 'ระบบต่อสู้แคมเปญตรวจผลบนเซิร์ฟเวอร์', category: 'gameplay', tag: 'CAMPAIGN',
    summary: 'ปรับการเริ่มด่านและการรับรางวัลให้ตรวจสอบจากข้อมูลการต่อสู้ฝั่งเซิร์ฟเวอร์ ลดการปลอมแปลงผลการเล่นจากเบราว์เซอร์',
    items: [
      'เซิร์ฟเวอร์ออกคำขอเริ่มด่านและ Seed สำหรับจำลองการต่อสู้แบบกำหนดผลซ้ำได้',
      'ตรวจสอบลำดับการกระทำ เป้าหมาย และผลแพ้ชนะก่อนบันทึกการเคลียร์ด่าน',
      'Gold, Gems, EXP, วัตถุดิบ และการปลดล็อกด่านมาจากผลที่เซิร์ฟเวอร์ยืนยัน',
      'แก้ลำดับการสร้างตัวละครเริ่มต้น เพื่อให้บัญชีใหม่ได้รับ Brown, Cony และ James ก่อนตรวจสิทธิ์ลงด่าน',
    ],
  },
  {
    date: '01 JAN 2027', version: 'DATA SAFETY UPDATE', title: 'สำรองความคืบหน้าเดิมก่อนซิงก์ข้อมูล', category: 'security', tag: 'SAVE DATA',
    summary: 'เพิ่มการเก็บสำเนาข้อมูลเดิมในอุปกรณ์ก่อนนำโปรไฟล์และคลังตัวละครจากเซิร์ฟเวอร์มาใช้',
    items: [
      'สำรองกระเป๋า Gold/Gems/เลเวลเดิมก่อนเปลี่ยนไปใช้โปรไฟล์เซิร์ฟเวอร์',
      'สำรองคลังเรนเจอร์ เลเวล EXP วัตถุดิบ และความคืบหน้าด่านเดิมไว้ในอุปกรณ์',
      'ทีมที่จัดไว้ อุปกรณ์ รายการโปรด และข้อมูล Season Pass ยังคงเก็บไว้ในคอลเลกชัน',
      'ข้อมูลเดิมยังไม่ได้ย้ายขึ้นเซิร์ฟเวอร์โดยอัตโนมัติ และสำเนาสำรองยังอยู่ในอุปกรณ์เดิม',
    ],
  },

  {
    date: '01 JAN 2027', version: 'DEVELOPMENT UPDATE', title: 'วางรากฐานบัญชีและความปลอดภัย', category: 'security', tag: 'SYSTEM',
    summary: 'ปรับปรุงระบบบัญชีและการป้องกันข้อมูลผู้เล่น เพื่อเตรียมย้ายความคืบหน้าไปจัดเก็บบนเซิร์ฟเวอร์อย่างปลอดภัย',
    items: [
      'เพิ่มฐานข้อมูลโปรไฟล์ผู้เล่นฝั่งเซิร์ฟเวอร์และตัวละครเริ่มต้น 3 ตัว: Brown, Cony และ James',
      'เมื่อเข้าสู่ระบบหรือกู้คืนเซสชัน เกมจะตรวจสอบและเริ่มต้นโปรไฟล์เซิร์ฟเวอร์ของบัญชีนั้น',
      'จำกัดการเขียนข้อมูลเซฟบนคลาวด์จากเบราว์เซอร์ เพื่อป้องกันการแก้ไขข้อมูลโดยตรง',
      'ระบบสุ่มเรนเจอร์ตรวจยอด Gold/Gems และสิทธิ์การครอบครองจากฐานข้อมูลฝั่งเซิร์ฟเวอร์',
      'ข้อมูลความคืบหน้าเดิมยังอยู่ในอุปกรณ์เดิม ไม่ถูกลบหรือเขียนทับระหว่างการเตรียมระบบใหม่',
    ],
  },
  {
    date: '01 JAN 2027', version: 'GAMEPLAY UPDATE', title: 'ปรับปรุงเรนเจอร์และศัตรูในด่าน', category: 'characters', tag: 'ROSTER',
    summary: 'แยกบทบาทตัวละครที่ผู้เล่นสะสมออกจากศัตรูแคมเปญให้ชัดเจนขึ้น',
    items: [
      'เพิ่มชุดภาพศัตรูแคมเปญแบบเฉพาะศัตรู 80 ชุด แบ่งเป็นศัตรูทั่วไป มินิบอส และบอส',
      'เพิ่มการตรวจสอบไม่ให้ตัวละครในคลังเรนเจอร์ถูกนำไปใช้เป็นมอนสเตอร์ของด่าน',
      'คงตัวละครเรนเจอร์ที่เล่นได้ไว้ในระบบสะสมและจัดทีมตามปกติ',
    ],
  },
  {
    date: '31 DEC 2026', version: 'BATTLE UPDATE', title: 'ทบทวนระบบสกิลตามข้อมูลต้นฉบับ', category: 'gameplay', tag: 'BATTLE',
    summary: 'ปรับการทำงานของสกิลให้ยึดตามเอฟเฟกต์ที่ตรวจสอบแหล่งข้อมูลได้ ลดการแสดงผลที่ไม่มีหลักฐานรองรับ',
    items: [
      'คืนค่าการทำงานของสกิลเรนเจอร์ที่ตรวจสอบเอฟเฟกต์ได้จากข้อมูลต้นฉบับ',
      'เพิ่มการทดสอบการทำงานของสกิลในระบบต่อสู้และการต้านทานสถานะ',
      'ปิดเอฟเฟกต์หรือความสามารถที่ยังไม่มีข้อมูลยืนยัน แทนการสร้างผลลัพธ์ขึ้นเอง',
    ],
  },
  {
    date: '31 DEC 2026', version: 'PROGRESSION UPDATE', title: 'ปรับปรุงการพัฒนาตัวละครและอุปกรณ์', category: 'gameplay', tag: 'PROGRESSION',
    summary: 'ปรับเส้นทางการเติบโตให้ตรวจสอบได้ และลดช่องทางแก้ไขค่าตัวละครโดยตรง',
    items: [
      'คงการเพิ่มเลเวลตัวละครผ่าน EXP ตามระบบ แทนการแก้ระดับตัวละครโดยตรง',
      'ปรับการคำนวณและการทดสอบการอัปเกรดอุปกรณ์กับวัตถุดิบ',
      'แก้ปัญหา ID ทีมซ้ำเมื่อสร้างทีมต่อเนื่องอย่างรวดเร็ว',
    ],
  },
]

const filters: { id: Category; label: string }[] = [
  { id: 'all', label: 'ทั้งหมด' },
  { id: 'gameplay', label: 'ระบบเกม' },
  { id: 'characters', label: 'ตัวละคร' },
  { id: 'security', label: 'บัญชีและความปลอดภัย' },
  { id: 'system', label: 'ระบบ' },
]

export default function PatchNotes({ onBack }: { onBack: () => void }) {
  const [filter, setFilter] = useState<Category>('all')
  const visible = useMemo(() => filter === 'all' ? notes : notes.filter(note => note.category === filter), [filter])
  return <main className="rd-patch-page">
    <section className="rd-patch-hero">
      <div className="rd-patch-orbit rd-patch-orbit-one" />
      <div className="rd-patch-orbit rd-patch-orbit-two" />
      <div className="rd-patch-hero-copy">
        <span className="rd-patch-kicker"><i /> RANGERS DARK · COMMAND CENTER</span>
        <h1>PATCH <em>NOTES</em></h1>
        <p>ข่าวสารการอัปเดต การปรับสมดุล และการแก้ไขล่าสุดของสนามรบ</p>
        <div className="rd-patch-hero-meta"><span>◈ LIVE DEVELOPMENT LOG</span><b>UPDATED · 01 JAN 2027</b></div>
      </div>
      <div className="rd-patch-emblem" aria-hidden="true"><span>RD</span><i>✦</i></div>
    </section>

    <div className="rd-patch-toolbar">
      <div><small>UPDATE ARCHIVE</small><h2>บันทึกการอัปเดต</h2></div>
      <button type="button" className="rd-patch-back" onClick={onBack}>← กลับหน้าหลัก</button>
    </div>

    <div className="rd-patch-filters" role="group" aria-label="กรองหมวดหมู่แพทโน๊ต">
      {filters.map(item => <button key={item.id} type="button" className={filter === item.id ? 'active' : ''} aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>{item.label}</button>)}
    </div>

    <section className="rd-patch-list" aria-live="polite">
      {visible.map((note, index) => <article className="rd-patch-card" key={note.title}>
        <div className="rd-patch-card-rail"><span>{String(visible.length - index).padStart(2, '0')}</span><i /></div>
        <div className="rd-patch-card-main">
          <div className="rd-patch-card-top"><span className={'rd-patch-tag tag-' + note.category}>{note.tag}</span><time>{note.date}</time></div>
          <div className="rd-patch-title-row"><h3>{note.title}</h3><span className="rd-patch-version">{note.version}</span></div>
          <p className="rd-patch-summary">{note.summary}</p>
          <ul>{note.items.map(item => <li key={item}><i>✦</i><span>{item}</span></li>)}</ul>
        </div>
      </article>)}
      {visible.length === 0 && <div className="rd-patch-empty">ยังไม่มีบันทึกในหมวดหมู่นี้</div>}
    </section>

    <aside className="rd-patch-status">
      <span className="rd-patch-status-icon">!</span>
      <div><b>หมายเหตุเกี่ยวกับสถานะระบบ</b><p>ระบบกิลเรดเปิดใช้งานแล้ว โดยผลการต่อสู้และคะแนนต้องผ่านการตรวจสอบจากเซิร์ฟเวอร์ ความคืบหน้าการเล่นเดิมยังจัดเก็บในอุปกรณ์นี้และยังไม่ได้ย้ายขึ้นเซิร์ฟเวอร์โดยอัตโนมัติ</p></div>
    </aside>
    <footer className="rd-patch-footer"><span>RANGERS DARK</span><small>ทุกการเปลี่ยนแปลงจะถูกบันทึกไว้ที่นี่</small><button type="button" onClick={onBack}>BACK TO LOBBY ↗</button></footer>
  </main>
}
