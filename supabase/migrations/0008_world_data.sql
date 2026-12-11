-- Task A4: world data (docs/WORLD_BIBLE.md). Org settings, key people and reporting lines that the server renders into
-- {{tokens}} and the Level 2 org roster (docs/contracts/level2-shift.md). Org admins manage their own org; employees
-- have no direct access to organization_people (they get the roster from an Edge Function).

-- 1. Organization settings ------------------------------------------------------------------

create or replace function private.is_time_zone(tz text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  perform now() at time zone tz;
  return true;
exception when others then
  return false;
end;
$$;

alter table public.organizations
  add column if not exists domain text,
  add column if not exists time_zone text not null default 'Asia/Karachi',
  add column if not exists locale text not null default 'en-GB',
  add column if not exists office_city text,
  add column if not exists email_suite text not null default 'microsoft',
  add column if not exists chat_app text not null default 'Teams';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'organizations_world_check') then
    alter table public.organizations add constraint organizations_world_check check (
      (domain is null or domain ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$')
      and private.is_time_zone(time_zone)
      and locale ~ '^[a-z]{2}(-[A-Z]{2})?$'
      and (office_city is null or char_length(office_city) <= 80)
      and email_suite in ('microsoft', 'google')
      and chat_app in ('Teams', 'Slack', 'Google Chat')
    );
  end if;
end $$;

-- 2. Profiles: reporting line, department, job title ----------------------------------------

alter table public.profiles
  add column if not exists manager_id uuid references public.profiles (id) on delete set null,
  add column if not exists department text,
  add column if not exists job_title text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_world_check') then
    alter table public.profiles add constraint profiles_world_check check (
      (department is null or char_length(department) <= 80) and (job_title is null or char_length(job_title) <= 80)
    );
  end if;
end $$;

-- The manager must be someone else in the same org (definer: the check must see every profile, not only visible ones).
create or replace function private.check_manager_same_org()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.manager_id is null then
    return new;
  end if;
  if new.manager_id = new.id
     or not exists (select 1 from public.profiles m where m.id = new.manager_id and m.org_id = new.org_id) then
    raise exception 'manager must be another person in the same organisation' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function private.check_manager_same_org() from public, anon, authenticated;

drop trigger if exists profiles_manager_same_org on public.profiles;
create trigger profiles_manager_same_org
  before insert or update of manager_id, org_id on public.profiles
  for each row execute function private.check_manager_same_org();

-- A1's column guard: org admins may now also set manager_id, department and job_title (profiles_update limits them
-- to their own org). Everything else is unchanged.
create or replace function private.guard_profile_columns()
returns trigger
language plpgsql
security invoker            -- must see the caller's role, not the owner's
set search_path = ''
as $$
declare
  allowed text[] := array['full_name', 'last_active'];
begin
  -- Service role, postgres and SECURITY DEFINER triggers (e.g. sync_profile_xp) are trusted.
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if private.auth_role() = 'super_admin' then
    return new;
  end if;
  if private.auth_role() = 'org_admin' then
    allowed := allowed || array['manager_id', 'department', 'job_title'];
  end if;
  if (to_jsonb(new) - allowed) is distinct from (to_jsonb(old) - allowed) then
    raise exception 'column change not allowed for this role'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function private.guard_profile_columns() from public, anon, authenticated;

-- 3. Key people per org ---------------------------------------------------------------------

create table if not exists public.organization_people (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations (id) on delete cascade,
  slot         text not null check (slot in ('ceo', 'cfo', 'hr_partner', 'it_service_desk', 'finance_approver', 'reception')),
  profile_id   uuid references public.profiles (id) on delete set null,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 120),
  job_title    text not null default '' check (char_length(job_title) <= 80),
  -- In-game desk line only: the official fictional range from WORLD_BIBLE.md, never a real number.
  phone        text not null default '' check (phone = '' or phone ~ '^555-01[0-4][0-9]$'),
  updated_at   timestamptz not null default now(),
  unique (org_id, slot)
);

create or replace function private.check_org_person()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.profile_id is not null
     and not exists (select 1 from public.profiles p where p.id = new.profile_id and p.org_id = new.org_id) then
    raise exception 'linked profile must be in the same organisation' using errcode = '23514';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.check_org_person() from public, anon, authenticated;

drop trigger if exists organization_people_check on public.organization_people;
create trigger organization_people_check
  before insert or update on public.organization_people
  for each row execute function private.check_org_person();

alter table public.organization_people enable row level security;
drop policy if exists organization_people_admin on public.organization_people;
create policy organization_people_admin on public.organization_people for all to authenticated
  using ((((select private.auth_role()) = 'org_admin') and (org_id = (select private.auth_org()))) or ((select private.auth_role()) = 'super_admin'))
  with check ((((select private.auth_role()) = 'org_admin') and (org_id = (select private.auth_org()))) or ((select private.auth_role()) = 'super_admin'));

revoke all on public.organization_people from anon, authenticated;
grant select, insert, update, delete on public.organization_people to authenticated;
grant all on public.organization_people to service_role;
