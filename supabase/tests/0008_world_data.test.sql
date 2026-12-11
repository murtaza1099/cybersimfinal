-- Task A4: world data. Org admins manage their own org's world settings and key people; employees get no direct access.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

-- ── Fixtures (as postgres) ──────────────────────────────────────────────────────────────────
insert into public.organizations (id, name, org_key) values
  ('a0000000-0000-0000-0000-00000000000a', 'Org A', 'ORG-WORLDA01'),
  ('b0000000-0000-0000-0000-00000000000b', 'Org B', 'ORG-WORLDB01');
insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated',
   'w-emp-a@test.invalid', '{"role":"employee","org_id":"a0000000-0000-0000-0000-00000000000a"}', '{"full_name":"Emp A"}'),
  ('00000000-0000-0000-0000-000000000000', 'e3000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated',
   'w-emp-a2@test.invalid', '{"role":"employee","org_id":"a0000000-0000-0000-0000-00000000000a"}', '{"full_name":"Emp A2"}'),
  ('00000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated',
   'w-emp-b@test.invalid', '{"role":"employee","org_id":"b0000000-0000-0000-0000-00000000000b"}', '{"full_name":"Emp B"}'),
  ('00000000-0000-0000-0000-000000000000', 'ad000000-0000-0000-0000-0000000000ad', 'authenticated', 'authenticated',
   'w-admin-a@test.invalid', '{"role":"org_admin","org_id":"a0000000-0000-0000-0000-00000000000a"}', '{"full_name":"Admin A"}');

-- ── Schema ──────────────────────────────────────────────────────────────────────────────────
select has_column('public', 'organizations', 'domain', 'organizations.domain');
select col_default_is('public', 'organizations', 'time_zone', 'Asia/Karachi', 'time zone defaults to Asia/Karachi');
select col_default_is('public', 'organizations', 'locale', 'en-GB', 'locale defaults to en-GB');
select has_column('public', 'organizations', 'office_city', 'organizations.office_city');
select col_default_is('public', 'organizations', 'email_suite', 'microsoft', 'email suite defaults to microsoft');
select col_default_is('public', 'organizations', 'chat_app', 'Teams', 'chat app defaults to Teams');
select has_column('public', 'profiles', 'manager_id', 'profiles.manager_id');
select has_column('public', 'profiles', 'department', 'profiles.department');
select has_column('public', 'profiles', 'job_title', 'profiles.job_title');
select has_table('public', 'organization_people', 'organization_people exists');
select is((select relrowsecurity from pg_class where oid = 'public.organization_people'::regclass), true, 'RLS on organization_people');

-- ── Org admin of A ──────────────────────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"ad000000-0000-0000-0000-0000000000ad","role":"authenticated"}', true);

select lives_ok($$ update public.organizations set domain = 'orga.example', time_zone = 'Europe/London', office_city = 'Leeds',
  email_suite = 'google', chat_app = 'Slack' where id = 'a0000000-0000-0000-0000-00000000000a' $$, 'org admin saves world settings');
select throws_ok($$ update public.organizations set domain = 'Not A Domain' where id = 'a0000000-0000-0000-0000-00000000000a' $$,
  '23514', null, 'invalid domain rejected');
select throws_ok($$ update public.organizations set time_zone = 'Mars/Olympus' where id = 'a0000000-0000-0000-0000-00000000000a' $$,
  '23514', null, 'unknown time zone rejected');
select throws_ok($$ update public.organizations set chat_app = 'IRC' where id = 'a0000000-0000-0000-0000-00000000000a' $$,
  '23514', null, 'unknown chat app rejected');

select lives_ok($$ insert into public.organization_people (org_id, slot, display_name, job_title, phone) values
  ('a0000000-0000-0000-0000-00000000000a', 'ceo', 'Omar Siddiqui', 'Chief Executive', '555-0101'),
  ('a0000000-0000-0000-0000-00000000000a', 'cfo', 'Emp A2', 'CFO', '') $$, 'org admin adds key people');
select lives_ok($$ update public.organization_people set profile_id = 'e3000000-0000-0000-0000-000000000003'
  where org_id = 'a0000000-0000-0000-0000-00000000000a' and slot = 'cfo' $$, 'key person can be linked to a profile in the same org');
select throws_ok($$ update public.organization_people set profile_id = 'e2000000-0000-0000-0000-000000000002'
  where org_id = 'a0000000-0000-0000-0000-00000000000a' and slot = 'cfo' $$, '23514', null, 'profile from another org rejected');
select throws_ok($$ insert into public.organization_people (org_id, slot, display_name) values
  ('a0000000-0000-0000-0000-00000000000a', 'cto', 'X') $$, '23514', null, 'unknown slot rejected');
select throws_ok($$ insert into public.organization_people (org_id, slot, display_name, phone) values
  ('a0000000-0000-0000-0000-00000000000a', 'hr_partner', 'X', '0300-1234567') $$, '23514', null, 'only official 555-0100..0149 lines');
select throws_ok($$ insert into public.organization_people (org_id, slot, display_name) values
  ('a0000000-0000-0000-0000-00000000000a', 'ceo', 'Second CEO') $$, '23505', null, 'one person per slot');
select throws_ok($$ insert into public.organization_people (org_id, slot, display_name) values
  ('b0000000-0000-0000-0000-00000000000b', 'ceo', 'Not mine') $$, '42501', null, 'org admin cannot write another org');
select is((select count(*)::int from public.organization_people), 2, 'org admin sees only own org people');

select lives_ok($$ update public.profiles set manager_id = 'ad000000-0000-0000-0000-0000000000ad', department = 'Finance', job_title = 'Analyst'
  where id = 'e1000000-0000-0000-0000-000000000001' $$, 'org admin sets manager, department, job title');
select throws_ok($$ update public.profiles set role = 'org_admin' where id = 'e1000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'org admin still cannot change role');
reset role;

-- manager from another org (even as postgres / service role)
select throws_ok($$ update public.profiles set manager_id = 'e2000000-0000-0000-0000-000000000002' where id = 'e1000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'manager must be in the same org');
select throws_ok($$ update public.profiles set manager_id = id where id = 'e1000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'nobody is their own manager');

-- ── Employee of A ───────────────────────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select is((select count(*)::int from public.organization_people), 0, 'employee cannot read key people');
select throws_ok($$ insert into public.organization_people (org_id, slot, display_name) values
  ('a0000000-0000-0000-0000-00000000000a', 'hr_partner', 'Me') $$, '42501', null, 'employee cannot add key people');
select throws_ok($$ update public.profiles set department = 'IT' where id = 'e1000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'employee cannot change own department');
select is((select domain from public.organizations where id = 'a0000000-0000-0000-0000-00000000000a'), 'orga.example', 'employee reads own org domain');
reset role;

set local role anon;
select throws_ok($$ select * from public.organization_people $$, '42501', null, 'anon has no access');
reset role;

select * from finish();
rollback;
