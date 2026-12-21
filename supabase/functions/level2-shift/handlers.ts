// Task D3: the daily Level 2 shift, composed, stored and graded on the server (docs/contracts/level2-shift.md, S3).
// start: one shift per player and org-local date (7 attacks + 3 legit from _shared/composer.ts), tokens resolved,
//   choice keys re-mapped per beat, org roster added; the stored copy (pack + key map) is the only grading source.
// result: re-grades the shown choice key through the key map against attack_answer_keys, moves the family's
//   staircase (skill_state), idempotent on clientAttemptId. Client grades, "correct" and timestamps are ignored.
// session-end: Correct/Wrong per scenario from the server's own grades; records the shift end once.
// Pure: all I/O goes through ShiftStore (index.ts = Supabase, handlers.fixture.ts = memory).
import { composeShift, LEGIT_PER_SHIFT, ATTACKS_PER_SHIFT, nextSkill, startDifficulty, type BankEntry, type BankIndex, type History, type Skill } from "../_shared/composer.ts";
import { channelOf } from "../_shared/ratings.ts";
import { level2SaveKey, resolveTrainingRole, type TrainingRole } from "../_shared/roles.ts";
import type { Band, Difficulty, Grade } from "../_shared/scoring.ts";
import { buildRoster, buildWorld, orgDate, resolveTokens, type RosterPerson, type WorldInput, type WorldState } from "../_shared/world.ts";

// ── Content (Task B4 output: content/attack-bank/build/level2/<role>.json) ──────────────────────────────────

export interface PackChoice { key: string; grade: string; halfRight?: boolean; endsChain?: boolean; [k: string]: unknown }
export interface PackRow { key: string; label?: string; value?: string; condition?: string }
export interface PackBeat {
  condition?: string; page?: unknown; supportingData?: PackRow[];
  actions?: { id: string; choiceKey: string; [k: string]: unknown }[];
  choices: PackChoice[];
  [k: string]: unknown;
}
export interface BankBlock {
  bankId: string; family: string; lever: string; difficulty: Difficulty; twinOf: string | null;
  onWrong: string | null; onRight: string | null; onWrongFallback: string | null; onRightFallback: string | null;
  [k: string]: unknown;
}
export interface ShiftScenario {
  id: string; familyId: string; isAttack: boolean; medium: string; title: string; debrief: string;
  bank: BankBlock; beats: PackBeat[]; choices: PackChoice[]; supportingData?: PackRow[];
  [k: string]: unknown;
}
export interface Level2RolePack {
  contractVersion: number; level: number; packVersion: string;
  player: { roleKey: string; roleLabel: string; [k: string]: unknown };
  org: Record<string, unknown>;
  settings: Record<string, number>;
  scenarios: ShiftScenario[];
  [k: string]: unknown;
}

export interface ShiftPack {
  contractVersion: 1; level: 2; sessionId: string; saveKey: string; packVersion: string;
  player: { roleKey: string; roleLabel: string; displayName: string; firstName: string; email: string };
  org: { name: string; domain: string; emailSuite: string; chatApp: string; people: RosterPerson[]; [k: string]: unknown };
  settings: Record<string, number> & { dayIndex: number; attackCount: number; legitCount: number };
  scenarios: ShiftScenario[];
}

/** Per scenario: what the server needs to grade it. `beats[i]` maps the shown key → the bank key. Server-only. */
export interface ShiftKey { attackId: string; family: string; isAttack: boolean; difficulty: Difficulty; callback: boolean; beats: Record<string, string>[] }
export type ShiftKeyMap = Record<string, ShiftKey>;

export type KeyGrade = Exclude<Grade, "timeout">;
export interface AnswerKey { attackId: string; beat: number; choiceKey: string; grade: KeyGrade }

// ── Storage ─────────────────────────────────────────────────────────────────────────────────────────────────

