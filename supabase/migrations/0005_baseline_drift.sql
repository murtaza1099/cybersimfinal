-- 0005_baseline_drift: make a fresh database match production's schema
-- (dump of project kjcsopsddlbnuzdvewnb, 2026-12-10; full diff in docs/ENVIRONMENTS.md).
--
-- Idempotent: every statement checks first, so running it on production changes nothing.
-- It does NOT fix security problems (client-writable results/points, role from user_metadata);
-- that is Task A1, which must target the production policy names created here (*_access, *_select ...).

-- 1. Login keys (read by key-login, written by create-org / create-employee) -----------------

alter table public.organizations add column if not exists org_key text;
-- Fresh databases may already hold orgs without a key: give them one before NOT NULL.
update public.organizations
   set org_key = 'ORG-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
 where org_key is null;
alter table public.organizations alter column org_key set not null;
create unique index if not exists organizations_org_key_key on public.organizations using btree (org_key);

alter table public.profiles add column if not exists access_key text;
create unique index if not exists profiles_access_key_key on public.profiles using btree (access_key);

-- 2. Foreign-key covering indexes present on production -------------------------------------

create index if not exists idx_badges_earned_badge_id on public.badges_earned using btree (badge_id);
create index if not exists idx_badges_module on public.badges using btree (module);
create index if not exists idx_events_user_id on public.events using btree (user_id);
create index if not exists idx_module_progress_module_id on public.module_progress using btree (module_id);

-- 3. Realtime publication: production also publishes module_progress and profiles ------------

do $$
declare t text;
begin
  foreach t in array array['module_progress', 'profiles'] loop
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and not exists (select 1 from pg_publication_tables
                        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table only public.%I', t);
    end if;
  end loop;
end $$;

-- 4. RLS policies: production merged the self / org_admin / super_admin policies into one
--    policy per table (or one per command), with (select ...) wrappers. Same access, new names.
--    Old local names are dropped (they do not exist on production); new ones are created only
--    when missing.

drop policy if exists attack_modules_read  on public.attack_modules;
drop policy if exists attack_modules_super on public.attack_modules;
drop policy if exists badges_read  on public.badges;
drop policy if exists badges_super on public.badges;
drop policy if exists badges_earned_self      on public.badges_earned;
drop policy if exists badges_earned_org_admin on public.badges_earned;
drop policy if exists badges_earned_super     on public.badges_earned;
drop policy if exists events_self      on public.events;
drop policy if exists events_org_admin on public.events;
drop policy if exists events_super     on public.events;
drop policy if exists level1_results_self      on public.level1_results;
drop policy if exists level1_results_org_admin on public.level1_results;
drop policy if exists level1_results_super     on public.level1_results;
drop policy if exists module_progress_self      on public.module_progress;
drop policy if exists module_progress_org_admin on public.module_progress;
drop policy if exists module_progress_super     on public.module_progress;
drop policy if exists organizations_employee_read on public.organizations;
drop policy if exists organizations_org_admin     on public.organizations;
drop policy if exists organizations_super         on public.organizations;
drop policy if exists points_ledger_self      on public.points_ledger;
drop policy if exists points_ledger_org_admin on public.points_ledger;
drop policy if exists points_ledger_super     on public.points_ledger;
drop policy if exists profiles_self      on public.profiles;
drop policy if exists profiles_org_admin on public.profiles;
drop policy if exists profiles_super     on public.profiles;

do $$
declare
  p record;
  is_super  constant text := $q$(( SELECT private.auth_role() AS auth_role) = 'super_admin'::public.user_role)$q$;
  is_oadmin constant text := $q$(( SELECT private.auth_role() AS auth_role) = 'org_admin'::public.user_role)$q$;
  my_org    constant text := $q$( SELECT private.auth_org() AS auth_org)$q$;
  me        constant text := $q$( SELECT auth.uid() AS uid)$q$;
  user_rule text;
  org_rule  text;
begin
  for p in
    select * from (values
      -- name, table, command, using, with check  (null = clause not present)
      ('attack_modules_select', 'attack_modules', 'select', 'true', null),
      ('attack_modules_insert', 'attack_modules', 'insert', null, 'S'),
      ('attack_modules_update', 'attack_modules', 'update', 'S', 'S'),
      ('attack_modules_delete', 'attack_modules', 'delete', 'S', null),
      ('badges_select', 'badges', 'select', 'true', null),
      ('badges_insert', 'badges', 'insert', null, 'S'),
      ('badges_update', 'badges', 'update', 'S', 'S'),
      ('badges_delete', 'badges', 'delete', 'S', null),
      ('organizations_select', 'organizations', 'select', 'OSEL', null),
      ('organizations_insert', 'organizations', 'insert', null, 'ORG'),
      ('organizations_update', 'organizations', 'update', 'ORG', 'ORG'),
      ('organizations_delete', 'organizations', 'delete', 'ORG', null),
      ('badges_earned_access',   'badges_earned',   'all', 'UIO', 'UIO'),
      ('level1_results_access',  'level1_results',  'all', 'UIO', 'UIO'),
      ('module_progress_access', 'module_progress', 'all', 'UIO', 'UIO'),
      ('events_access',          'events',          'all', 'UORG', 'UORG'),
      ('points_ledger_access',   'points_ledger',   'all', 'UORG', 'UORG'),
      ('profiles_access',        'profiles',        'all', 'PROF', 'PROF')
    ) as v(name, tbl, cmd, using_k, check_k)
  loop
    if exists (select 1 from pg_policies
                where schemaname = 'public' and tablename = p.tbl and policyname = p.name) then
      continue;
    end if;
    -- self OR (org_admin AND same org) OR super_admin, as production writes it
    user_rule := format('((user_id = %s) OR (%s AND ( SELECT private.user_in_my_org(%I.user_id) AS user_in_my_org)) OR %s)',
                        me, is_oadmin, p.tbl, is_super);
    org_rule  := format('((user_id = %s) OR (%s AND (org_id = %s)) OR %s)', me, is_oadmin, my_org, is_super);
    execute format('create policy %I on public.%I as permissive for %s to authenticated%s%s',
      p.name, p.tbl, p.cmd,
      case when p.using_k is null then '' else ' using (' || (
        case p.using_k
          when 'true' then 'true'
          when 'S'    then is_super
          when 'OSEL' then format('((id = %s) OR %s)', my_org, is_super)
          when 'ORG'  then format('((%s AND (id = %s)) OR %s)', is_oadmin, my_org, is_super)
          when 'UIO'  then user_rule
          when 'UORG' then org_rule
          when 'PROF' then format('((id = %s) OR (%s AND (org_id = %s)) OR %s)', me, is_oadmin, my_org, is_super)
        end) || ')' end,
      case when p.check_k is null then '' else ' with check (' || (
        case p.check_k
          when 'S'    then is_super
          when 'ORG'  then format('((%s AND (id = %s)) OR %s)', is_oadmin, my_org, is_super)
          when 'UIO'  then user_rule
          when 'UORG' then org_rule
          when 'PROF' then format('((id = %s) OR (%s AND (org_id = %s)) OR %s)', me, is_oadmin, my_org, is_super)
        end) || ')' end);
  end loop;
end $$;
