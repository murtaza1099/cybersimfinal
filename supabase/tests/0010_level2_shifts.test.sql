-- Task D3: Level 2 shifts. One shift per player and date; players read their own shift (never the key map) and
-- staircase, write nothing; only the service role records a result, once per client attempt, with the staircase.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- ── Fixtures (as postgres) ──────────────────────────────────────────────────────────────────
insert into public.organizations (id, name, org_key) values ('a0000000-0000-0000-0000-00000000002a', 'Org L2', 'ORG-LEVEL2A1');
insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'e3000000-0000-0000-0000-0000000000a1', 'authenticated', 'authenticated',
   'l2-a@test.invalid', '{"role":"employee","org_id":"a0000000-0000-0000-0000-00000000002a"}', '{"full_name":"Player A"}'),
  ('00000000-0000-0000-0000-000000000000', 'e4000000-0000-0000-0000-0000000000b2', 'authenticated', 'authenticated',
   'l2-b@test.invalid', '{"role":"employee","org_id":"a0000000-0000-0000-0000-00000000002a"}', '{"full_name":"Player B"}');
insert into public.level2_shifts (id, user_id, shift_date, day_index, role_key, pack, key_map) values
  ('5f000000-0000-0000-0000-000000000001', 'e3000000-0000-0000-0000-0000000000a1', '2026-12-14', 1, 'finance', '{"scenarios":[]}', '{"x":{"attackId":"x"}}');

-- ── Schema ──────────────────────────────────────────────────────────────────────────────────
select has_table('public', 'level2_shifts', 'level2_shifts exists');
select has_table('public', 'skill_state', 'skill_state exists');
select is((select bool_and(relrowsecurity) from pg_class where oid in ('public.level2_shifts'::regclass, 'public.skill_state'::regclass)), true, 'RLS on both');
select throws_ok($$ insert into public.level2_shifts (user_id, shift_date, day_index, role_key, pack)
  values ('e3000000-0000-0000-0000-0000000000a1', '2026-12-14', 2, 'finance', '{}') $$, '23505', null, 'one shift per player and date');
select lives_ok($$ insert into public.level2_shifts (user_id, shift_date, day_index, role_key, pack)
  values ('e3000000-0000-0000-0000-0000000000a1', '2026-12-15', 2, 'finance', '{}') $$, 'next date is a new shift');
select throws_ok($$ insert into public.skill_state (user_id, family, difficulty) values ('e3000000-0000-0000-0000-0000000000a1', 'f', 'extreme') $$,
  '23514', null, 'difficulty is checked');
select has_column('public', 'level2_results', 'shift_id', 'results know their shift');
select has_column('public', 'level2_sessions', 'shift_id', 'shift ends know their shift');

-- ── Player A (owner) ────────────────────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e3000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select is((select count(*)::int from public.level2_shifts), 2, 'owner sees their shifts');
select is((select pack from public.level2_shifts where id = '5f000000-0000-0000-0000-000000000001'), '{"scenarios":[]}'::jsonb, 'owner reads the pack');
select throws_ok($$ select key_map from public.level2_shifts $$, '42501', null, 'owner cannot read the key map');
select throws_ok($$ insert into public.level2_shifts (user_id, shift_date, day_index, role_key, pack)
  values ('e3000000-0000-0000-0000-0000000000a1', '2026-12-20', 3, 'finance', '{}') $$, '42501', null, 'player cannot create a shift');
select throws_ok($$ insert into public.skill_state (user_id, family, difficulty) values ('e3000000-0000-0000-0000-0000000000a1', 'f', 'high') $$,
  '42501', null, 'player cannot write the staircase');
select throws_ok($$ insert into public.level2_results (user_id, client_attempt_id, session_id, save_key, role_key, scenario_id)
  values ('e3000000-0000-0000-0000-0000000000a1', 'c', 's', 'k', 'finance', 'x') $$, '42501', null, 'player cannot write a result');
select throws_ok($$ select public.level2_record_result('e3000000-0000-0000-0000-0000000000a1', '{}', null, null, 0, 0) $$,
  '42501', null, 'player cannot call the recorder');

-- ── Player B sees nothing of A ──────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"e4000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select is((select count(*)::int from public.level2_shifts), 0, 'no other shifts');

-- ── Service role records results ────────────────────────────────────────────────────────────
reset role;
set local role service_role;
select is(public.level2_record_result('e3000000-0000-0000-0000-0000000000a1',
  '{"clientAttemptId":"ca-1","sessionId":"5f000000-0000-0000-0000-000000000001","saveKey":"l2.x","roleKey":"finance","scenarioId":"finance-x","familyId":"bec","isAttack":true,"grade":"unsafe","correct":false,"payload":{"grade":"safe"},"shiftId":"5f000000-0000-0000-0000-000000000001","attackId":"x","beat":0,"choiceKey":"a"}',
  'bec', 'low', 0, 0), 'stored', 'first result stored with a new staircase row');
select is((select grade || '/' || correct::text || '/' || attack_id from public.level2_results where client_attempt_id = 'ca-1'),
  'unsafe/false/x', 'server grade stored');
select is((select difficulty || '/' || streak || '/' || version from public.skill_state where family = 'bec'), 'low/0/1', 'staircase row created');
select is(public.level2_record_result('e3000000-0000-0000-0000-0000000000a1',
  '{"clientAttemptId":"ca-1","sessionId":"s","saveKey":"k","roleKey":"finance","scenarioId":"finance-x","isAttack":true,"grade":"safe","correct":true}',
  'bec', 'medium', 0, 1), 'duplicate', 'a replayed attempt is a duplicate');
select is((select version from public.skill_state where family = 'bec'), 1, 'a duplicate never moves the staircase');
select is(public.level2_record_result('e3000000-0000-0000-0000-0000000000a1',
  '{"clientAttemptId":"ca-2","sessionId":"s","saveKey":"k","roleKey":"finance","scenarioId":"finance-y","isAttack":true,"grade":"safe","correct":true}',
  'bec', 'low', 1, 7), 'conflict', 'a stale staircase version is a conflict');
select is((select count(*)::int from public.level2_results where client_attempt_id = 'ca-2'), 0, 'a conflict writes no result');
select is(public.level2_record_result('e3000000-0000-0000-0000-0000000000a1',
  '{"clientAttemptId":"ca-3","sessionId":"s","saveKey":"k","roleKey":"finance","scenarioId":"finance-z","isAttack":false,"grade":"safe","correct":true}',
  null, null, 0, 0), 'stored', 'a legit result stores without the staircase');

select * from finish();
rollback;
