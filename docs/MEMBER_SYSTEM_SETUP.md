# เปิดใช้ระบบสมาชิก RangersDark

ระบบหน้าเว็บเชื่อม Supabase Auth + Cloud Save โดยใช้ anon/publishable key เท่านั้น ห้ามนำ service_role key มาใส่ในเว็บหรือ GitHub Actions

## 1. สร้าง Supabase project
1. เข้า https://supabase.com/dashboard แล้วสร้าง Project
2. เปิด SQL Editor แล้วรันไฟล์ `supabase/member-system.sql` ทั้งหมด
3. ไปที่ Project Settings > API แล้วคัดลอก Project URL และ anon/public key (หรือ publishable key)

## 2. ตั้งค่า GitHub Actions
ใน GitHub repo `book1190za/RangersDark` ไปที่ Settings > Secrets and variables > Actions > Variables แล้วเพิ่ม:
- `VITE_SUPABASE_URL` = Project URL
- `VITE_SUPABASE_ANON_KEY` = anon/public หรือ publishable key

ใช้ Variables ได้เพราะค่านี้เป็น public key ที่ออกแบบให้ client ใช้ร่วมกับ RLS; ห้ามใช้ service_role key เด็ดขาด

## 3. ตั้งค่า URL ยืนยันอีเมล
Supabase > Authentication > URL Configuration:
- Site URL: `https://book1190za.github.io/RangersDark/`
- Redirect URLs: `https://book1190za.github.io/RangersDark/**`

ทดสอบสมัครด้วยอีเมลจริง แล้วกดยืนยันอีเมลก่อนเข้าสู่ระบบ (ถ้าเปิด Email confirmation)

## 4. ความปลอดภัยและข้อมูล
- Supabase Auth จัดการรหัสผ่านและ session; เกมไม่เก็บรหัสผ่านเอง
- RLS จำกัดแถวบันทึกเกมให้เจ้าของบัญชีเท่านั้น
- Cloud save สำรองข้อมูล localStorage ของเกมที่ล็อกอินอยู่ และดึงกลับเมื่อเข้าสู่ระบบบนอุปกรณ์ใหม่
- ก่อนเปิดใช้กับผู้เล่นจริง ควรเปิด Confirm email และตั้ง SMTP ที่เชื่อถือได้ใน Supabase
