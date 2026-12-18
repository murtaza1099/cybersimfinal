// Task A5: Level 1 assessment sessions, run on the server.
// The browser sends event ids, (re-mapped) action ids and the fields it inspected. The server stamps every time,
// grades every decision against attack_answer_keys, scores with _shared/scoring.ts and writes every result.
// Pure: all I/O goes through SessionStore (index.ts = Supabase, handlers.fixture.ts = memory).
import { scoreSession, type Band, type DecisionRecord, type Difficulty, type Grade } from "../_shared/scoring.ts";
import { CHANNEL_LABEL, rateLevel1, ratingOf, skillSeeds, type Channel, type Rating } from "../_shared/ratings.ts";
import { resolveTrainingRole, type TrainingRole } from "../_shared/roles.ts";
import { buildWorld, level1SimStart, resolveTokens, type WorldInput, type WorldState } from "../_shared/world.ts";
import { ConditionError, conditionRefs, evaluateCondition, parseCondition, type Condition, type ConditionContext } from "../_shared/conditions.ts";

// ── Content (Task B4 output, docs/contracts/level1-pack.md) ─────────────────────────────────────────────────

export type KeyGrade = Exclude<Grade, "timeout">;

export interface ContentAction { id: string; control: string; arg: string; choiceKey: string; label: string; lines: string[] }
export interface DialogueNode { id: string; speaker?: string; text?: string; replies: { text: string; next?: string; action?: string }[] }

export interface ContentBeat {
  when?: string; host?: string; medium?: string; trigger?: string; notification?: string;
  artifact?: unknown; npc?: unknown; records?: unknown; contacts?: unknown; files?: unknown; page?: unknown; verify?: unknown;
  /** A row with a `condition` shows only when it holds (docs/contracts/conditions.md). */
  supportingData?: { key: string; label?: string; value?: string; condition?: string }[];
  inspect?: { field: string; find?: string; note?: string }[];
  dialogue?: { start: string; nodes: DialogueNode[] };
  actions: ContentAction[];
  choices: { key: string; reaction?: string; [k: string]: unknown }[];
  /** When the beat plays (docs/contracts/conditions.md). Only `l1.*` atoms: a starting beat (slot F).
   *  With `beat<n>` atoms: it follows beat n of the same record. */
  condition?: string;
}

export interface ContentRecord {
  id: string; isAttack: boolean; difficulty: Difficulty; title: string; debrief: string;
  /** Bank family id and label (L1-POLISH: Level 1 rates each family). */
  family?: string; familyLabel?: string;
  /** L1-RESET: a multi-step scenario (main's workstation, the USB drive) is graded on its worst step, not its last. */
  gradeAllBeats?: boolean;
  setting?: string; message?: string; beats: ContentBeat[];
}

/** One Level 1 event. `otherwise` (slot F only) plays when no conditional beat of `record` applies. */
export interface ContentEvent { eventId: string; slot: string | null; record: ContentRecord; otherwise?: ContentRecord }
export interface Level1RolePack { role: string; events: ContentEvent[] }
export interface AnswerKey { attackId: string; beat: number; choiceKey: string; grade: KeyGrade }

// ── What the browser sees ───────────────────────────────────────────────────────────────────────────────────

export interface BeatView {
  when?: string; host?: string; medium?: string; trigger?: string; notification?: string;
  artifact?: unknown; npc?: unknown; supportingData?: unknown; records?: unknown; contacts?: unknown; files?: unknown;
  page?: unknown; verify?: unknown; dialogue?: { start: string; nodes: DialogueNode[] };
  actions: { id: string; control: string; arg: string; label: string; lines: string[] }[];
}
export interface EventView { eventId: string; slot: string | null; setting: string; message: string; beat: BeatView | null }
export interface Level1Pack { version: 1; role: TrainingRole; startedAt: string; events: EventView[] }

/** "<recordId>#<beat>" → public action id → content action id. Server-only (never selectable by the player). */
export type KeyMap = Record<string, Record<string, string>>;

// ── Storage ─────────────────────────────────────────────────────────────────────────────────────────────────

