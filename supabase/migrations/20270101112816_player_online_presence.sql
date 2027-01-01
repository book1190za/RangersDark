create table if not exists public.player_presence (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_seen_at timestamptz not null default now()
);
comment on table public.player_presence is 'Private per-account heartbeat records used only to report the aggregate online player count.';
alter table public.player_presence enable row level security;
revoke all on table public.player_presence from anon, authenticated;

create or replace function public.heartbeat_player_presence()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_count integer;
begin
  if v_user_id is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;
  insert into public.player_presence(user_id, last_seen_at)
  values (v_user_id, pg_catalog.now())
  on conflict (user_id) do update set last_seen_at = excluded.last_seen_at;
  delete from public.player_presence
  where last_seen_at < pg_catalog.now() - interval '1 day';
  select pg_catalog.count(*)::integer into v_count
  from public.player_presence
  where last_seen_at >= pg_catalog.now() - interval '90 seconds';
  return v_count;
end;
$$;

create or replace function public.get_online_player_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.count(*)::integer
  from public.player_presence
  where last_seen_at >= pg_catalog.now() - interval '90 seconds';
$$;

revoke all on function public.heartbeat_player_presence() from public, anon;
revoke all on function public.get_online_player_count() from public, anon;
grant execute on function public.heartbeat_player_presence() to authenticated;
grant execute on function public.get_online_player_count() to authenticated;
