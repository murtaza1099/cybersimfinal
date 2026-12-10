-- 0006_integrity_lockdown (Task A1): employees cannot change role, org, points or results.
-- Plan file name was 0005_integrity_lockdown; 0005 is taken by 0005_baseline_drift.
-- Targets production's policy names (created on fresh databases by 0005).
-- Rollback: supabase/rollback/0006_down.sql
--
-- After this migration:
--   * clients (anon, authenticated) can only SELECT results, points, badges, progress, events, Level 2 rows;
--     every write goes through Edge Functions with the service role;
--   * profiles: select + update only; a non-super-admin may change only full_name and last_active;
--   * a new auth user's role and org come only from raw_app_meta_data (settable by the service role only).

-- 1. Profile trigger: role and org from app_metadata only --------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role, org_id)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    -- user_metadata is client-writable (sign-up, updateUser): never read role or org from it.
    coalesce((new.raw_app_meta_data ->> 'role')::public.user_role, 'employee'),
    nullif(new.raw_app_meta_data ->> 'org_id', '')::uuid
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- GoTrue's admin createUser inserts the user first and writes app_metadata in a later UPDATE,
-- so the insert trigger alone never sees role/org. Sync them when they change. Only the service
-- role can change raw_app_meta_data; user_metadata changes never reach this trigger.
create or replace function public.sync_profile_from_app_metadata()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles p
     set role   = case when new.raw_app_meta_data ? 'role'
                       then coalesce((new.raw_app_meta_data ->> 'role')::public.user_role, 'employee')
                       else p.role end,
         org_id = case when new.raw_app_meta_data ? 'org_id'
                       then nullif(new.raw_app_meta_data ->> 'org_id', '')::uuid
                       else p.org_id end
   where p.id = new.id;
  return new;
end;
$$;
revoke execute on function public.sync_profile_from_app_metadata() from public, anon, authenticated;

drop trigger if exists on_auth_user_app_metadata on auth.users;
create trigger on_auth_user_app_metadata
  after update of raw_app_meta_data on auth.users
  for each row
  when (old.raw_app_meta_data -> 'role'   is distinct from new.raw_app_meta_data -> 'role'
     or old.raw_app_meta_data -> 'org_id' is distinct from new.raw_app_meta_data -> 'org_id')
  execute function public.sync_profile_from_app_metadata();

-- 2. Profile column guard -----------------------------------------------------------------------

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

drop trigger if exists profiles_guard_columns on public.profiles;
create trigger profiles_guard_columns
  before update on public.profiles
  for each row execute function private.guard_profile_columns();

-- 3. Policies: profiles = select + update; results = select only --------------------------------

drop policy if exists profiles_access on public.profiles;
drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_update on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using ((id = (select auth.uid())) or (((select private.auth_role()) = 'org_admin') and (org_id = (select private.auth_org()))) or ((select private.auth_role()) = 'super_admin'));
create policy profiles_update on public.profiles for update to authenticated
  using ((id = (select auth.uid())) or (((select private.auth_role()) = 'org_admin') and (org_id = (select private.auth_org()))) or ((select private.auth_role()) = 'super_admin'))
  with check ((id = (select auth.uid())) or (((select private.auth_role()) = 'org_admin') and (org_id = (select private.auth_org()))) or ((select private.auth_role()) = 'super_admin'));

do $$
declare t text;
begin
  -- self OR org_admin of the user's org OR super_admin
  foreach t in array array['badges_earned', 'level1_results', 'module_progress'] loop
    execute format('drop policy if exists %I on public.%I', t || '_access', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format($p$create policy %I on public.%I for select to authenticated using (
      (user_id = (select auth.uid()))
      or (((select private.auth_role()) = 'org_admin') and (select private.user_in_my_org(%I.user_id)))
      or ((select private.auth_role()) = 'super_admin'))$p$, t || '_select', t, t);
  end loop;
  -- self OR org_admin of the row's org OR super_admin
  foreach t in array array['events', 'points_ledger'] loop
    execute format('drop policy if exists %I on public.%I', t || '_access', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format($p$create policy %I on public.%I for select to authenticated using (
      (user_id = (select auth.uid()))
      or (((select private.auth_role()) = 'org_admin') and (org_id = (select private.auth_org())))
      or ((select private.auth_role()) = 'super_admin'))$p$, t || '_select', t);
  end loop;
end $$;

drop policy if exists level2_results_self_insert  on public.level2_results;
drop policy if exists level2_sessions_self_insert on public.level2_sessions;
-- super_admin keeps read access, loses client writes
drop policy if exists level2_results_super  on public.level2_results;
drop policy if exists level2_sessions_super on public.level2_sessions;
drop policy if exists level2_results_super_select  on public.level2_results;
drop policy if exists level2_sessions_super_select on public.level2_sessions;
create policy level2_results_super_select  on public.level2_results  for select to authenticated using ((select private.auth_role()) = 'super_admin');
create policy level2_sessions_super_select on public.level2_sessions for select to authenticated using ((select private.auth_role()) = 'super_admin');

-- 4. Table privileges: no client writes at all (gives 42501 instead of silent 0-row deletes) ----

revoke insert, update, delete, truncate on
  public.points_ledger, public.level1_results, public.module_progress, public.badges_earned,
  public.events, public.level2_results, public.level2_sessions
  from anon, authenticated;
revoke insert, delete, truncate on public.profiles from anon, authenticated;
revoke update on public.profiles from anon;
