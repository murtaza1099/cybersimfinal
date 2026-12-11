-- Task A3: server-side rate limit for access-key login (supabase/functions/key-login).
-- One row per FAILED key-login attempt. Only the Edge Function (service role) reads or writes it.
-- ip_hash / key_hash = HMAC-SHA256 of the client IP / submitted key (never the raw values);
-- key_prefix = at most the key type ("EMP-", "ORG-"). Limits: per key 5 / 10 min, per IP 50 / 10 min (lock 15 min).

create table if not exists public.login_attempts (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  key_hash text not null,
  key_prefix text not null default '' check (char_length(key_prefix) <= 4),
  attempted_at timestamptz not null default now()
);

create index if not exists login_attempts_ip_time_idx on public.login_attempts (ip_hash, attempted_at desc);
create index if not exists login_attempts_key_time_idx on public.login_attempts (key_hash, attempted_at desc);
create index if not exists login_attempts_time_idx on public.login_attempts (attempted_at);

alter table public.login_attempts enable row level security;
-- No policies on purpose. Supabase's default privileges grant new public tables to anon/authenticated: take them back.
revoke all on public.login_attempts from anon, authenticated;
grant select, insert, delete on public.login_attempts to service_role;

comment on table public.login_attempts is
  'Failed key-login attempts for rate limiting (A3). Service role only; rows older than 1 day are pruned by key-login.';