export interface SessionRow {
  id: string; userId: string; roleKey: TrainingRole; pack: Level1Pack; keyMap: KeyMap;
  startedAt: number; finishedAt: number | null; score: number | null; band: Band | null;
}
export interface DecisionRow {
  sessionId: string; eventId: string; attackId: string; beat: number;
  choiceKey: string | null; grade: KeyGrade | null; tells: number; openedAt: number | null; decidedAt: number | null;
}
export interface ModuleScore { moduleId: string; score: number }
export interface FinishWrite {
  userId: string; sessionId: string; score: number; band: Band; finishedAt: number;
  details: { version: 2; sessionId: string; role: TrainingRole; band: Band; totalSeconds: number; events: { eventId: string; attackId: string; grade: Grade; points: number; correct: boolean }[] };
  modules: ModuleScore[];
}
export interface LegacyWrite {
  userId: string; score: number; details: Record<string, unknown>; modules: ModuleScore[]; badges: string[]; unlockLevel2: boolean;
}

export interface SessionStore {
  now(): number;
  randomId(): string;
  profile(userId: string): Promise<{ jobRole: string | null } | null>;
  rolePack(role: TrainingRole): Promise<Level1RolePack | null>;
  worldInput(userId: string): Promise<WorldInput | null>;
  answerKeys(attackIds: string[]): Promise<AnswerKey[]>;
  openSession(userId: string): Promise<SessionRow | null>;
  /** Inserts, or returns the player's existing unfinished session (one per player). */
  createSession(row: Omit<SessionRow, "id" | "finishedAt" | "score" | "band">): Promise<SessionRow>;
  session(id: string): Promise<SessionRow | null>;
  decisions(sessionId: string): Promise<DecisionRow[]>;
  /** false when a row for (session, event) already exists. */
  insertDecision(row: DecisionRow): Promise<boolean>;
  /** Replaces the row only if it is still undecided at `expectedBeat`; false otherwise. */
  updateDecision(row: DecisionRow, expectedBeat: number): Promise<boolean>;
  /** Atomically claims an unfinished session and writes results; false if it was already finished. */
  recordResult(w: FinishWrite): Promise<boolean>;
  recordLegacy(w: LegacyWrite): Promise<void>;
  /** skill_state seeds from the Level 1 ratings; an existing row (Level 2 progress) is kept. */
  seedSkills(userId: string, rows: { family: string; difficulty: Difficulty }[]): Promise<void>;
}

export class HttpError extends Error {
  constructor(public readonly status: number, public readonly code: string) {
    super(code);
    this.name = "HttpError";
  }
}

// ── Helpers ─────────────────────────────────────────────────────────────────────────────────────────────────

const MAX_TELLS = 50;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 128): v is string => typeof v === "string" && v.length > 0 && v.length <= max;

function body<T extends string>(raw: unknown, fields: T[]): Record<T, string> {
  if (!isObj(raw)) throw new HttpError(400, "bad_request");
  for (const f of fields) if (!str(raw[f])) throw new HttpError(400, "bad_request");
  return raw as Record<T, string>;
}

const mapKey = (recordId: string, beat: number) => `${recordId}#${beat}`;

function records(e: ContentEvent): ContentRecord[] {
  return e.otherwise ? [e.record, e.otherwise] : [e.record];
}

// ── Conditions (docs/contracts/conditions.md) ──────────────────────────────────────────────────────────────

function parsed(src: string): Condition {
  try {
    return parseCondition(src);
  } catch {
    throw new HttpError(500, "content_error");
  }
}

function holds(src: string, ctx: ConditionContext): boolean {
  try {
    return evaluateCondition(parsed(src), ctx);
  } catch (e) {
    if (e instanceof ConditionError) throw new HttpError(500, "content_error");
    throw e;
  }
}

/** A starting condition refers to Level 1 slots only; anything else continues a chain. */
const isStart = (src: string | undefined): src is string => !!src && conditionRefs(parsed(src)).every((a) => a.kind === "slot");

