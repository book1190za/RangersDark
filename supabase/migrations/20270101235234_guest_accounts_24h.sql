-- Server-authoritative 24-hour Guest ID lifecycle.
-- Anonymous users are isolated from guild ownership so expiry cleanup cannot
-- be blocked by a RESTRICT foreign key or remove a permanent guild's data.

create table if not exists private.guest_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  constraint guest_accounts_expiry_window check (expires_at = created_at + interval '24 hours')
);

create index if not exists guest_accounts_expires_at_idx
  on private.guest_accounts (expires_at);

alter table private.guest_accounts enable row level security;
revoke all on table private.guest_accounts from public, anon, authenticated;


-- Every anonymous Auth signup receives an expiry even if the browser closes
-- before it can call the registration RPC.
create or replace function private.create_guest_expiry_for_anonymous_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.is_anonymous is true then
    insert into private.guest_accounts(user_id) values (new.id)
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$function$;

revoke all on function private.create_guest_expiry_for_anonymous_user() from public, anon, authenticated;
drop trigger if exists create_guest_expiry_after_auth_signup on auth.users;
create trigger create_guest_expiry_after_auth_signup
after insert on auth.users
for each row execute function private.create_guest_expiry_for_anonymous_user();

-- Backfill any anonymous users that existed before this migration.
insert into private.guest_accounts(user_id)
select u.id from auth.users u where u.is_anonymous is true
on conflict (user_id) do nothing;

create or replace function private.guest_account_register()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_is_anonymous boolean;
  v_expiry timestamptz;
begin
  if v_uid is null then
    raise exception 'กรุณาเข้าสู่ระบบก่อนสร้าง Guest ID';
  end if;

  select u.is_anonymous into v_is_anonymous
  from auth.users u
  where u.id = v_uid;

  if coalesce(v_is_anonymous, false) is not true then
    raise exception 'บัญชีนี้ไม่ใช่ Guest ID';
  end if;

  insert into private.guest_accounts(user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  select g.expires_at into strict v_expiry
  from private.guest_accounts g
  where g.user_id = v_uid;

  if v_expiry <= now() then
    raise exception 'Guest ID หมดอายุแล้ว';
  end if;

  return jsonb_build_object(
    'is_guest', true,
    'expires_at', v_expiry,
    'server_now', now()
  );
end;
$function$;

create or replace function private.guest_account_status()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_is_anonymous boolean;
  v_expiry timestamptz;
begin
  if v_uid is null then
    raise exception 'กรุณาเข้าสู่ระบบก่อนตรวจสอบ Guest ID';
  end if;

  select u.is_anonymous into v_is_anonymous
  from auth.users u
  where u.id = v_uid;

  if not found then
    raise exception 'บัญชีนี้ไม่มีอยู่แล้ว';
  end if;

  if v_is_anonymous is not true then
    return jsonb_build_object('is_guest', false, 'server_now', now());
  end if;

  select g.expires_at into v_expiry
  from private.guest_accounts g
  where g.user_id = v_uid;

  if v_expiry is null then
    raise exception 'ไม่พบวันหมดอายุของ Guest ID';
  end if;

  return jsonb_build_object(
    'is_guest', true,
    'expires_at', v_expiry,
    'server_now', now(),
    'expired', v_expiry <= now()
  );
end;
$function$;

revoke all on function private.guest_account_register() from public, anon;
revoke all on function private.guest_account_status() from public, anon;
grant execute on function private.guest_account_register() to authenticated;
grant execute on function private.guest_account_status() to authenticated;

create or replace function public.guest_account_register()
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select private.guest_account_register();
$function$;

create or replace function public.guest_account_status()
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select private.guest_account_status();
$function$;

revoke all on function public.guest_account_register() from public, anon;
revoke all on function public.guest_account_status() from public, anon;
grant execute on function public.guest_account_register() to authenticated;
grant execute on function public.guest_account_status() to authenticated;

-- Guest accounts cannot own or join guilds. This prevents expiry deletion
-- from being blocked by guild ownership and keeps guild data permanent.
create or replace function private.reject_guest_guild_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid;
  v_is_anonymous boolean;
begin
  if tg_table_name = 'guilds' then
    v_user_id := new.leader_id;
  else
    v_user_id := new.user_id;
  end if;

  select u.is_anonymous into v_is_anonymous
  from auth.users u
  where u.id = v_user_id;

  if coalesce(v_is_anonymous, false) then
    raise exception 'Guest ID ยังไม่สามารถสร้างหรือเข้าร่วมกิลด์ได้ กรุณาสมัครสมาชิกถาวรก่อน';
  end if;

  return new;
end;
$function$;

revoke all on function private.reject_guest_guild_membership() from public, anon, authenticated;

drop trigger if exists reject_guest_guild_owner on public.guilds;
create trigger reject_guest_guild_owner
before insert or update of leader_id on public.guilds
for each row execute function private.reject_guest_guild_membership();

drop trigger if exists reject_guest_guild_member on public.guild_members;
create trigger reject_guest_guild_member
before insert or update of user_id on public.guild_members
for each row execute function private.reject_guest_guild_membership();


-- Enforce account validity for every PostgREST/Data API request, including
-- direct RPC calls that bypass the browser's session checks. This also rejects
-- already-issued JWTs after their Auth user has been deleted.
create or replace function private.enforce_guest_account_expiry()
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_is_anonymous boolean;
  v_expiry timestamptz;
begin
  if v_uid is null or coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true' then
    return;
  end if;

  select u.is_anonymous into v_is_anonymous
  from auth.users u
  where u.id = v_uid;

  if not found then
    raise exception 'บัญชีนี้หมดอายุหรือถูกปิดใช้งานแล้ว';
  end if;

  if v_is_anonymous is not true then
    return;
  end if;

  if v_is_anonymous is true then
    select g.expires_at into v_expiry
    from private.guest_accounts g
    where g.user_id = v_uid;

    if v_expiry is null or v_expiry <= now() then
      raise exception 'Guest ID หมดอายุครบ 24 ชั่วโมงแล้ว';
    end if;
  end if;
end;
$function$;

revoke all on function private.enforce_guest_account_expiry() from public, anon, authenticated;
create or replace function public.enforce_guest_account_expiry()
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.enforce_guest_account_expiry();
end;
$function$;

revoke all on function public.enforce_guest_account_expiry() from public, anon, authenticated, service_role;
grant execute on function public.enforce_guest_account_expiry() to authenticator, anon, authenticated, service_role;
alter role authenticator set pgrst.db_pre_request = 'public.enforce_guest_account_expiry';
notify pgrst, 'reload config';

-- Run cleanup every minute. Deleting auth.users cascades only the expired
-- guest's own game rows, inventory, equipment, presence and Auth sessions.
do $schedule$
begin
  if not exists (
    select 1 from cron.job
    where jobname = 'rangers-dark-expired-guest-cleanup'
  ) then
    perform cron.schedule(
      'rangers-dark-expired-guest-cleanup',
      '* * * * *',
      $command$
        delete from auth.users u
        using private.guest_accounts g
        where u.id = g.user_id
          and u.is_anonymous is true
          and g.expires_at <= now();
      $command$
    );
  end if;
end;
$schedule$;