export interface ShiftRow {
  id: string; userId: string; shiftDate: string; dayIndex: number; roleKey: TrainingRole; pack: ShiftPack; keyMap: ShiftKeyMap;
}
export interface ShiftMeta { id: string; shiftDate: string; dayIndex: number; attackIds: string[] }
export interface ResultRow {
  clientAttemptId: string; shiftId: string; sessionId: string; saveKey: string; roleKey: string;
  scenarioId: string; attackId: string; familyId: string; isAttack: boolean; beat: number; choiceKey: string;
  grade: KeyGrade; correct: boolean; payload: Record<string, unknown>;
}
export interface SessionEndRow {
  userId: string; shiftId: string; sessionEndId: string; sessionId: string; saveKey: string; roleKey: string;
  reason: string | null; played: number; safe: number; durationSeconds: number; payload: Record<string, unknown>;
}
export interface SkillRow { difficulty: Difficulty; streak: number; version: number }
export interface SkillWrite { family: string; next: Skill; expectedVersion: number }

export interface ShiftStore {
  now(): number;
  rng(): number;
  /** A new uuid. */
  randomId(): string;
  profile(userId: string): Promise<{ jobRole: string | null; level: number; email: string } | null>;
  rolePack(role: TrainingRole): Promise<Level2RolePack | null>;
  worldInput(userId: string): Promise<WorldInput | null>;
  /** Band and per-attack outcome of the player's latest server-graded Level 1, if any. */
  level1(userId: string): Promise<{ band: Band | null; events: { attackId: string; correct: boolean }[] } | null>;
  shifts(userId: string): Promise<ShiftMeta[]>;
  shiftOn(userId: string, shiftDate: string): Promise<ShiftRow | null>;
  /** Inserts, or returns the player's existing shift for that date (unique per user and date). */
  createShift(row: ShiftRow): Promise<ShiftRow>;
  shift(id: string): Promise<ShiftRow | null>;
  userResults(userId: string): Promise<(ResultRow & { shiftDate: string })[]>;
  shiftResults(shiftId: string): Promise<ResultRow[]>;
  skills(userId: string): Promise<Record<string, SkillRow>>;
  answerKeys(attackIds: string[]): Promise<AnswerKey[]>;
  /** Atomic: inserts the result and (if given) moves skill_state iff its version is still `expectedVersion`. */
  recordResult(userId: string, row: ResultRow, skill: SkillWrite | null): Promise<"stored" | "duplicate" | "conflict">;
  /** Idempotent on (user, sessionEndId). */
  recordSessionEnd(row: SessionEndRow): Promise<void>;
}

export class HttpError extends Error {
  constructor(public readonly status: number, public readonly code: string) {
    super(code);
    this.name = "HttpError";
  }
}

// ── Helpers ─────────────────────────────────────────────────────────────────────────────────────────────────

/** In-game page templates (LEVEL2_ACTION_MODEL.md). A link in a shift only ever opens one of these. */
export const PAGE_TEMPLATES = [
  "article", "login", "mfa-code", "oauth-consent", "device-code", "verify-human", "download", "linkedin-message",
  "windows-update", "portal", "qr",
] as const;
/** Bank fields the player's pack never carries: research links (real websites) and the server's callback plan. */
const BANK_PRIVATE = ["references", "mitre", "whyThisRole", "importedFrom", "onWrong", "onRight", "onWrongFallback", "onRightFallback", "reviewNotes"];
const MAX_PAYLOAD = 8_192;
const SKILL_RETRIES = 4;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 128): v is string => typeof v === "string" && v.length > 0 && v.length <= max;

function body<T extends string>(raw: unknown, fields: T[]): Record<T, string> & Record<string, unknown> {
  if (!isObj(raw)) throw new HttpError(400, "bad_request");
  for (const f of fields) if (!str(raw[f])) throw new HttpError(400, "bad_request");
  return raw as Record<T, string> & Record<string, unknown>;
}

function shuffled<T>(xs: T[], rng: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1)) % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Bank index of one role pack, in bank ids (emitted callback targets mapped back). */
export function bankIndexOf(role: string, content: Level2RolePack): BankIndex {
  const bankIdOf = new Map(content.scenarios.map((s) => [s.id, s.bank.bankId]));
  const ref = (id: string | null) => (id ? bankIdOf.get(id) ?? id : null);
  const entries: BankEntry[] = content.scenarios.map((s) => ({
    id: s.bank.bankId, family: s.bank.family, lever: s.bank.lever, difficulty: s.bank.difficulty, isAttack: s.isAttack,
    email: s.medium === "PC_EMAIL", channel: channelOf(s.medium),
    firstBeat: typeof s.beats[0]?.when === "string" ? s.beats[0].when as string : null, twinOf: ref(s.bank.twinOf), onWrong: ref(s.bank.onWrong), onRight: ref(s.bank.onRight),
    onWrongFallback: ref(s.bank.onWrongFallback), onRightFallback: ref(s.bank.onRightFallback),
  }));
  return { [role]: entries };
}