/** Keys chosen at the earlier beats of an open chain. Stored in choice_key while grade is null, e.g. "c" or "c,a". */
const pathOf = (row: DecisionRow | null | undefined): string[] =>
  row && row.grade === null && row.choiceKey ? row.choiceKey.split(",") : [];

/** `l1.<slot>`: the final decision at that slot in this session; `beat<n>`: the key chosen at beat n of this chain. */
function contextOf(content: Level1RolePack, decided: DecisionRow[], path: string[]): ConditionContext {
  return {
    slot: (slot) => {
      const at = content.events.find((x) => x.slot === slot);
      const d = at && decided.find((r) => r.eventId === at.eventId && r.grade !== null);
      return d?.choiceKey ?? null;
    },
    beat: (n) => path[n - 1] ?? null,
  };
}

const visibleRows = (beat: ContentBeat, ctx: ConditionContext) =>
  beat.supportingData?.filter((r) => !r.condition || holds(r.condition, ctx)).map(({ condition: _, ...row }) => row);

function beatView(beat: ContentBeat, map: Record<string, string>, ctx: ConditionContext): BeatView {
  const publicId = Object.fromEntries(Object.entries(map).map(([pub, id]) => [id, pub]));
  const v: BeatView = {
    actions: beat.actions.map((a) => ({ id: publicId[a.id], control: a.control, arg: a.arg, label: a.label, lines: a.lines ?? [] })),
  };
  for (const k of ["when", "host", "medium", "trigger", "notification", "artifact", "npc", "records", "contacts", "files", "page", "verify"] as const) {
    if (beat[k] !== undefined) (v as unknown as Record<string, unknown>)[k] = beat[k];
  }
  if (beat.supportingData !== undefined) v.supportingData = visibleRows(beat, ctx);
  if (beat.dialogue) {
    v.dialogue = {
      start: beat.dialogue.start,
      nodes: beat.dialogue.nodes.map((n) => ({
        ...n,
        replies: n.replies.map((r) => (r.action ? { ...r, action: publicId[r.action] } : r)),
      })),
    };
  }
  return v;
}

function resolved<T>(value: T, world: WorldState): T {
  try {
    return resolveTokens(value, world);
  } catch {
    throw new HttpError(500, "content_error");
  }
}

async function loadContext(store: SessionStore, userId: string, role: TrainingRole, at: number) {
  const [content, input] = await Promise.all([store.rolePack(role), store.worldInput(userId)]);
  if (!content || content.events.length === 0) throw new HttpError(503, "content_unavailable");
  if (!input) throw new HttpError(403, "no_org");
  return { content, world: buildWorld(input, simStartFor(input, at)) };
}

/** The Level 1 sim clock of a session started at `at` (WORLD_BIBLE): 09:00 Monday of that week, org time zone. */
function simStartFor(input: WorldInput, at: number): Date {
  return level1SimStart(input.org.timeZone ?? "", new Date(at));
}

async function ownSession(store: SessionStore, userId: string, sessionId: string): Promise<SessionRow> {
  const s = await store.session(sessionId);
  if (!s || s.userId !== userId) throw new HttpError(404, "session_not_found");
  return s;
}

function eventOf(content: Level1RolePack, s: SessionRow, eventId: string): ContentEvent {
  const e = s.pack.events.some((v) => v.eventId === eventId) ? content.events.find((c) => c.eventId === eventId) : undefined;
  if (!e) throw new HttpError(400, "unknown_event");
  return e;
}

/** Which record and beat an event starts with, given the decisions made so far (slot F rule). */
function startingBeat(e: ContentEvent, content: Level1RolePack, decided: DecisionRow[]): { record: ContentRecord; beat: number } {
  if (!isStart(e.record.beats[0]?.condition)) return { record: e.record, beat: 0 };
  const ctx = contextOf(content, decided, []);
  for (let i = 0; i < e.record.beats.length; i++) {
    const c = e.record.beats[i].condition;
    if (isStart(c) && holds(c, ctx)) return { record: e.record, beat: i };
  }
  if (e.otherwise) return { record: e.otherwise, beat: 0 };
  return { record: e.record, beat: 0 };
}

function recordById(e: ContentEvent, id: string): ContentRecord {
  return records(e).find((r) => r.id === id) ?? e.record;
}

