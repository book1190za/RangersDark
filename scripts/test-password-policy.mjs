import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const account = await readFile('src/play/account.ts', 'utf8')
const panel = await readFile('src/play/AccountPanel.tsx', 'utf8')
const notes = await readFile('src/play/PatchNotes.tsx', 'utf8')
assert.ok(account.includes('export function validateNewPassword(password: string): string | null'), 'new-password validator must be exported')
for (const rule of ['password.length < 8', '/[a-z]/', '/[A-Z]/', '/[0-9]/', '/[^A-Za-z0-9]/']) {
  assert.ok(account.includes(rule), 'missing password-strength rule: ' + rule)
}
assert.ok(panel.includes('validateNewPassword(password)'), 'registration and password recovery UI must call the validator')
assert.ok(panel.includes("mode === 'register' || mode === 'update'"), 'existing-password login must not be blocked by the new-password policy')
assert.ok(notes.includes('PASSWORD SECURITY UPDATE'), 'password-strength update must be documented in neutral in-game patch notes')
assert.ok(notes.includes('กำหนดรหัสผ่านใหม่อย่างน้อย 8 ตัวอักษร'), 'patch notes must summarize the new-password requirements')
assert.ok(!notes.includes('Supabase Free') && !notes.includes('แพ็กเกจ Supabase'), 'in-game patch notes must not mention hosting plans')
console.log('✓ Password strength guard tests passed')
