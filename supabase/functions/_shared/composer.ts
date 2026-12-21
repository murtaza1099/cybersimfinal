// Task D3: the daily Level 2 shift composer (spec §9, §13.4). Pure: the Edge Function level2-shift feeds it the
// role's bank index, the player's history and an rng, and stores what it returns. Ids are bank ids.
//
// A shift = 7 attacks + 3 legitimate. The 7 attacks arrive on a fixed channel mix (SHIFT_CHANNELS): 2 email,
// 2 in person, 1 phone call, 1 SMS, 1 web; chat and USB attacks are not used in a shift. Every step below only
// picks an attack whose channel still has room.
//   1–2 callbacks   onWrong (wrong) / onRight (right) of the most recent shift's attacks (Level 1 before the first
//                   shift). A seen or missing target uses bank.on<X>Fallback; if that is seen too, an unseen attack
//                   one step harder than the source (capped at high), same family first, else same lever.
//                   Otherwise the callback is skipped.
//   2 weak spots    from the lowest-skill families, at each family's staircase difficulty.
// A record's staircase: its family's skill_state row, else its channel's row ("channel:<channel>", seeded from the
// Level 1 ratings), else the Level 1 band.
//   breadth         the rest, each at its family's staircase difficulty.
//   3 legitimate    distinct families.
// Everywhere: the channel mix; a seen attack only when its channel has no unseen attack left at any difficulty
// (unseen at the staircase, then one step easier/harder, then any difficulty, then the oldest-seen record first);
// never a record whose first timed beat falls outside the shift (inShiftWindow).
import type { Band, Difficulty } from "./scoring.ts";

export interface BankEntry {
  /** Bank id. */
  id: string;
  family: string;
  lever: string;
  difficulty: Difficulty;
  isAttack: boolean;
  /** First beat is an e-mail (PC_EMAIL). */
  email: boolean;
  /** Channel of the first beat (_shared/ratings.ts channelOf). */
  channel?: string | null;
  /** `when` of the first beat ("HH:MM", "+5m", …); a clock time outside the shift is never served. */
  firstBeat?: string | null;
  twinOf: string | null;
  onWrong: string | null;
  onRight: string | null;
  onWrongFallback: string | null;
  onRightFallback: string | null;
}

/** Role → the records a shift for that role may use (role records + universal ones). */
export type BankIndex = Record<string, BankEntry[]>;

export interface Skill { difficulty: Difficulty; streak: number }

export interface History {
  band: Band;
  level1: { attackId: string; correct: boolean }[];
  level2: { attackId: string; correct: boolean; date: string }[];
  /** Every record the player has met (Level 1 and Level 2), bank ids. */
  seen: string[];
  /** Staircase per family (skill_state). */
  skill: Record<string, Skill>;
}

export interface ShiftPlan { attacks: string[]; legit: string[]; callbacks: string[] }

/** Attacks per shift by channel (_shared/ratings.ts channelOf of the first beat). */
export const SHIFT_CHANNELS: Readonly<Record<string, number>> = Object.freeze({ email: 2, in_person: 2, phone: 1, sms: 1, web: 1 });
export const ATTACKS_PER_SHIFT = Object.values(SHIFT_CHANNELS).reduce((a, b) => a + b, 0);
export const LEGIT_PER_SHIFT = 3;
const MAX_CALLBACKS = 2;
const WEAK_SPOTS = 2;

const ORDER: Difficulty[] = ["low", "medium", "high"];
const rank = (d: Difficulty) => ORDER.indexOf(d);

/** Shift: 09:00 up to 17:00 (Unity never fires a beat at or after 17:00). Relative or missing times are inside. */
export const SHIFT_START_MIN = 9 * 60;
export const SHIFT_END_MIN = 17 * 60;
export function inShiftWindow(when: string | null | undefined): boolean {
  const m = /^(\d{1,2}):(\d{2})$/.exec((when ?? "").trim());
  if (!m) return true;
  const t = Number(m[1]) * 60 + Number(m[2]);
  return t >= SHIFT_START_MIN && t < SHIFT_END_MIN;
}

export function startDifficulty(band: Band): Difficulty {
  return band === "Advanced" ? "high" : band === "Proficient" ? "medium" : "low";
}

