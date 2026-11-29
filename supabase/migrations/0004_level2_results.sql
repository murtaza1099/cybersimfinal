-- Level 2 (Unity WebGL) results. Written by the signed-in employee's browser through the
-- Level 2 host bridge; every write is idempotent on (user_id, client/session-end id) because
-- Unity retries until it receives an acknowledgement and duplicates are expected.

create table if not exists public.level2_results (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles (id) on delete cascade,
  client_attempt_id text not null,
  session_id        text not null,
  save_key          text not null,
  role_key          text not null,
  scenario_id       text not null,
  family_id         text,
  is_attack         boolean not null default false,
  grade             text,
  correct           boolean,
  payload           jsonb not null default '{}'::jsonb,
  completed_at      timestamptz not null default now(),
  unique (user_id, client_attempt_id)
);
create index if not exists level2_results_user_idx on public.level2_results (user_id, completed_at);

create table if not exists public.level2_sessions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles (id) on delete cascade,
  session_end_id  text not null,
  session_id      text not null,
  save_key        text not null,
  role_key        text not null,
  reason          text,
  played          integer not null default 0,
  safe            integer not null default 0,
  duration_seconds integer not null default 0,
  payload         jsonb not null default '{}'::jsonb,
  ended_at        timestamptz not null default now(),
  unique (user_id, session_end_id)
);
create index if not exists level2_sessions_user_idx on public.level2_sessions (user_id, ended_at);

alter table public.level2_results  enable row level security;
alter table public.level2_sessions enable row level security;

-- level2_results
drop policy if exists level2_results_super on public.level2_results;
create policy level2_results_super on public.level2_results
  for all to authenticated
  using (private.auth_role() = 'super_admin')
  with check (private.auth_role() = 'super_admin');

drop policy if exists level2_results_org_admin on public.level2_results;
create policy level2_results_org_admin on public.level2_results
  for select to authenticated
  using (private.auth_role() = 'org_admin' and private.user_in_my_org(user_id));

drop policy if exists level2_results_self_select on public.level2_results;
create policy level2_results_self_select on public.level2_results
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists level2_results_self_insert on public.level2_results;
create policy level2_results_self_insert on public.level2_results
  for insert to authenticated
  with check (user_id = auth.uid());

-- level2_sessions
drop policy if exists level2_sessions_super on public.level2_sessions;
create policy level2_sessions_super on public.level2_sessions
  for all to authenticated
  using (private.auth_role() = 'super_admin')
  with check (private.auth_role() = 'super_admin');

drop policy if exists level2_sessions_org_admin on public.level2_sessions;
create policy level2_sessions_org_admin on public.level2_sessions
  for select to authenticated
  using (private.auth_role() = 'org_admin' and private.user_in_my_org(user_id));

drop policy if exists level2_sessions_self_select on public.level2_sessions;
create policy level2_sessions_self_select on public.level2_sessions
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists level2_sessions_self_insert on public.level2_sessions;
create policy level2_sessions_self_insert on public.level2_sessions
  for insert to authenticated
  with check (user_id = auth.uid());
