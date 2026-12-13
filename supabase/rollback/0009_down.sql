-- Rollback for 0009_level1_sessions: restores the state after 0008_world_data.
-- WARNING: drops every Level 1 v2 session, decision and the seeded answer keys. level1_results, points_ledger,
-- module_progress and badges_earned rows written through level1_record_result stay.
-- Run 0010_down.sql first (level2-shift grades through attack_answer_keys).

drop function if exists public.level1_record_result(uuid, uuid, int, text, jsonb, jsonb, text[], boolean);

drop table if exists public.level1_decisions;
drop table if exists public.level1_sessions;
drop table if exists public.attack_answer_keys;
