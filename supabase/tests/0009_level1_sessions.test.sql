-- Task A5: Level 1 sessions. Players can read their own sessions and decisions but never write them, never see the
-- key map or the answer keys; only the service role records results, once per session, XP only for improvement.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

-- ── Fixtures (as postgres) ──────────────────────────────────────────────────────────────────
insert into public.organizations (id, name, org_key) values ('a0000000-0000-0000-0000-00000000001a', 'Org L1', 'ORG-LEVEL1A1');
insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-0000000000a1', 'authenticated', 'authenticated',
   'l1-a@test.invalid', '{"role":"employee","org_id":"a0000000-0000-0000-0000-00000000001a"}', '{"full_name":"Player A"}'),
  ('00000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-0000000000b2', 'authenticated', 'authenticated',
   'l1-b@test.invalid', '{"role":"employee","org_id":"a0000000-0000-0000-0000-00000000001a"}', '{"full_name":"Player B"}');
insert into public.attack_answer_keys (attack_id, beat, choice_key, grade, outcome) values ('fx-a4', 0, 'a', 'unsafe', 'Lost the session.');
insert into public.level1_sessions (id, user_id, role_key, pack, key_map, finished_at) values
  ('5e550000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-0000000000a1', 'finance', '{"events":[]}', '{"fx-a4#0":{"k1":"report"}}', null),
  ('5e550000-0000-0000-0000-000000000002', 'e1000000-0000-0000-0000-0000000000a1', 'finance', '{"events":[]}', '{}', now());
insert into public.level1_decisions (session_id, event_id, attack_id, opened_at) values
  ('5e550000-0000-0000-0000-000000000001', 'fx-a4', 'fx-a4', now());

-- ── Schema ──────────────────────────────────────────────────────────────────────────────────
select has_table('public', 'attack_answer_keys', 'attack_answer_keys exists');
select has_table('public', 'level1_sessions', 'level1_sessions exists');
select has_table('public', 'level1_decisions', 'level1_decisions exists');
select is((select bool_and(relrowsecurity) from pg_class where oid in
  ('public.attack_answer_keys'::regclass, 'public.level1_sessions'::regclass, 'public.level1_decisions'::regclass)), true, 'RLS on all three');
select throws_ok($$ insert into public.level1_sessions (user_id, role_key, pack, key_map)
  values ('e1000000-0000-0000-0000-0000000000a1', 'finance', '{}', '{}') $$, '23505', null, 'one unfinished session per player');
select lives_ok($$ insert into public.level1_sessions (user_id, role_key, pack, key_map)
  values ('e2000000-0000-0000-0000-0000000000b2', 'finance', '{}', '{}') $$, 'another player may have their own');
select throws_ok($$ insert into public.level1_decisions (session_id, event_id, attack_id)
  values ('5e550000-0000-0000-0000-000000000001', 'fx-a4', 'fx-a4') $$, '23505', null, 'one decision row per event');
select throws_ok($$ insert into public.attack_answer_keys (attack_id, beat, choice_key, grade) values ('x', 0, 'a', 'great') $$,
  '23514', null, 'answer key grade is checked');
select throws_ok($$ update public.level1_decisions set tells = -1 $$, '23514', null, 'tells cannot be negative');

-- ── Player A (owner) ────────────────────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

select is((select count(*)::int from public.level1_sessions), 2, 'owner sees their sessions');
select is((select pack from public.level1_sessions where id = '5e550000-0000-0000-0000-000000000001'), '{"events":[]}'::jsonb, 'owner reads the pack');
select throws_ok($$ select key_map from public.level1_sessions $$, '42501', null, 'owner cannot read the key map');
select is((select count(*)::int from public.level1_decisions), 1, 'owner sees their decisions');
select throws_ok($$ select grade from public.attack_answer_keys $$, '42501', null, 'answer keys are not readable');
select throws_ok($$ insert into public.level1_sessions (user_id, role_key, pack) values ('e1000000-0000-0000-0000-0000000000a1', 'it', '{}') $$,
  '42501', null, 'player cannot create a session');
select throws_ok($$ update public.level1_sessions set score = 1000 $$, '42501', null, 'player cannot set a score');
select throws_ok($$ update public.level1_decisions set grade = 'safe' $$, '42501', null, 'player cannot grade a decision');
select throws_ok($$ delete from public.level1_decisions $$, '42501', null, 'player cannot delete a decision');
select throws_ok($$ select public.level1_record_result('e1000000-0000-0000-0000-0000000000a1', null, 900, 'Advanced', '{}', '[]', '{}', true) $$,
  '42501', null, 'player cannot record a result');

-- ── Player B sees nothing of A ──────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"e2000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select is((select count(*)::int from public.level1_sessions where user_id = 'e1000000-0000-0000-0000-0000000000a1'), 0, 'no other sessions');
select is((select count(*)::int from public.level1_decisions), 0, 'no other decisions');

-- ── Service role records results ────────────────────────────────────────────────────────────
reset role;
set local role service_role;
select is(public.level1_record_result('e1000000-0000-0000-0000-0000000000a1', '5e550000-0000-0000-0000-000000000001', 600, 'Proficient',
  '{"version":2}', '[{"moduleId":"password","score":80},{"moduleId":"usbDrop","score":100}]', '{}', true), true, 'first finish records');
select is(public.level1_record_result('e1000000-0000-0000-0000-0000000000a1', '5e550000-0000-0000-0000-000000000001', 900, 'Advanced',
  '{"version":2}', '[]', '{}', true), false, 'a second finish of the same session records nothing');
select is((select array_agg(score) from public.level1_results where user_id = 'e1000000-0000-0000-0000-0000000000a1'), array[600], 'one result row');
select is((select score from public.level1_sessions where id = '5e550000-0000-0000-0000-000000000001'), 600, 'session keeps its score');
select is((select array_agg(delta order by balance_after) from public.points_ledger where user_id = 'e1000000-0000-0000-0000-0000000000a1'),
  array[600], 'first result: XP = score');
select is((select score from public.module_progress where user_id = 'e1000000-0000-0000-0000-0000000000a1' and module_id = 'password'), 80, 'module progress written');
select is((select level from public.profiles where id = 'e1000000-0000-0000-0000-0000000000a1'), 2, 'Level 2 unlocked');

-- replay (a later finished session): XP only for the improvement, never negative
select lives_ok($$ select public.level1_record_result('e1000000-0000-0000-0000-0000000000a1', null, 450, 'Developing', '{}', '[]', '{}', false) $$, 'worse replay recorded');
select lives_ok($$ select public.level1_record_result('e1000000-0000-0000-0000-0000000000a1', null, 700, 'Proficient', '{}', '[]', '{usb_warrior}', false) $$, 'better replay recorded');
select is((select array_agg(delta order by balance_after) from public.points_ledger where user_id = 'e1000000-0000-0000-0000-0000000000a1'),
  array[600, 100], 'XP only for improvement over the best score');
select is((select array_agg(badge_id) from public.badges_earned where user_id = 'e1000000-0000-0000-0000-0000000000a1'), array['usb_warrior'], 'badges written');

select * from finish();
rollback;