/** The beat that follows `beat` once `path` (keys chosen at beats 1..beat+1) is known, if the chain continues. */
function nextBeatIndex(r: ContentRecord, beat: number, path: string[], content: Level1RolePack, decided: DecisionRow[]): number | null {
  const c = r.beats[beat + 1]?.condition;
  if (!c || isStart(c)) return null;
  return holds(c, contextOf(content, decided, path)) ? beat + 1 : null;
}

function realTells(beat: ContentBeat, tells: unknown, ctx: ConditionContext): number {
  if (!Array.isArray(tells)) return 0;
  const real = new Set<string>([
    ...(beat.inspect ?? []).map((i) => i.field),
    ...(visibleRows(beat, ctx) ?? []).map((d) => d.key).filter((k) => k.startsWith("verify.")),
  ]);
  return new Set(tells.slice(0, MAX_TELLS).filter((t): t is string => typeof t === "string" && real.has(t))).size;
}

// ── Endpoints ───────────────────────────────────────────────────────────────────────────────────────────────

/** What the browser may know of the world (Task C2): names for the UI chrome and the sim clock. No people, no
 *  look-alike domain (those exist only inside content). Creates nothing. */
export interface WorldView {
  org: { name: string; domain: string; officeCity: string; timeZone: string; emailSuite: string; chatApp: string };
  player: { firstName: string; displayName: string; department: string };
  clock: { simStart: string; timeZone: string; localTime: string; weekday: string; date: string };
}

export async function world(store: SessionStore, userId: string, _body: unknown): Promise<WorldView> {
  const profile = await store.profile(userId);
  if (!profile) throw new HttpError(403, "no_profile");
  const input = await store.worldInput(userId);
  if (!input) throw new HttpError(403, "no_org");
  const open = await store.openSession(userId);
  const simStart = simStartFor(input, open?.startedAt ?? store.now());
  const w = buildWorld({ ...input, player: { ...input.player, role: input.player.role ?? resolveTrainingRole(profile.jobRole) } }, simStart);
  const { name, domain, officeCity, timeZone, emailSuite, chatApp } = w.org;
  return {
    org: { name, domain, officeCity, timeZone, emailSuite, chatApp },
    player: { firstName: w.player.firstName, displayName: w.player.displayName, department: w.player.department },
    clock: { simStart: simStart.toISOString(), timeZone, localTime: w.now.localTime, weekday: w.now.weekday, date: w.now.date },
  };
}

export async function start(store: SessionStore, userId: string, _body: unknown): Promise<{ sessionId: string; pack: Level1Pack }> {
  const existing = await store.openSession(userId);
  if (existing) return { sessionId: existing.id, pack: existing.pack };

  const profile = await store.profile(userId);
  if (!profile) throw new HttpError(403, "no_profile");
  const role = resolveTrainingRole(profile.jobRole);
  const now = store.now();
  const { content, world } = await loadContext(store, userId, role, now);

  const keyMap: KeyMap = {};
  for (const e of content.events) {
    for (const r of records(e)) {
      r.beats.forEach((b, i) => {
        keyMap[mapKey(r.id, i)] = Object.fromEntries(b.actions.map((a) => [store.randomId(), a.id]));
      });
    }
  }
  const none = contextOf(content, [], []);
  const events: EventView[] = content.events.map((e) => {
    const deferred = isStart(e.record.beats[0]?.condition);
    return {
      eventId: e.eventId,
      slot: e.slot,
      setting: e.record.setting ?? "",
      message: e.record.message ?? "",
      beat: deferred ? null : beatView(e.record.beats[0], keyMap[mapKey(e.record.id, 0)], none),
    };
  });
  const pack = resolved<Level1Pack>({ version: 1, role, startedAt: new Date(now).toISOString(), events }, world);
  const s = await store.createSession({ userId, roleKey: role, pack, keyMap, startedAt: now });
  return { sessionId: s.id, pack: s.pack };
}

