-- Task D3: daily Level 2 shifts composed and graded on the server (docs/contracts/level2-shift.md, S3).
-- The Edge Function level2-shift (service role) writes everything here. Players may read their own shifts (never the
-- key map) and their own staircase; they write nothing. Results keep going to level2_results / level2_sessions,
-- which A1 (0006) already closed to client writes; they gain the shift they belong to and the server's re-grade.

-- 1. Shifts: one per player and org-local calendar date -------------------------------------------------------
create table if not exists public.level2_shifts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  shift_date  date not null,
  day_index   int  not null check (day_index >= 1),
  role_key    text not null check (role_key in ('general', 'finance', 'hr', 'it', 'software-engineer', 'exec')),
  pack        jsonb not null,
  key_map     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  unique (user_id, shift_date)
);
alter table public.level2_shifts enable row level security;
drop policy if exists level2_shifts_owner_select on public.level2_shifts;
create policy level2_shifts_owner_select on public.level2_shifts
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.level2_shifts from anon, authenticated;
-- Column grant: the key map (shown key → bank key, callbacks) is never readable by the player.
grant select (id, user_id, shift_date, day_index, role_key, pack, created_at) on public.level2_shifts to authenticated;

-- 2. Staircase per family ---------------------------------------------------------------------------------------
create table if not exists public.skill_state (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  family     text not null,
  difficulty text not null check (difficulty in ('low', 'medium', 'high')),
  streak     int  not null default 0 check (streak >= 0),
  version    int  not null default 1 check (version >= 1),
  updated_at timestamptz not null default now(),
  primary key (user_id, family)
);
alter table public.skill_state enable row level security;
drop policy if exists skill_state_owner_select on public.skill_state;
create policy skill_state_owner_select on public.skill_state
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.skill_state from anon, authenticated;
grant select on public.skill_state to authenticated;

-- 3. Results and shift ends know their shift ------------------------------------------------------------------
alter table public.level2_results  add column if not exists shift_id   uuid references public.level2_shifts(id) on delete set null;
alter table public.level2_results  add column if not exists attack_id  text;
alter table public.level2_results  add column if not exists beat       int;
alter table public.level2_results  add column if not exists choice_key text;
alter table public.level2_sessions add column if not exists shift_id   uuid references public.level2_shifts(id) on delete set null;
create index if not exists level2_results_shift_idx on public.level2_results (shift_id);

-- 4. Recording a result -----------------------------------------------------------------------------------------
-- Atomic: the result row (idempotent on client_attempt_id) and the family's staircase move together. The staircase
-- moves only if its version is still p_expected (0 = no row yet); otherwise nothing is written and 'conflict' tells
-- the Edge Function to re-read and retry. Returns 'stored' | 'duplicate' | 'conflict'.
create or replace function public.level2_record_result(
  p_user       uuid,
  p_row        jsonb,
  p_family     text,
  p_difficulty text,
  p_streak     int,
  p_expected   int
) returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.level2_results (
    user_id, client_attempt_id, session_id, save_key, role_key, scenario_id, family_id, is_attack, grade, correct,
    payload, shift_id, attack_id, beat, choice_key
  ) values (
    p_user, p_row->>'clientAttemptId', p_row->>'sessionId', p_row->>'saveKey', p_row->>'roleKey', p_row->>'scenarioId',
    p_row->>'familyId', (p_row->>'isAttack')::boolean, p_row->>'grade', (p_row->>'correct')::boolean,
    coalesce(p_row->'payload', '{}'::jsonb), (p_row->>'shiftId')::uuid, p_row->>'attackId', (p_row->>'beat')::int,
    p_row->>'choiceKey'
  ) on conflict (user_id, client_attempt_id) do nothing;
  if not found then
    return 'duplicate';
  end if;

  if p_family is not null then
    if p_expected = 0 then
      insert into public.skill_state (user_id, family, difficulty, streak, version)
      values (p_user, p_family, p_difficulty, p_streak, 1)
      on conflict (user_id, family) do nothing;
    else
      update public.skill_state
         set difficulty = p_difficulty, streak = p_streak, version = version + 1, updated_at = now()
       where user_id = p_user and family = p_family and version = p_expected;
    end if;
    if not found then
      raise exception 'skill_state moved' using errcode = '40001';
    end if;
  end if;
  return 'stored';
exception when serialization_failure then
  return 'conflict';
end;
$$;
revoke execute on function public.level2_record_result(uuid, jsonb, text, text, int, int) from public, anon, authenticated;
grant execute on function public.level2_record_result(uuid, jsonb, text, text, int, int) to service_role;
