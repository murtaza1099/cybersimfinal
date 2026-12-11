-- Task A3: login_attempts is written and read only by the key-login Edge Function (service role).
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

select has_table('public', 'login_attempts', 'login_attempts exists');
select columns_are('public', 'login_attempts', array['id', 'ip_hash', 'key_hash', 'key_prefix', 'attempted_at'], 'only hashed IP, hashed key, key type prefix and time');
select is((select relrowsecurity from pg_class where oid = 'public.login_attempts'::regclass), true, 'RLS enabled');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'login_attempts'), 0, 'no policies: clients get nothing');
select has_index('public', 'login_attempts', 'login_attempts_ip_time_idx', 'lookup index on (ip_hash, attempted_at)');
select has_index('public', 'login_attempts', 'login_attempts_key_time_idx', 'lookup index on (key_hash, attempted_at)');

set local role service_role;
select lives_ok($$ insert into public.login_attempts (ip_hash, key_hash, key_prefix) values (repeat('a', 64), repeat('c', 64), 'EMP-') $$, 'service role can record a failure');
select throws_ok($$ insert into public.login_attempts (ip_hash, key_hash, key_prefix) values (repeat('b', 64), repeat('c', 64), 'EMP-SECRET') $$, '23514', null, 'key_prefix longer than 4 chars is rejected');
reset role;

set local role anon;
select throws_ok($$ select * from public.login_attempts $$, '42501', null, 'anon cannot read');
reset role;

set local role authenticated;
select throws_ok($$ select * from public.login_attempts $$, '42501', null, 'authenticated cannot read');
select throws_ok($$ insert into public.login_attempts (ip_hash, key_hash, key_prefix) values ('x', 'y', 'EMP-') $$, '42501', null, 'authenticated cannot write');
reset role;

select * from finish();
rollback;