export async function open(store: SessionStore, userId: string, raw: unknown): Promise<{ ok: true; beat?: BeatView }> {
  const b = body(raw, ["sessionId", "eventId"]);
  const s = await ownSession(store, userId, b.sessionId);
  if (s.finishedAt !== null) throw new HttpError(409, "session_finished");
  const view = s.pack.events.find((v) => v.eventId === b.eventId);
  if (!view) throw new HttpError(400, "unknown_event");

  const decided = await store.decisions(s.id);
  let row = decided.find((r) => r.eventId === b.eventId);
  if (!row) {
    const { content } = await loadContext(store, userId, s.roleKey, s.startedAt);
    const first = startingBeat(eventOf(content, s, b.eventId), content, decided);
    const fresh: DecisionRow = {
      sessionId: s.id, eventId: b.eventId, attackId: first.record.id, beat: first.beat,
      choiceKey: null, grade: null, tells: 0, openedAt: store.now(), decidedAt: null,
    };
    if (!(await store.insertDecision(fresh))) row = (await store.decisions(s.id)).find((r) => r.eventId === b.eventId);
    else row = fresh;
  }
  if (view.beat !== null || !row) return { ok: true };
  // Deferred (slot F): send the beat chosen when it was first opened.
  const { content, world } = await loadContext(store, userId, s.roleKey, s.startedAt);
  const r = recordById(eventOf(content, s, b.eventId), row.attackId);
  const ctx = contextOf(content, await store.decisions(s.id), pathOf(row));
  return { ok: true, beat: resolved(beatView(r.beats[row.beat], s.keyMap[mapKey(r.id, row.beat)], ctx), world) };
}

export async function decide(
  store: SessionStore, userId: string, raw: unknown,
): Promise<{ reaction: string; nextBeat?: BeatView }> {
  const b = body(raw, ["sessionId", "eventId", "actionId"]);
  const tells = (raw as Record<string, unknown>).tells;
  const s = await ownSession(store, userId, b.sessionId);
  if (s.finishedAt !== null) throw new HttpError(409, "session_finished");
  if (!s.pack.events.some((v) => v.eventId === b.eventId)) throw new HttpError(400, "unknown_event");

  const { content, world } = await loadContext(store, userId, s.roleKey, s.startedAt);
  const event = eventOf(content, s, b.eventId);
  const decided = await store.decisions(s.id);
  const existing = decided.find((r) => r.eventId === b.eventId) ?? null;
  const current = existing
    ? { record: recordById(event, existing.attackId), beat: existing.beat }
    : startingBeat(event, content, decided);
  const reactionOf = (r: ContentRecord, beat: number, key: string | null) =>
    r.beats[beat]?.choices.find((c) => c.key === key)?.reaction ?? "";
  const viewOf = (r: ContentRecord, beat: number, path: string[]) =>
    resolved(beatView(r.beats[beat], s.keyMap[mapKey(r.id, beat)], contextOf(content, decided, path)), world);
  const path = pathOf(existing);

  // Already decided: idempotent, nothing changes.
  if (existing?.grade) return { reaction: resolved(reactionOf(current.record, existing.beat, existing.choiceKey), world) };

  const actionId = s.keyMap[mapKey(current.record.id, current.beat)]?.[b.actionId];
  if (!actionId) {
    // A retried request for an earlier beat of this chain: answer as before.
    for (let i = current.beat - 1; i >= 0; i--) {
      const earlier = s.keyMap[mapKey(current.record.id, i)]?.[b.actionId];
      const key = earlier && current.record.beats[i].actions.find((a) => a.id === earlier)?.choiceKey;
      const upTo = key ? [...path.slice(0, i), key] : [];
      if (key && nextBeatIndex(current.record, i, upTo, content, decided) === i + 1) {
        return { reaction: resolved(reactionOf(current.record, i, key), world), nextBeat: viewOf(current.record, i + 1, upTo) };
      }
    }
    throw new HttpError(400, "unknown_action");
  }
  const beat = current.record.beats[current.beat];
  const choiceKey = beat.actions.find((a) => a.id === actionId)!.choiceKey;
  const now = store.now();
  const tellCount = (existing?.tells ?? 0) + realTells(beat, tells, contextOf(content, decided, path));
  const nextPath = [...path, choiceKey];
  const next = nextBeatIndex(current.record, current.beat, nextPath, content, decided);

  let row: DecisionRow;
  if (next !== null) {
    row = {
      sessionId: s.id, eventId: b.eventId, attackId: current.record.id, beat: next,
      choiceKey: nextPath.join(","), grade: null, tells: tellCount, openedAt: existing?.openedAt ?? now, decidedAt: null,
    };
  } else {
    const keys = await store.answerKeys([current.record.id]);
    const key = keys.find((k) => k.beat === current.beat && k.choiceKey === choiceKey);
    if (!key) throw new HttpError(500, "answer_key_missing");
    let grade = key.grade;
    if (current.record.gradeAllBeats) {
      const first = current.beat - (nextPath.length - 1);
      for (let i = 0; i < nextPath.length - 1; i++) {
        const k = keys.find((x) => x.beat === first + i && x.choiceKey === nextPath[i]);
        if (!k) throw new HttpError(500, "answer_key_missing");
        if (GRADE_RANK[k.grade] < GRADE_RANK[grade]) grade = k.grade;
      }
    }
    row = {
      sessionId: s.id, eventId: b.eventId, attackId: current.record.id, beat: current.beat,
      choiceKey, grade, tells: tellCount, openedAt: existing?.openedAt ?? now, decidedAt: now,
    };
  }
  const saved = existing ? await store.updateDecision(row, existing.beat) : await store.insertDecision(row);
  if (!saved) return decide(store, userId, raw); // lost a race: answer from the stored row

  const reaction = resolved(reactionOf(current.record, current.beat, choiceKey), world);
  return next !== null ? { reaction, nextBeat: viewOf(current.record, next, nextPath) } : { reaction };
}

