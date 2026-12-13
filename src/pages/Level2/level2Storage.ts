import { supabase } from '@/lib/supabase';
import type { ScenarioResultPayload, SessionEndPayload } from './level2Contract';

// Task D3: results and shift ends go to the level2-shift Edge Function, which re-grades them against its own copy of
// the shift (client grades are ignored) and writes level2_results / level2_sessions. The browser writes neither (A1).

/** Resolves only when the server stored the result (or already had it: idempotent on clientAttemptId). */
export async function persistLevel2Result(payload: ScenarioResultPayload): Promise<void> {
  const { error } = await supabase.functions.invoke('level2-shift/result', { method: 'POST', body: payload });
  if (error) throw new Error(error instanceof Error ? error.message : 'Result not stored.');
}

/** Resolves once the server recorded the shift end (idempotent on sessionEndId). */
export async function persistLevel2SessionEnd(payload: SessionEndPayload): Promise<void> {
  const { error } = await supabase.functions.invoke('level2-shift/session-end', { method: 'POST', body: payload });
  if (error) throw new Error(error instanceof Error ? error.message : 'Shift end not stored.');
}

/** Cheap check used by the dashboard: has this employee finished at least one Level 2 shift? */
export async function hasCompletedLevel2Shift(userId: string): Promise<boolean> {
  const { count, error } = await supabase
    .from('level2_sessions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .in('reason', ['pack-exhausted', 'day-complete']);
  if (error) return false;
  return (count ?? 0) > 0;
}
