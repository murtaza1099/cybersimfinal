-- Task A1: employees cannot change role, org, points or results; role/org come only from app_metadata.
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

-- ── Fixtures (as postgres) ──────────────────────────────────────────────────────────────────
insert into public.organizations (id, name, org_key) values
  ('a0000000-0000-0000-0000-00000000000a', 'Org A', 'ORG-TESTA001'),
  ('b0000000-0000-0000-0000-00000000000b', 'Org B', 'ORG-TESTB001');

-- Users are created the way the Edge Functions create them: role/org in app_metadata.
insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated',
   'emp-a@test.invalid', '{"role":"employee","org_id":"a0000000-0000-0000-0000-00000000000a"}', '{"full_name":"Emp A"}'),
  ('00000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated',
   'emp-b@test.invalid', '{"role":"employee","org_id":"b0000000-0000-0000-0000-00000000000b"}', '{"full_name":"Emp B"}'),
  ('00000000-0000-0000-0000-000000000000', 'ad000000-0000-0000-0000-0000000000ad', 'authenticated', 'authenticated',
   'admin-a@test.invalid', '{"role":"org_admin","org_id":"a0000000-0000-0000-0000-00000000000a"}', '{"full_name":"Admin A"}'),
  ('00000000-0000-0000-0000-000000000000', '5a000000-0000-0000-0000-00000000005a', 'authenticated', 'authenticated',
   'super@test.invalid', '{"role":"super_admin"}', '{"full_name":"Super"}'),
  -- Self-chosen role and org in user_metadata (what a public sign-up can send) must be ignored.
  ('00000000-0000-0000-0000-000000000000', 'ee000000-0000-0000-0000-0000000000ee', 'authenticated', 'authenticated',
   'meta-role@test.invalid', '{}',
   '{"full_name":"Meta","role":"super_admin","org_id":"a0000000-0000-0000-0000-00000000000a"}');

insert into public.points_ledger (user_id, org_id, delta, reason)
  values ('e2000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-00000000000b', 10, 'fixture');

-- ── Profile trigger: role and org only from app_metadata ────────────────────────────────────
select is((select role from public.profiles where email = 'meta-role@test.invalid'), 'employee'::public.user_role,
  'user_metadata.role is ignored (default employee)');
select is((select org_id from public.profiles where email = 'meta-role@test.invalid'), null,
  'user_metadata.org_id is ignored');
select is((select full_name from public.profiles where email = 'meta-role@test.invalid'), 'Meta',
  'full_name still comes from user_metadata');
select is((select role from public.profiles where email = 'admin-a@test.invalid'), 'org_admin'::public.user_role,
  'app_metadata.role is honoured');
select is((select org_id from public.profiles where email = 'emp-a@test.invalid'), 'a0000000-0000-0000-0000-00000000000a'::uuid,
  'app_metadata.org_id is honoured');

-- GoTrue's admin createUser inserts the user first and writes app_metadata in a later UPDATE.
insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-00000000000c', 'authenticated', 'authenticated',
   'late-meta@test.invalid', '{"provider":"email"}', '{"full_name":"Late"}');
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"org_admin","org_id":"b0000000-0000-0000-0000-00000000000b"}'
  where id = 'c0000000-0000-0000-0000-00000000000c';
select is((select role from public.profiles where id = 'c0000000-0000-0000-0000-00000000000c'), 'org_admin'::public.user_role,
  'app_metadata.role written after insert reaches the profile');
select is((select org_id from public.profiles where id = 'c0000000-0000-0000-0000-00000000000c'), 'b0000000-0000-0000-0000-00000000000b'::uuid,
  'app_metadata.org_id written after insert reaches the profile');
-- A later user_metadata change (client-writable via updateUser) changes nothing.
update auth.users set raw_user_meta_data = raw_user_meta_data || '{"role":"super_admin","org_id":"a0000000-0000-0000-0000-00000000000a"}'
  where id = 'e1000000-0000-0000-0000-000000000001';
select is((select role from public.profiles where id = 'e1000000-0000-0000-0000-000000000001'), 'employee'::public.user_role,
  'user_metadata.role update is ignored');
-- An app_metadata update without role/org (e.g. provider linking) leaves the profile alone.
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"providers":["email"]}'
  where id = 'ad000000-0000-0000-0000-0000000000ad';
select is((select role from public.profiles where id = 'ad000000-0000-0000-0000-0000000000ad'), 'org_admin'::public.user_role,
  'unrelated app_metadata update keeps the role');

-- ── As employee A ───────────────────────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);

