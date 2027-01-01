-- Move weekly guild raid diamond payouts into the canonical server-owned wallet.
-- Existing reward rows are preserved and become claimable once, including past cycles.
alter table public.guild_raid_rewards
  add column if not exists claimed_at timestamptz;

create or replace function private.guild_claim_raid_rewards()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_claimed_gems bigint := 0;
  v_profile public.player_profiles%rowtype;
begin
  if v_uid is null then
    raise exception 'กรุณาเข้าสู่ระบบก่อนรับรางวัลกิล';
  end if;

  insert into public.player_profiles(user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  -- UPDATE locks each eligible reward row. Concurrent/retried calls cannot
  -- credit the same reward twice because claimed_at is set in this transaction.
  with claimed as (
    update public.guild_raid_rewards
    set claimed_at = now()
    where user_id = v_uid
      and claimed_at is null
    returning diamonds
  )
  select coalesce(sum(diamonds), 0)::bigint
  into v_claimed_gems
  from claimed;

  update public.player_profiles
  set gems = gems + v_claimed_gems,
      updated_at = now()
  where user_id = v_uid
  returning * into v_profile;

  return jsonb_build_object(
    'claimed_gems', v_claimed_gems,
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
    )
  );
end;
$$;

create or replace function public.guild_claim_raid_rewards()
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.guild_claim_raid_rewards();
$$;

revoke all on function private.guild_claim_raid_rewards() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.guild_claim_raid_rewards() to authenticated;
revoke all on function public.guild_claim_raid_rewards() from public, anon;
grant execute on function public.guild_claim_raid_rewards() to authenticated;