/** Worst first: a chain graded on all its steps takes its lowest-valued step (scoring.ts VALUE order). */
const GRADE_RANK: Record<KeyGrade, number> = { unsafe: 0, overcautious: 1, partial: 2, safe: 3 };

/** Level 1 places → attack_modules ids (the v1 hotspot mapping, until Task A6's taxonomy). */
const SLOT_MODULE: Record<string, string> = {
  A1: "password", A2: "password", A3: "password", A4: "password", A5: "password",
  B: "phishing", C: "vishing", D: "usbDrop", E: "tailgating", F: "data",
};

export interface FinishResult {
  score: number; band: Band; totalSeconds: number;
  /** kind: shown on the end screen only (C5); the pack sent during play never says which events are attacks. */
  events: { eventId: string; kind: "attack" | "legit"; title: string; correct: boolean; debrief: string }[];
  /** Level 2 starting difficulty, per attack family and per channel (L1-POLISH phase 1). */
  ratings: {
    families: { family: string; label: string; rating: Rating }[];
    channels: { channel: Channel; label: string; rating: Rating }[];
  };
}

export async function finish(store: SessionStore, userId: string, raw: unknown): Promise<FinishResult> {
  const b = body(raw, ["sessionId"]);
  const s = await ownSession(store, userId, b.sessionId);
  const { content, world } = await loadContext(store, userId, s.roleKey, s.startedAt);
  const decided = await store.decisions(s.id);
  const finishedAt = s.finishedAt ?? store.now();

  const played = s.pack.events.map((v) => {
    const e = eventOf(content, s, v.eventId);
    const row = decided.find((r) => r.eventId === v.eventId);
    const record = row ? recordById(e, row.attackId) : startingBeat(e, content, decided).record;
    const final = row?.grade ? row : null;
    const d: DecisionRecord = {
      eventId: v.eventId, isAttack: record.isAttack, difficulty: record.difficulty,
      grade: final?.grade ?? "timeout",
      openedAtMs: final?.openedAt ?? 0, decidedAtMs: final?.decidedAt ?? 0, tellsInspected: final?.tells ?? 0,
    };
    return { slot: e.slot, record, d, medium: record.beats[row?.beat ?? 0]?.medium ?? record.beats[0]?.medium ?? null };
  });
  const scored = scoreSession(played.map((p) => p.d));
  const rated = rateLevel1(played.map((p) => ({ family: p.record.family ?? null, medium: p.medium, isAttack: p.record.isAttack, grade: p.d.grade })));
  const labelOf = new Map(played.map((p) => [p.record.family, p.record.familyLabel]));

  const modules = new Map<string, { points: number; max: number }>();
  played.forEach((p, i) => {
    const id = p.slot ? SLOT_MODULE[p.slot] : undefined;
    if (!id) return;
    const m = modules.get(id) ?? { points: 0, max: 0 };
    m.points += scored.events[i].points;
    m.max += scored.events[i].maxPoints;
    modules.set(id, m);
  });

  const result: FinishResult = {
    score: scored.score,
    band: scored.band,
    totalSeconds: Math.max(0, Math.round((finishedAt - s.startedAt) / 1000)),
    events: played.map((p, i) => resolved({
      eventId: p.d.eventId, kind: p.record.isAttack ? "attack" : "legit", title: p.record.title, correct: scored.events[i].correct, debrief: p.record.debrief,
    }, world)),
    ratings: {
      families: Object.entries(rated.families).map(([family, d]) => ({ family, label: labelOf.get(family) || family, rating: ratingOf(d) })),
      channels: Object.entries(rated.channels).map(([c, d]) => ({ channel: c as Channel, label: CHANNEL_LABEL[c as Channel], rating: ratingOf(d!) })),
    },
  };
  // Idempotent (existing rows are kept), so a repeated finish may seed again.
  await store.seedSkills(userId, skillSeeds(rated));
  if (s.finishedAt !== null) return result;

  await store.recordResult({
    userId, sessionId: s.id, score: result.score, band: result.band, finishedAt,
    details: {
      version: 2, sessionId: s.id, role: s.roleKey, band: result.band, totalSeconds: result.totalSeconds,
      events: played.map((p, i) => ({ eventId: p.d.eventId, attackId: p.record.id, grade: p.d.grade, points: scored.events[i].points, correct: scored.events[i].correct })),
    },
    modules: [...modules].map(([moduleId, m]) => ({
      moduleId, score: m.max > 0 ? Math.max(0, Math.min(100, Math.round((100 * m.points) / m.max))) : 0,
    })),
  });
  // If another finish won the race, both computed the same result from the same rows.
  return result;
}