/** Rewrites `beat<N> ==|!= <key>` atoms with beat N's new keys; `l1.*` atoms (Level 1 keys) are left alone. */
function remapCondition(src: string, maps: Record<string, string>[]): string {
  return src.replace(/\bbeat(\d+)(\s*(?:==|!=)\s*)([A-Za-z0-9_]+)/g, (m, n: string, op: string, key: string) => {
    const to = maps[Number(n) - 1]?.[key];
    return to ? `beat${n}${op}${to}` : m;
  });
}

/** New keys per beat (the safe choice moves), choices sorted by the new key. Returns shown → bank key maps. */
function remapKeys(s: ShiftScenario, rng: () => number): { scenario: ShiftScenario; shownToBank: Record<string, string>[] } {
  const scenario = structuredClone(s);
  const bankToShown = scenario.beats.map((b) => {
    const keys = b.choices.map((c) => c.key).sort();
    const next = shuffled(keys, rng);
    return Object.fromEntries(keys.map((k, i) => [k, next[i]])) as Record<string, string>;
  });
  const rows = (r: PackRow[] | undefined) => r?.map((x) => (x.condition ? { ...x, condition: remapCondition(x.condition, bankToShown) } : x));
  scenario.beats = scenario.beats.map((b, i) => ({
    ...b,
    ...(b.condition ? { condition: remapCondition(b.condition, bankToShown) } : {}),
    ...(b.supportingData ? { supportingData: rows(b.supportingData) } : {}),
    ...(b.actions ? { actions: b.actions.map((a) => ({ ...a, choiceKey: bankToShown[i][a.choiceKey] ?? a.choiceKey })) } : {}),
    choices: b.choices.map((c) => ({ ...c, key: bankToShown[i][c.key] })).sort((x, y) => (x.key < y.key ? -1 : 1)),
  }));
  scenario.choices = structuredClone(scenario.beats[0].choices);
  if (scenario.supportingData) scenario.supportingData = rows(scenario.supportingData);
  const shownToBank = bankToShown.map((m) => Object.fromEntries(Object.entries(m).map(([from, to]) => [to, from])));
  return { scenario, shownToBank };
}

/** Every link stays in the game: a known page template, and URLs only on the org's domain or reserved names. */
function assertInGameLinks(pack: ShiftPack, world: WorldState): void {
  const org = world.org.domain;
  const allowed = (host: string) =>
    host === org || host.endsWith(`.${org}`) || /(^|\.)example\.(com|org|net)$/.test(host) || /\.(test|invalid|example)$/.test(host);
  for (const s of pack.scenarios) {
    for (const b of s.beats) {
      const t = isObj(b.page) ? b.page.template : undefined;
      if (b.page !== undefined && !(PAGE_TEMPLATES as readonly unknown[]).includes(t)) throw new HttpError(500, "content_error");
    }
  }
  for (const m of JSON.stringify(pack).matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) {
    if (!allowed(m[1].toLowerCase().replace(/\.$/, ""))) throw new HttpError(500, "content_error");
  }
}

export interface BuildInput {
  content: Level2RolePack; ids: string[]; callbacks: string[]; input: WorldInput; world: WorldState;
  userId: string; shiftId: string; dayIndex: number; player: { email: string }; rng: () => number;
}

