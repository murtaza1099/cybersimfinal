-- Test-only: enables pgTAP inside the test transaction (never a production migration)
-- and proves `npm run test:db` reaches the local database.
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);
select has_table('public', 'profiles', 'profiles table exists');
select has_table('public', 'points_ledger', 'points_ledger table exists');
select * from finish();
rollback;