// ── v1 bridge (removed once v2 is the only Level 1: C5 note, E1) ──────────────────────────────────────────────────────────────────────────

/** v1 order of attack_modules and their badges (src/data/mockData.ts; a test keeps them equal). */
export const V1_MODULES = ["phishing", "vishing", "quidProQuo", "tailgating", "usbDrop", "password", "data"] as const;
export const V1_BADGES = ["phishing_spotter", "call_screener", "deal_refuser", "access_guardian", "usb_warrior", "password_keeper", "data_protector"] as const;
const V1_MAX_SCORE = 940;

export async function legacyResult(store: SessionStore, userId: string, raw: unknown): Promise<{ ok: true }> {
  if (!isObj(raw)) throw new HttpError(400, "bad_request");
  const { score, status } = raw;
  if (typeof score !== "number" || !Number.isFinite(score) || (status !== "completed" && status !== "failed")) {
    throw new HttpError(400, "bad_request");
  }
  const count = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.trunc(v))) : 0);
  const clamped = Math.max(0, Math.min(V1_MAX_SCORE, Math.round(score)));
  const completed = count(raw.completedAttacks, V1_MODULES.length);
  const normalized = Math.round((clamped / V1_MAX_SCORE) * 100);
  const sub = Array.isArray(raw.pcSubAttackResults) ? raw.pcSubAttackResults.slice(0, 50) : [];
  await store.recordLegacy({
    userId,
    score: clamped,
    details: { version: 1, legacy: true, status, completedAttacks: completed, failedAttacks: count(raw.failedAttacks, 100), pcSubAttackResults: sub },
    modules: V1_MODULES.map((moduleId) => ({ moduleId, score: normalized })),
    badges: V1_BADGES.slice(0, completed),
    unlockLevel2: status === "completed",
  });
  return { ok: true };
}
