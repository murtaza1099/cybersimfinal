import { supabase } from '@/lib/supabase';
import type { Json } from '@/lib/database.types';
import type { ScenarioResultPayload, SessionEndPayload, SessionPackLike } from './level2Contract';

/** Throws when the row is not durably stored; "already stored" counts as success (idempotent replay). */
export async function persistLevel2Result(userId: string, payload: ScenarioResultPayload, pack: SessionPackLike): Promise<void> {
  const { error } = await supabase.from('level2_results').upsert(
    {
      user_id: userId,
      client_attempt_id: String(payload.clientAttemptId),
      session_id: String(payload.sessionId),
      save_key: String(pack.saveKey),
      role_key: String(pack.player?.roleKey),
      scenario_id: String(payload.scenarioId),
      family_id: typeof payload.familyId === 'string' ? payload.familyId : null,
      is_attack: payload.isAttack === true,
      grade: typeof payload.grade === 'string' ? payload.grade : null,
      correct: typeof payload.correct === 'boolean' ? payload.correct : null,
      payload: payload as unknown as Json,
    },
    { onConflict: 'user_id,client_attempt_id', ignoreDuplicates: true },
  );
  if (error) throw new Error(error.message);
}

export async function persistLevel2SessionEnd(userId: string, payload: SessionEndPayload, pack: SessionPackLike): Promise<void> {
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0);
  const { error } = await supabase.from('level2_sessions').upsert(
    {
      user_id: userId,
      session_end_id: String(payload.sessionEndId),
      session_id: String(payload.sessionId),
      save_key: String(pack.saveKey),
      role_key: String(pack.player?.roleKey),
      reason: typeof payload.reason === 'string' ? payload.reason : null,
      played: num(payload.played),
      safe: num(payload.safe),
      duration_seconds: num(payload.durationSeconds),
      payload: payload as unknown as Json,
    },
    { onConflict: 'user_id,session_end_id', ignoreDuplicates: true },
  );
  if (error) throw new Error(error.message);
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
