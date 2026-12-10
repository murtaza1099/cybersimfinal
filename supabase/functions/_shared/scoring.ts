// Server-only scoring (spec §8). Pure and import-free so Edge Functions (Deno) and Vitest share it.
// The browser never grades or scores: Edge Functions call this with server timestamps.

export type Difficulty = "low" | "medium" | "high";
export type Grade = "safe" | "partial" | "unsafe" | "overcautious" | "timeout";
export type Band = "Beginner" | "Developing" | "Proficient" | "Advanced";

export interface DecisionRecord {
  eventId: string;
  isAttack: boolean;
  difficulty: Difficulty;
  grade: Grade;
  openedAtMs: number;
  decidedAtMs: number;
  tellsInspected: number;
}

export interface EventScore {
  eventId: string;
  points: number;
  maxPoints: number;
  correct: boolean;
  reckless: boolean;
}

const BASE = 50;
const WEIGHT: Record<Difficulty, number> = { low: 1.0, medium: 1.5, high: 2.0 };
// timeout: an attack left unanswered counts as unsafe; a legit one is simply value 0.
const VALUE: Record<Grade, number> = { safe: 1.0, partial: 0.4, unsafe: 0, overcautious: 0.3, timeout: 0 };
const TELL_BONUS = 5;
const TELL_BONUS_MAX = 15;
const RECKLESS_MS = 5000;
const RECKLESS_PENALTY = 10;
const TIMEOUT_PENALTY = 5;

// One decimal place: removes float noise (1.5 × 0.4 × 50 = 30.000000000000004) and keeps 22.5.
const round1 = (n: number) => Math.round(n * 10) / 10;

export function scoreEvent(d: DecisionRecord): EventScore {
  const weight = WEIGHT[d.difficulty];
  const value = VALUE[d.grade];
  const timedOut = d.grade === "timeout";
  // Verification only counts on attacks whose outcome was safe or partial (halfRight):
  // never on unsafe, overcautious or timeout.
  const verified = d.isAttack && (d.grade === "safe" || d.grade === "partial");
  const verifyBonus = verified ? Math.min(TELL_BONUS_MAX, TELL_BONUS * Math.max(0, d.tellsInspected)) : 0;
  const reckless = d.grade === "unsafe" && d.tellsInspected <= 0 && d.decidedAtMs - d.openedAtMs < RECKLESS_MS;
  const penalty = (reckless ? RECKLESS_PENALTY : 0) + (timedOut && d.isAttack ? TIMEOUT_PENALTY : 0);
  return {
    eventId: d.eventId,
    points: round1(weight * value * BASE + verifyBonus - penalty),
    maxPoints: round1(weight * BASE + (d.isAttack ? TELL_BONUS_MAX : 0)),
    correct: value >= 1.0,
    reckless,
  };
}

export function bandFor(score: number): Band {
  if (score >= 800) return "Advanced";
  if (score >= 600) return "Proficient";
  if (score >= 400) return "Developing";
  return "Beginner";
}

export function scoreSession(ds: DecisionRecord[]): { score: number; band: Band; events: EventScore[] } {
  const events = ds.map(scoreEvent);
  const total = events.reduce((s, e) => s + e.points, 0);
  const max = events.reduce((s, e) => s + e.maxPoints, 0);
  const score = max > 0 ? Math.min(1000, Math.round((1000 * Math.max(0, total)) / max)) : 0;
  return { score, band: bandFor(score), events };
}
