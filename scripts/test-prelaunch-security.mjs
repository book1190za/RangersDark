import assert from 'node:assert/strict'
import fs from 'node:fs/promises'

const migration = await fs.readFile(new URL('../supabase/migrations/20261231180433_prelaunch_security_hardening.sql', import.meta.url), 'utf8')
for (const fragment of [
  'revoke all privileges on table public.player_saves from anon',
  'grant select, insert, update on table public.player_saves to authenticated',
  'revoke delete, truncate, references, trigger on table public.player_saves from authenticated',
  'revoke all privileges on table',
  'public.guild_raid_attack(bigint) from public, anon, authenticated',
  'private.guild_raid_attack(bigint) from public, anon, authenticated',
]) assert.ok(migration.toLowerCase().includes(fragment.toLowerCase()), 'missing security migration rule: ' + fragment)

const guildApi = await fs.readFile(new URL('../src/play/guildApi.ts', import.meta.url), 'utf8')
assert.ok(guildApi.includes('SERVER_AUTHORITATIVE_RAID_DISABLED'), 'client must not submit browser-calculated raid damage')

const guildPage = await fs.readFile(new URL('../src/play/GuildPage.tsx', import.meta.url), 'utf8')
assert.ok(guildPage.includes('กำลังปรับระบบต่อสู้ฝั่งเซิร์ฟเวอร์'), 'Guild UI must explain why raid combat is temporarily unavailable')
console.log('Pre-launch security guard tests passed')
