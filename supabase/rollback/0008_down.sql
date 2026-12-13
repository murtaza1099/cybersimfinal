-- Rollback for 0008_world_data: restores the state after 0007_login_attempts.
-- WARNING: drops every org's key people and the world settings (domain, time zone, locale, office city, email suite,
-- chat app) and the profiles' manager, department and job title. Run 0009_down.sql first.

drop table if exists public.organization_people;
drop function if exists private.check_org_person();

drop trigger if exists profiles_manager_same_org on public.profiles;
drop function if exists private.check_manager_same_org();

-- A1's column guard as 0006 wrote it (only full_name and last_active).
create or replace function private.guard_profile_columns()
returns trigger
language plpgsql
security invoker            -- must see the caller's role, not the owner's
set search_path = ''
as $$
begin
  -- Service role, postgres and SECURITY DEFINER triggers (e.g. sync_profile_xp) are trusted.
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if private.auth_role() = 'super_admin' then
    return new;
  end if;
  if (to_jsonb(new) - 'full_name' - 'last_active') is distinct from (to_jsonb(old) - 'full_name' - 'last_active') then
    raise exception 'only full_name and last_active may be changed'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function private.guard_profile_columns() from public, anon, authenticated;

alter table public.profiles drop constraint if exists profiles_world_check;
alter table public.profiles
  drop column if exists job_title,
  drop column if exists department,
  drop column if exists manager_id;

alter table public.organizations drop constraint if exists organizations_world_check;
alter table public.organizations
  drop column if exists chat_app,
  drop column if exists email_suite,
  drop column if exists office_city,
  drop column if exists locale,
  drop column if exists time_zone,
  drop column if exists domain;

drop function if exists private.is_time_zone(text);