export function harder(d: Difficulty): Difficulty {
  return ORDER[Math.min(ORDER.length - 1, rank(d) + 1)];
}

/** Staircase: up after 2 correct in a row, down after 1 wrong; floor low, cap high. */
export function nextSkill(s: Skill, correct: boolean): Skill {
  if (!correct) return { difficulty: ORDER[Math.max(0, rank(s.difficulty) - 1)], streak: 0 };
  if (s.streak + 1 >= 2) return { difficulty: ORDER[Math.min(ORDER.length - 1, rank(s.difficulty) + 1)], streak: 0 };
  return { difficulty: s.difficulty, streak: s.streak + 1 };
}

export function composeShift(bank: BankIndex, role: string, history: History, rng: () => number): ShiftPlan {
  const pool = (bank[role] ?? []).filter((e) => inShiftWindow(e.firstBeat));
  const byId = new Map(pool.map((e) => [e.id, e]));
  const attacksPool = pool.filter((e) => e.isAttack);
  const seen = new Set(history.seen);
  for (const r of history.level1) seen.add(r.attackId);
  for (const r of history.level2) seen.add(r.attackId);
  // "" = seen before any dated Level 2 shift (Level 1), so it counts as the oldest.
  const lastSeen = new Map<string, string>();
  for (const id of seen) lastSeen.set(id, "");
  for (const r of history.level2) if ((lastSeen.get(r.attackId) ?? "") < r.date) lastSeen.set(r.attackId, r.date);

  const skillFor = (e: BankEntry): Skill =>
    history.skill[e.family] ?? (e.channel ? history.skill[`channel:${e.channel}`] : undefined)
    ?? { difficulty: startDifficulty(history.band), streak: 0 };
  const atOwnStair = (e: BankEntry) => e.difficulty === skillFor(e).difficulty;
  const chosen: BankEntry[] = [];
  const isChosen = (e: BankEntry) => chosen.some((c) => c.id === e.id);
  const channel = (e: BankEntry) => e.channel ?? (e.email ? "email" : null);
  const channelOk = (e: BankEntry) => {
    const c = channel(e);
    return !!c && chosen.filter((x) => channel(x) === c).length < (SHIFT_CHANNELS[c] ?? 0);
  };
  const usable = (e: BankEntry) => e.isAttack && !isChosen(e) && channelOk(e);
  const unseen = (e: BankEntry) => !seen.has(e.id);
  const random = <T>(xs: T[]): T => xs[Math.floor(rng() * xs.length) % xs.length];
  const oldest = (xs: BankEntry[]): BankEntry | undefined => {
    if (xs.length === 0) return undefined;
    const min = xs.reduce((m, e) => ((lastSeen.get(e.id) ?? "") < m ? lastSeen.get(e.id) ?? "" : m), "￿");
    return random(xs.filter((e) => (lastSeen.get(e.id) ?? "") === min));
  };
  const distance = (e: BankEntry) => Math.abs(rank(e.difficulty) - rank(skillFor(e).difficulty));
  const nearest = (xs: BankEntry[]): BankEntry | undefined => {
    if (xs.length === 0) return undefined;
    const min = Math.min(...xs.map(distance));
    return random(xs.filter((e) => distance(e) === min));
  };
  /** True while the channel still has an unseen attack it can take, at any difficulty. */
  const channelHasUnseen = (c: string | null) => attacksPool.some((e) => channel(e) === c && usable(e) && unseen(e));
  /** Unseen first; a seen record only when its channel has nothing unseen left (else the breadth step finds one). */
  const pickAt = (cands: BankEntry[]): BankEntry | undefined => {
    const ok = cands.filter(usable);
    const fresh = ok.filter(unseen);
    if (fresh.length) return random(fresh);
    return oldest(ok.filter((e) => !channelHasUnseen(channel(e))));
  };

  // 1. Callbacks.
  const callbacks: BankEntry[] = [];
  const latest = history.level2.reduce((m, r) => (r.date > m ? r.date : m), "");
  const sources = (latest ? history.level2.filter((r) => r.date === latest) : history.level1)
    .map((r) => ({ src: byId.get(r.attackId), correct: r.correct }))
    .filter((r): r is { src: BankEntry; correct: boolean } => !!r.src && r.src.isAttack);
  const ordered = [...sources.filter((r) => !r.correct), ...sources.filter((r) => r.correct)];
  for (const { src, correct } of ordered) {
    if (callbacks.length >= MAX_CALLBACKS) break;
    const direct = [correct ? src.onRight : src.onWrong, correct ? src.onRightFallback : src.onWrongFallback]
      .map((id) => (id ? byId.get(id) : undefined))
      .find((e): e is BankEntry => !!e && usable(e) && unseen(e));
    let pick = direct;
    if (!pick) {
      const want = harder(src.difficulty);
      const fresh = attacksPool.filter((e) => usable(e) && unseen(e) && rank(e.difficulty) >= rank(want));
      for (const match of [(e: BankEntry) => e.family === src.family, (e: BankEntry) => e.lever === src.lever]) {
        const same = fresh.filter(match);
        const exact = same.filter((e) => e.difficulty === want);
        if (exact.length || same.length) { pick = random(exact.length ? exact : same); break; }
      }
    }
    if (pick) { callbacks.push(pick); chosen.push(pick); }
  }

  // 2. Weak spots: lowest skill first (difficulty, then streak), then the better candidate (unseen, then oldest).
  for (let n = 0; n < WEAK_SPOTS && chosen.length < ATTACKS_PER_SHIFT; n++) {
    const families = [...new Set(attacksPool.map((e) => e.family))].filter((f) => !chosen.some((c) => c.family === f));
    const options = families.flatMap((family) => {
      const inFamily = attacksPool.filter((x) => x.family === family);
      // A family on two channels can have two staircases: try the lower one first.
      const stairs = [...new Map(inFamily.map((x) => [skillFor(x).difficulty, skillFor(x)])).values()]
        .sort((a, b) => rank(a.difficulty) - rank(b.difficulty) || a.streak - b.streak);
      for (const s of stairs) {
        const e = pickAt(inFamily.filter((x) => atOwnStair(x) && x.difficulty === s.difficulty));
        if (e) return [{ e, s, quality: unseen(e) ? "" : `~${lastSeen.get(e.id) ?? ""}`, tie: rng() }];
      }
      return [];
    });
    options.sort((a, b) =>
      rank(a.s.difficulty) - rank(b.s.difficulty) || a.s.streak - b.s.streak
      || (a.quality < b.quality ? -1 : a.quality > b.quality ? 1 : 0) || a.tie - b.tie);
    if (options[0]) chosen.push(options[0].e);
  }

  // 3. Breadth: each at its family's staircase difficulty; new families first.
  while (chosen.length < ATTACKS_PER_SHIFT) {
    const atStair = attacksPool.filter(atOwnStair);
    const newFamily = atStair.filter((e) => !chosen.some((c) => c.family === e.family));
    const fresh = (xs: BankEntry[]) => xs.filter((e) => usable(e) && unseen(e));
    let pick: BankEntry | undefined =
      fresh(newFamily).length ? random(fresh(newFamily)) : fresh(atStair).length ? random(fresh(atStair)) : undefined;
    // Nothing unseen at the staircase on a channel that still has room: an unseen attack on such a channel nearest
    // its staircase (a 1-slot channel has few records per difficulty), then the oldest seen at the staircase, then
    // the oldest of all.
    pick ??= nearest(fresh(attacksPool)) ?? oldest(atStair.filter(usable)) ?? oldest(attacksPool.filter(usable));
    if (!pick) break;
    chosen.push(pick);
  }

  // 4. Legitimate: distinct families, never the twin of a chosen attack; unseen first, then oldest.
  const legit: BankEntry[] = [];
  const twins = new Set(chosen.map((c) => c.id));
  while (legit.length < LEGIT_PER_SHIFT) {
    const ok = pool.filter((e) => !e.isAttack && !legit.some((l) => l.id === e.id || l.family === e.family)
      && !(e.twinOf && twins.has(e.twinOf)));
    const fresh = ok.filter(unseen);
    const pick = fresh.length ? random(fresh) : oldest(ok);
    if (!pick) break;
    legit.push(pick);
  }

  return { attacks: chosen.map((e) => e.id), legit: legit.map((e) => e.id), callbacks: callbacks.map((e) => e.id) };
}
