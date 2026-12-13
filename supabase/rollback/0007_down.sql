-- Rollback for 0007_login_attempts: restores the state after 0006_integrity_lockdown.
-- Drops the key-login failure log; the deployed key-login must be rolled back first (it writes this table).

drop table if exists public.login_attempts;
