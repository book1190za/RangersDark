-- Bound untrusted cloud-save payloads and make timestamps server-owned.
alter table public.player_saves
  drop constraint if exists player_saves_save_data_object;
alter table public.player_saves
  add constraint player_saves_save_data_object
  check (jsonb_typeof(save_data) = 'object');

alter table public.player_saves
  drop constraint if exists player_saves_save_data_max_1mb;
alter table public.player_saves
  add constraint player_saves_save_data_max_1mb
  check (octet_length(save_data::text) <= 1048576);

create or replace function private.touch_player_save_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

revoke all on function private.touch_player_save_updated_at() from public, anon, authenticated;
drop trigger if exists player_saves_server_updated_at on public.player_saves;
create trigger player_saves_server_updated_at
before insert or update on public.player_saves
for each row execute function private.touch_player_save_updated_at();
