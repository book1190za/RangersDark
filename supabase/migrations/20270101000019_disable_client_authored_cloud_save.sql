-- Stop trusting browser-authored progression payloads.
-- The legacy save_data blob contains currencies, roster and stage progress;
-- any authenticated client could rewrite it through PostgREST.
-- Keep owner-only reads for diagnostics, but writes must go through future
-- server-owned progression commands after those commands are implemented.
revoke insert, update, delete, truncate, references, trigger
on table public.player_saves from anon, authenticated;
grant select on table public.player_saves to authenticated;

comment on table public.player_saves is
  'Legacy cloud-save payload is read-only to browser clients. Progression writes are disabled until server-owned actions replace client-authored JSON.';
