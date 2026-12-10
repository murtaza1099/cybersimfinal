-- Rollback for 0006_integrity_lockdown: restores the state after 0005_baseline_drift (= production before A1).
-- WARNING: this re-opens client writes to results/points and reads role/org from user_metadata again.

-- 1. Triggers and functions
drop trigger if exists on_auth_user_app_metadata on auth.users;
drop function if exists public.sync_profile_from_app_metadata();
drop trigger if exists profiles_guard_columns on public.profiles;
drop function if exists private.guard_profile_columns();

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
    coalesce((new.raw_user_meta_data ->> 'role')::public.user_role, 'employee'),
    nullif(new.raw_user_meta_data ->> 'org_id', '')::uuid
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- 2. Table privileges as before (production: GRANT ALL to anon, authenticated)
grant all on public.points_ledger, public.level1_results, public.module_progress, public.badges_earned,
  public.events, public.level2_results, public.level2_sessions, public.profiles
  to anon, authenticated;

-- 3. Policies as created by 0005 / production
drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_update on public.profiles;
drop policy if exists profiles_access on public.profiles;
create policy profiles_access on public.profiles as permissive for all to authenticated
  using ((id = (select auth.uid())) or (((select private.auth_role()) = 'org_admin') and (org_id = (select private.auth_org()))) or ((select private.auth_role()) = 'super_admin'))
  with check ((id = (select auth.uid())) or (((select private.auth_role()) = 'org_admin') and (org_id = (select private.auth_org()))) or ((select private.auth_role()) = 'super_admin'));

do $$
declare t text; rule text;
begin
  foreach t in array array['badges_earned', 'level1_results', 'module_progress'] loop
    rule := format($r$((user_id = (select auth.uid())) or (((select private.auth_role()) = 'org_admin') and (select private.user_in_my_org(%I.user_id))) or ((select private.auth_role()) = 'super_admin'))$r$, t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_access', t);
    execute format('create policy %I on public.%I as permissive for all to authenticated using %s with check %s', t || '_access', t, rule, rule);
  end loop;
  foreach t in array array['events', 'points_ledger'] loop
    rule := $r$((user_id = (select auth.uid())) or (((select private.auth_role()) = 'org_admin') and (org_id = (select private.auth_org()))) or ((select private.auth_role()) = 'super_admin'))$r$;
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_access', t);
    execute format('create policy %I on public.%I as permissive for all to authenticated using %s with check %s', t || '_access', t, rule, rule);
  end loop;
end $$;

drop policy if exists level2_results_super_select  on public.level2_results;
drop policy if exists level2_sessions_super_select on public.level2_sessions;
drop policy if exists level2_results_super  on public.level2_results;
drop policy if exists level2_sessions_super on public.level2_sessions;
drop policy if exists level2_results_self_insert  on public.level2_results;
drop policy if exists level2_sessions_self_insert on public.level2_sessions;
create policy level2_results_super  on public.level2_results  for all to authenticated using (private.auth_role() = 'super_admin') with check (private.auth_role() = 'super_admin');
create policy level2_sessions_super on public.level2_sessions for all to authenticated using (private.auth_role() = 'super_admin') with check (private.auth_role() = 'super_admin');
create policy level2_results_self_insert  on public.level2_results  for insert to authenticated with check (user_id = auth.uid());
create policy level2_sessions_self_insert on public.level2_sessions for insert to authenticated with check (user_id = auth.uid());