select throws_ok($$ update public.profiles set role = 'super_admin' where id = auth.uid() $$, '42501', null, 'employee cannot change role');
select throws_ok($$ update public.profiles set org_id = gen_random_uuid() where id = auth.uid() $$, '42501', null, 'employee cannot change org');
select throws_ok($$ update public.profiles set xp = 99999 where id = auth.uid() $$, '42501', null, 'employee cannot change xp');
select throws_ok($$ update public.profiles set level = 2 where id = auth.uid() $$, '42501', null, 'employee cannot change level');
select throws_ok($$ update public.profiles set access_key = 'EMP-STOLEN01' where id = auth.uid() $$, '42501', null, 'employee cannot change access key');
select throws_ok($$ insert into public.profiles (id, email, role) values (gen_random_uuid(), 'x@test.invalid', 'super_admin') $$, '42501', null, 'employee cannot insert profiles');
select throws_ok($$ delete from public.profiles where id = auth.uid() $$, '42501', null, 'employee cannot delete profiles');

select throws_ok($$ insert into public.points_ledger (user_id, delta, reason) values (auth.uid(), 5000, 'x') $$, '42501', null, 'employee cannot add points');
select throws_ok($$ delete from public.points_ledger where user_id = auth.uid() $$, '42501', null, 'employee cannot delete points');
select throws_ok($$ insert into public.level1_results (user_id, score) values (auth.uid(), 999) $$, '42501', null, 'employee cannot write level1_results');
select throws_ok($$ insert into public.level2_results (user_id, client_attempt_id, session_id, save_key, role_key, scenario_id) values (auth.uid(), 'a', 's', 'k', 'it', 'it-1') $$, '42501', null, 'employee cannot write level2_results');
select throws_ok($$ insert into public.level2_sessions (user_id, session_end_id, session_id, save_key, role_key) values (auth.uid(), 'e', 's', 'k', 'it') $$, '42501', null, 'employee cannot write level2_sessions');
select throws_ok($$ insert into public.module_progress (user_id, module_id, score) values (auth.uid(), 'phishing', 100) $$, '42501', null, 'employee cannot write module_progress');
select throws_ok($$ insert into public.badges_earned (user_id, badge_id) values (auth.uid(), 'any') $$, '42501', null, 'employee cannot write badges_earned');
select throws_ok($$ insert into public.events (user_id, type) values (auth.uid(), 'x') $$, '42501', null, 'employee cannot write events');

select lives_ok($$ update public.profiles set last_active = now() where id = auth.uid() $$, 'employee can touch last_active');
select lives_ok($$ update public.profiles set full_name = 'Emp A2' where id = auth.uid() $$, 'employee can change full_name');
select lives_ok($$ select * from public.points_ledger where user_id = auth.uid() $$, 'employee can read own points');
select is((select count(*)::int from public.points_ledger), 0, 'employee sees no other user''s points');
select is((select count(*)::int from public.profiles where org_id = 'b0000000-0000-0000-0000-00000000000b'), 0,
  'employee cannot see another org''s profiles');

-- ── As org admin A ──────────────────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"ad000000-0000-0000-0000-0000000000ad","role":"authenticated"}', true);
select throws_ok($$ update public.profiles set role = 'super_admin' where id = 'e1000000-0000-0000-0000-000000000001' $$, '42501', null, 'org admin cannot promote an employee');
select throws_ok($$ update public.profiles set role = 'super_admin' where id = auth.uid() $$, '42501', null, 'org admin cannot promote itself');
select throws_ok($$ update public.profiles set org_id = 'b0000000-0000-0000-0000-00000000000b' where id = 'e1000000-0000-0000-0000-000000000001' $$, '42501', null, 'org admin cannot move an employee to another org');
select is((select count(*)::int from public.profiles where org_id = 'a0000000-0000-0000-0000-00000000000a'), 2,
  'org admin sees the profiles of its own org');

-- ── As super admin ──────────────────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"5a000000-0000-0000-0000-00000000005a","role":"authenticated"}', true);
select lives_ok($$ update public.profiles set job_role = 'finance' where id = 'e1000000-0000-0000-0000-000000000001' $$, 'super admin can edit a profile');
select throws_ok($$ insert into public.points_ledger (user_id, delta, reason) values ('e1000000-0000-0000-0000-000000000001', 5, 'x') $$, '42501', null, 'super admin cannot write points from the client');

-- ── As service role (Edge Functions) ────────────────────────────────────────────────────────
reset role;
set local role service_role;
select lives_ok($$ insert into public.points_ledger (user_id, org_id, delta, reason) values ('e1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', 40, 'graded') $$, 'service role can write points');
select is((select xp from public.profiles where id = 'e1000000-0000-0000-0000-000000000001'), 40, 'points trigger still updates xp');
select lives_ok($$ update public.profiles set access_key = 'EMP-TESTA001', level = 2 where id = 'e1000000-0000-0000-0000-000000000001' $$, 'service role can set access key and level');

select * from finish();
rollback;