/** The pack Unity plays and the key map the server grades with. `ids` are bank ids. */
export function buildShiftPack(b: BuildInput): { pack: ShiftPack; keyMap: ShiftKeyMap } {
  const byBankId = new Map(b.content.scenarios.map((s) => [s.bank.bankId, s]));
  const keyMap: ShiftKeyMap = {};
  const scenarios = shuffled(b.ids, b.rng).map((id) => {
    const source = byBankId.get(id);
    if (!source) throw new HttpError(500, "content_error");
    const { scenario, shownToBank } = remapKeys(source, b.rng);
    scenario.bank = Object.fromEntries(Object.entries(scenario.bank).filter(([k]) => !BANK_PRIVATE.includes(k))) as BankBlock;
    keyMap[scenario.id] = {
      attackId: id, family: source.bank.family, isAttack: source.isAttack, difficulty: source.bank.difficulty,
      callback: b.callbacks.includes(id), beats: shownToBank,
    };
    return scenario;
  });
  const w = b.world;
  const draft: ShiftPack = {
    contractVersion: 1,
    level: 2,
    sessionId: b.shiftId,
    saveKey: level2SaveKey(b.userId),
    packVersion: `${b.content.packVersion}+shift-${b.dayIndex}`,
    player: { roleKey: w.player.role, roleLabel: b.content.player.roleLabel, displayName: w.player.displayName, firstName: w.player.firstName, email: b.player.email },
    org: { ...b.content.org, name: w.org.name, domain: w.org.domain, emailSuite: w.org.emailSuite, chatApp: w.org.chatApp, people: buildRoster(b.input) },
    settings: { ...b.content.settings, dayIndex: b.dayIndex, attackCount: ATTACKS_PER_SHIFT, legitCount: LEGIT_PER_SHIFT },
    scenarios,
  };
  let pack: ShiftPack;
  try {
    pack = resolveTokens(draft, w);
  } catch {
    throw new HttpError(500, "content_error");
  }
  assertInGameLinks(pack, w);
  return { pack, keyMap };
}

async function ownShift(store: ShiftStore, userId: string, id: string): Promise<ShiftRow> {
  const s = await store.shift(id);
  if (!s || s.userId !== userId) throw new HttpError(404, "shift_not_found");
  return s;
}

function cappedPayload(raw: Record<string, unknown>): Record<string, unknown> {
  return JSON.stringify(raw).length <= MAX_PAYLOAD ? raw : {};
}

// ── Endpoints ───────────────────────────────────────────────────────────────────────────────────────────────

export interface StartResult { shiftId: string; shiftDate: string; dayIndex: number; pack: ShiftPack }

export async function start(store: ShiftStore, userId: string, _body: unknown): Promise<StartResult> {
  const profile = await store.profile(userId);
  if (!profile) throw new HttpError(403, "no_profile");
  if (profile.level < 2) throw new HttpError(403, "level2_locked");
  const input = await store.worldInput(userId);
  if (!input) throw new HttpError(403, "no_org");
  const now = store.now();
  const shiftDate = orgDate(input.org.timeZone, new Date(now));
  const existing = await store.shiftOn(userId, shiftDate);
  if (existing) return { shiftId: existing.id, shiftDate, dayIndex: existing.dayIndex, pack: existing.pack };

  const role = resolveTrainingRole(profile.jobRole);
  const content = await store.rolePack(role);
  if (!content || content.scenarios.length === 0) throw new HttpError(503, "content_unavailable");
  const [l1, past, results, skills] = await Promise.all([
    store.level1(userId), store.shifts(userId), store.userResults(userId), store.skills(userId),
  ]);
  const history: History = {
    band: l1?.band ?? "Beginner",
    level1: l1?.events ?? [],
    level2: results.map((r) => ({ attackId: r.attackId, correct: r.correct, date: r.shiftDate })),
    seen: past.flatMap((p) => p.attackIds),
    skill: Object.fromEntries(Object.entries(skills).map(([f, s]) => [f, { difficulty: s.difficulty, streak: s.streak }])),
  };
  const rng = () => store.rng();
  const plan = composeShift(bankIndexOf(role, content), role, history, rng);
  if (plan.attacks.length !== ATTACKS_PER_SHIFT || plan.legit.length !== LEGIT_PER_SHIFT) throw new HttpError(503, "content_unavailable");

  const dayIndex = past.reduce((m, p) => Math.max(m, p.dayIndex), 0) + 1;
  const shiftId = store.randomId();
  const world = buildWorld({ ...input, player: { ...input.player, role } }, new Date(now));
  const { pack, keyMap } = buildShiftPack({
    content, ids: [...plan.attacks, ...plan.legit], callbacks: plan.callbacks, input, world,
    userId, shiftId, dayIndex, player: { email: profile.email }, rng,
  });
  const row = await store.createShift({ id: shiftId, userId, shiftDate, dayIndex, roleKey: role, pack, keyMap });
  return { shiftId: row.id, shiftDate: row.shiftDate, dayIndex: row.dayIndex, pack: row.pack };
}

