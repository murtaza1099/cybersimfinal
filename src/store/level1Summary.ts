// Task A6: what the dashboards show for Level 1. Read-only views of server results (level1_results rows
// written by the level1-session Edge Function); nothing here grades or scores.
import type { Band } from '../../supabase/functions/_shared/scoring';

export const LEGACY_LABEL = 'Level 1 (old version)';
const BANDS: readonly Band[] = ['Beginner', 'Developing', 'Proficient', 'Advanced'];

export interface Level1ResultRow {
  score: number;
  completed_at: string;
  details: unknown;
}

export type Level1Summary =
  | { kind: 'session'; score: number; band: Band; text: string; completedAt: string; events: { attackId: string; correct: boolean }[] }
  | { kind: 'legacy'; score: number; text: string; completedAt: string };

/** content/build/families.json (Task B4): every emitted attack id → its bank id and family. */
export interface FamilyMap {
  version: number;
  ids: Record<string, { bankId: string; family: string }>;
}

export interface FamilyAccuracy {
  family: string;
  correct: number;
  total: number;
  accuracy: number;
}

export const formatSessionScore = (score: number, band: Band) => `${score} / 1000 · ${band}`;

type V2Details = { version: 2; band: Band; events: { attackId: string; correct: boolean }[] };

function v2Details(details: unknown): V2Details | null {
  if (!details || typeof details !== 'object') return null;
  const d = details as Record<string, unknown>;
  if (d.version !== 2 || !BANDS.includes(d.band as Band)) return null;
  const events = Array.isArray(d.events)
    ? d.events.flatMap((e) => {
        const r = e as Record<string, unknown>;
        return typeof r?.attackId === 'string' && typeof r.correct === 'boolean' ? [{ attackId: r.attackId, correct: r.correct }] : [];
      })
    : [];
  return { version: 2, band: d.band as Band, events };
}

const latest = <T extends { completed_at: string }>(rows: T[]) =>
  [...rows].sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''))[0];

/** Latest server (v2) session result; a v1 row only when there is no v2 result. */
export function summarizeLevel1(rows: Level1ResultRow[]): Level1Summary | null {
  const sessions = rows.flatMap((r) => {
    const d = v2Details(r.details);
    return d ? [{ ...r, d }] : [];
  });
  const s = latest(sessions);
  if (s) {
    return { kind: 'session', score: s.score, band: s.d.band, text: formatSessionScore(s.score, s.d.band), completedAt: s.completed_at, events: s.d.events };
  }
  const l = latest(rows.filter((r) => (r.details as { version?: unknown } | null)?.version !== 2));
  if (!l) return null;
  return { kind: 'legacy', score: l.score, text: `${LEGACY_LABEL} · ${l.score} points`, completedAt: l.completed_at };
}

/** Per-family share of Correct events (server's `correct`), weakest family first; unknown ids are skipped. */
export function familyAccuracy(events: { attackId: string; correct: boolean }[], families: FamilyMap): FamilyAccuracy[] {
  const byFamily = new Map<string, { correct: number; total: number }>();
  for (const e of events) {
    const family = families.ids[e.attackId]?.family;
    if (!family) continue;
    const f = byFamily.get(family) ?? { correct: 0, total: 0 };
    f.total += 1;
    if (e.correct) f.correct += 1;
    byFamily.set(family, f);
  }
  return [...byFamily]
    .map(([family, f]) => ({ family, ...f, accuracy: Math.round((100 * f.correct) / f.total) }))
    .sort((a, b) => a.accuracy - b.accuracy || a.family.localeCompare(b.family));
}
