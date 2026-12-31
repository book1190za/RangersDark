-- Server-owned progression foundation. Legacy localStorage / player_saves data is
-- deliberately NOT imported: browser-authored values are not trusted.
create table if not exists public.player_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Commander',
  level integer not null default 1 check (level between 1 and 100),
  account_tier integer not null default 0 check (account_tier >= 0),
  exp bigint not null default 0 check (exp >= 0),
  gold bigint not null default 5000 check (gold >= 0),
  gems bigint not null default 0 check (gems >= 0),
  energy integer not null default 64 check (energy >= 0),
  energy_max integer not null default 64 check (energy_max >= 64 and energy <= energy_max),
  energy_updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.player_characters (
  user_id uuid not null references auth.users(id) on delete cascade,
  character_id text not null check (length(character_id) between 1 and 100),
  level integer not null default 1 check (level between 1 and 60),
  exp bigint not null default 0 check (exp >= 0),
  acquired_at timestamptz not null default now(),
  acquisition_source text not null default 'starter',
  primary key (user_id, character_id)
);

alter table public.player_profiles enable row level security;
alter table public.player_characters enable row level security;
revoke all on table public.player_profiles from public, anon, authenticated;
revoke all on table public.player_characters from public, anon, authenticated;

comment on table public.player_profiles is
  'Canonical server-owned player wallet and account progression. Browser roles have no direct table privileges.';
comment on table public.player_characters is
  'Canonical server-owned character ownership and levels. Browser roles have no direct table privileges.';

create or replace function private.player_progress_sync()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.player_profiles%rowtype;
  v_characters jsonb;
begin
  if v_uid is null then
    raise exception 'กรุณาเข้าสู่ระบบก่อนโหลดข้อมูลผู้เล่น';
  end if;

  insert into public.player_profiles(user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  insert into public.player_characters(user_id, character_id, acquisition_source)
  values
    (v_uid, 'brown', 'starter'),
    (v_uid, 'cony', 'starter'),
    (v_uid, 'james', 'starter')
  on conflict (user_id, character_id) do nothing;

  select * into strict v_profile
  from public.player_profiles
  where user_id = v_uid;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'character_id', c.character_id,
        'level', c.level,
        'exp', c.exp,
        'acquired_at', c.acquired_at,
        'acquisition_source', c.acquisition_source
      ) order by c.acquired_at, c.character_id
    ),
    '[]'::jsonb
  )
  into v_characters
  from public.player_characters c
  where c.user_id = v_uid;

  return jsonb_build_object(
    'profile', jsonb_build_object(
      'user_id', v_profile.user_id,
      'display_name', v_profile.display_name,
      'level', v_profile.level,
      'account_tier', v_profile.account_tier,
      'exp', v_profile.exp,
      'gold', v_profile.gold,
      'gems', v_profile.gems,
      'energy', v_profile.energy,
      'energy_max', v_profile.energy_max,
      'energy_updated_at', v_profile.energy_updated_at
    ),
    'characters', v_characters
  );
end;
$$;

revoke all on function private.player_progress_sync() from public, anon, authenticated;

create or replace function public.player_progress_sync()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.player_progress_sync();
$$;

revoke all on function public.player_progress_sync() from public, anon;
grant execute on function public.player_progress_sync() to authenticated;