/** Which beat a result belongs to: the given one, else the first beat where the shown key ends the chain. */
function beatOf(s: ShiftScenario, k: ShiftKey, choiceKey: string, given: unknown): number {
  const has = (i: number) => k.beats[i]?.[choiceKey] !== undefined;
  if (typeof given === "number" && Number.isInteger(given) && has(given)) return given;
  const last = s.beats.length - 1;
  for (let i = 0; i <= last; i++) {
    if (!has(i)) continue;
    const c = s.beats[i].choices.find((x) => x.key === choiceKey);
    if (c?.endsChain !== false || i === last) return i;
  }
  throw new HttpError(400, "unknown_choice");
}

export async function result(store: ShiftStore, userId: string, raw: unknown): Promise<{ ok: true }> {
  const b = body(raw, ["clientAttemptId", "sessionId", "scenarioId", "choiceKey"]);
  const shift = await ownShift(store, userId, b.sessionId);
  const k = shift.keyMap[b.scenarioId];
  const scenario = shift.pack.scenarios.find((s) => s.id === b.scenarioId);
  if (!k || !scenario) throw new HttpError(400, "unknown_scenario");
  const beat = beatOf(scenario, k, b.choiceKey, b.beat);
  const bankKey = k.beats[beat][b.choiceKey];
  const key = (await store.answerKeys([k.attackId])).find((a) => a.beat === beat && a.choiceKey === bankKey);
  if (!key) throw new HttpError(500, "answer_key_missing");
  const correct = key.grade === "safe";
  const row: ResultRow = {
    clientAttemptId: b.clientAttemptId, shiftId: shift.id, sessionId: shift.id, saveKey: shift.pack.saveKey, roleKey: shift.roleKey,
    scenarioId: scenario.id, attackId: k.attackId, familyId: scenario.familyId, isAttack: k.isAttack, beat, choiceKey: bankKey,
    grade: key.grade, correct, payload: cappedPayload(b),
  };
  // A callback overrides the staircase for that one event; the family's position stays as it was (spec §13.4).
  if (!k.isAttack || k.callback) {
    await store.recordResult(userId, row, null);
    return { ok: true };
  }
  const band = (await store.level1(userId))?.band ?? "Beginner";
  for (let i = 0; i < SKILL_RETRIES; i++) {
    // No family row yet: start from the channel's Level 1 rating, else the band (L1-POLISH phase 1).
    const skills = await store.skills(userId);
    const ch = channelOf(scenario.medium);
    const seed = ch ? skills[`channel:${ch}`] : undefined;
    const cur = skills[k.family] ?? { difficulty: seed?.difficulty ?? startDifficulty(band), streak: 0, version: 0 };
    const out = await store.recordResult(userId, row, { family: k.family, next: nextSkill(cur, correct), expectedVersion: cur.version });
    if (out !== "conflict") return { ok: true };
  }
  throw new HttpError(503, "busy");
}

export interface ShiftSummary {
  shiftId: string; dayIndex: number;
  scenarios: { scenarioId: string; kind: "attack" | "legit"; title: string; correct: boolean | null; debrief: string }[];
}

export async function sessionEnd(store: ShiftStore, userId: string, raw: unknown): Promise<ShiftSummary> {
  const b = body(raw, ["sessionEndId", "sessionId"]);
  const shift = await ownShift(store, userId, b.sessionId);
  const rows = await store.shiftResults(shift.id);
  const scenarios = shift.pack.scenarios.map((s) => {
    const r = rows.filter((x) => x.scenarioId === s.id).at(-1);
    return { scenarioId: s.id, kind: s.isAttack ? "attack" as const : "legit" as const, title: s.title, correct: r ? r.correct : null, debrief: s.debrief };
  });
  const seconds = typeof b.durationSeconds === "number" && Number.isFinite(b.durationSeconds) ? Math.round(b.durationSeconds) : 0;
  await store.recordSessionEnd({
    userId, shiftId: shift.id, sessionEndId: b.sessionEndId, sessionId: shift.id, saveKey: shift.pack.saveKey, roleKey: shift.roleKey,
    reason: str(b.reason, 32) ? b.reason : null,
    played: new Set(rows.map((r) => r.scenarioId)).size,
    safe: scenarios.filter((s) => s.correct === true).length,
    durationSeconds: Math.max(0, Math.min(86_400, seconds)),
    payload: cappedPayload(b),
  });
  return { shiftId: shift.id, dayIndex: shift.dayIndex, scenarios };
}
