-- Rollback for 0010_level2_shifts: restores the state after 0009_level1_sessions.
-- WARNING: drops every stored Level 2 shift and the players' staircase. level2_results / level2_sessions rows stay,
-- but lose shift_id, attack_id, beat and choice_key.

drop function if exists public.level2_record_result(uuid, jsonb, text, text, int, int);

drop index if exists public.level2_results_shift_idx;
alter table public.level2_sessions drop column if exists shift_id;
alter table public.level2_results  drop column if exists choice_key;
alter table public.level2_results  drop column if exists beat;
alter table public.level2_results  drop column if exists attack_id;
alter table public.level2_results  drop column if exists shift_id;

drop table if exists public.skill_state;
drop table if exists public.level2_shifts;
