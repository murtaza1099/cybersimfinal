-- Task A5: server-run Level 1 sessions.
-- The level1-session Edge Function (service role) creates sessions, stamps times, grades decisions against
-- attack_answer_keys and records results. Players may only SELECT their own sessions (without the key map)
-- and decisions; answer keys are readable by no client.

-- 1. Answer keys (seeded by Task B4) ------------------------------------------------------------------------
create table if not exists public.attack_answer_keys (
  attack_id  text not null,
  beat       int  not null check (beat >= 0),
  choice_key text not null,
  grade      text not null check (grade in ('safe', 'partial', 'unsafe', 'overcautious')),
  outcome    text not null default '',
  primary key (attack_id, beat, choice_key)
);
alter table public.attack_answer_keys enable row level security;
revoke all on public.attack_answer_keys from anon, authenticated;

-- 2. Sessions ------------------------------------------------------------------------------------------------
create table if not exists public.level1_sessions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  role_key    text not null check (role_key in ('general', 'finance', 'hr', 'it', 'software-engineer', 'exec')),
  pack        jsonb not null,
  key_map     jsonb not null default '{}'::jsonb,
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  score       int check (score between 0 and 1000),
  band        text check (band in ('Beginner', 'Developing', 'Proficient', 'Advanced'))
);
-- One unfinished session per player: a second start (refresh, second tab) resumes it.
create unique index if not exists level1_sessions_one_open on public.level1_sessions (user_id) where finished_at is null;
create index if not exists level1_sessions_user on public.level1_sessions (user_id, started_at desc);

alter table public.level1_sessions enable row level security;
drop policy if exists level1_sessions_owner_select on public.level1_sessions;
create policy level1_sessions_owner_select on public.level1_sessions
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.level1_sessions from anon, authenticated;
-- Column grant: the key map (public action id → real action) is never readable by the player.
grant select (id, user_id, role_key, pack, started_at, finished_at, score, band) on public.level1_sessions to authenticated;

-- 3. Decisions (one row per event; chains advance `beat` until a final grade) --------------------------------
create table if not exists public.level1_decisions (
  session_id uuid not null references public.level1_sessions(id) on delete cascade,
  event_id   text not null,
  attack_id  text not null,
  beat       int  not null default 0 check (beat >= 0),
  choice_key text,
  grade      text check (grade in ('safe', 'partial', 'unsafe', 'overcautious')),
  tells      int  not null default 0 check (tells >= 0),
  opened_at  timestamptz,
  decided_at timestamptz,
  unique (session_id, event_id)
);
alter table public.level1_decisions enable row level security;
drop policy if exists level1_decisions_owner_select on public.level1_decisions;
create policy level1_decisions_owner_select on public.level1_decisions
  for select to authenticated using (
    exists (select 1 from public.level1_sessions s where s.id = session_id and s.user_id = (select auth.uid()))
  );
revoke all on public.level1_decisions from anon, authenticated;
grant select on public.level1_decisions to authenticated;

-- 4. Recording a result (Level 1 v2 finish, and the v1 legacy-result bridge) --------------------------------
-- Atomic: claims the session once (a second finish records nothing), then writes level1_results,
-- points_ledger (XP = improvement over the best previous Level 1 score, never negative), module_progress,
-- badges_earned and the Level 2 unlock.
create or replace function public.level1_record_result(
  p_user     uuid,
  p_session  uuid,
  p_score    int,
  p_band     text,
  p_details  jsonb,
  p_modules  jsonb,
  p_badges   text[],
  p_unlock   boolean
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_best int;
  v_org  uuid;
  v_now  timestamptz := now();
begin
  if p_session is not null then
    update public.level1_sessions
       set finished_at = v_now, score = p_score, band = p_band
     where id = p_session and user_id = p_user and finished_at is null;
    if not found then
      return false;
    end if;
  end if;

  select coalesce(max(score), 0) into v_best from public.level1_results where user_id = p_user;
  select org_id into v_org from public.profiles where id = p_user;

  insert into public.level1_results (user_id, score, details, completed_at)
  values (p_user, p_score, coalesce(p_details, '{}'::jsonb), v_now);

  if p_score > v_best then
    insert into public.points_ledger (user_id, org_id, delta, reason)
    values (p_user, v_org, p_score - v_best, 'Level 1 best score');
  end if;

  insert into public.module_progress (user_id, module_id, score, completed_at)
  select p_user, m->>'moduleId', (m->>'score')::int, v_now
    from jsonb_array_elements(coalesce(p_modules, '[]'::jsonb)) as m
  on conflict (user_id, module_id) do update set score = excluded.score, completed_at = excluded.completed_at;

  insert into public.badges_earned (user_id, badge_id)
  select p_user, b from unnest(coalesce(p_badges, '{}')) as b
  on conflict (user_id, badge_id) do nothing;

  if p_unlock then
    update public.profiles set level = 2 where id = p_user and level < 2;
  end if;
  return true;
end;
$$;
revoke execute on function public.level1_record_result(uuid, uuid, int, text, jsonb, jsonb, text[], boolean) from public, anon, authenticated;
grant execute on function public.level1_record_result(uuid, uuid, int, text, jsonb, jsonb, text[], boolean) to service_role;
