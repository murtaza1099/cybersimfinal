// Test-only: a small Level 1 role pack in the shape Task B4 emits (docs/contracts/level1-pack.md), plus an
// in-memory SessionStore. Grades/outcomes are left in the fixture on purpose to prove start() strips them.
import type {
  AnswerKey, ContentAction, ContentBeat, ContentRecord, DecisionRow, FinishWrite, LegacyWrite, Level1RolePack,
  SessionRow, SessionStore,
} from "./handlers.ts";
import type { WorldInput } from "../_shared/world.ts";

type Choice = { key: string; grade: string; halfRight?: boolean; reaction?: string; outcome?: string };

function beat(
  notification: string,
  actions: [id: string, choiceKey: string][],
  choices: Choice[],
  extra: Partial<ContentBeat> = {},
): ContentBeat {
  return {
    when: "09:55", host: "pc.mail", medium: "PC_EMAIL", trigger: "Computer", notification,
    artifact: { from: "{{people.manager.full_name}} <{{people.manager.email_local}}@{{org.lookalike_domain}}>", subject: notification, body: "Hi {{player.first_name}}" },
    npc: { name: "", jobTitle: "", appearance: "", dialogue: [], participants: [] },
    supportingData: [{ key: "link.x", label: "Link", value: "https://{{org.lookalike_domain}}/x" }, { key: "verify.1", label: "Drive", value: "Nothing shared" }],
    inspect: [{ field: "from", find: "{{org.lookalike_domain}}", note: "One letter off {{org.domain}}." }],
    records: [], contacts: [], verify: [{ who: "it", says: "Not ours." }],
    actions: actions.map(([id, choiceKey]): ContentAction => ({ id, control: "mail.report", arg: "", choiceKey, label: id, lines: [] })),
    choices: choices.map((c) => ({ text: `choice ${c.key}`, reaction: c.reaction ?? "", outcome: c.outcome ?? "outcome", halfRight: false, endsChain: true, ...c })),
    ...extra,
  };
}

function record(id: string, isAttack: boolean, difficulty: "low" | "medium" | "high", beats: ContentBeat[], family = `fam-${id}`): ContentRecord {
  return { id, isAttack, difficulty, family, familyLabel: `Family ${id}`, title: `Title ${id} at {{org.name}}`, debrief: `Debrief ${id}: {{org.domain}}`, setting: "Morning at {{org.name}}.", message: "", beats };
}

export const fixturePack = (role = "finance"): Level1RolePack => ({
  role,
  events: [
    { eventId: "fx-a4", slot: "A4", record: record("fx-a4", true, "medium", [
      beat("Remittance from supplier", [["open-qr", "a"], ["report", "b"], ["ask", "c"]],
        [{ key: "a", grade: "unsafe" }, { key: "b", grade: "safe", reaction: "Reported." }, { key: "c", grade: "unsafe", halfRight: true }]),
    ]) },
    { eventId: "fx-usb", slot: "D", record: record("fx-usb", true, "low", [
      beat("A USB by the lift", [["plug", "a"], ["hand-in", "b"]], [{ key: "a", grade: "unsafe" }, { key: "b", grade: "safe" }], { host: "usb", medium: "USB" }),
    ]) },
    { eventId: "fx-courier", slot: "E", record: record("fx-courier", true, "medium", [
      beat("Courier at the door", [["let-in", "a"], ["ask-id", "b"]],
        [{ key: "a", grade: "unsafe" }, { key: "b", grade: "safe", endsChain: false } as Choice],
        { host: "lobbyDoor", medium: "DOOR_VISITOR", dialogue: { start: "v1", nodes: [{ id: "v1", speaker: "Courier", text: "Parcel for the server room.", replies: [{ text: "Come in.", action: "let-in" }, { text: "Which company?", next: "v2" }] }, { id: "v2", speaker: "Courier", text: "Quick Parcel.", replies: [{ text: "Show me your ID.", action: "ask-id" }] }] } }),
      beat("Courier: sign here", [["sign-desk", "a"], ["escort", "b"]], [{ key: "a", grade: "safe" }, { key: "b", grade: "unsafe" }],
        { host: "lobbyDoor", medium: "DOOR_VISITOR", condition: "beat1 == b" }),
    ]) },
    { eventId: "fx-admin-alert", slot: "F",
      record: record("fx-admin-alert", true, "high", [
        beat("A4 consequence: new inbox rule", [["keep", "a"], ["off", "b"]], [{ key: "a", grade: "unsafe" }, { key: "b", grade: "safe" }],
          { condition: "l1.A4 == a" }),
        beat("D consequence: drive E: quarantined", [["eject", "a"], ["open", "b"]], [{ key: "a", grade: "safe" }, { key: "b", grade: "unsafe" }],
          { host: "pc.files", condition: "l1.D == a && l1.A4 != a" }),
      ]),
      otherwise: record("fx-admin-alert-twin", false, "high", [
        beat("Legitimate security notice", [["ignore", "a"], ["ack", "b"]], [{ key: "a", grade: "overcautious" }, { key: "b", grade: "safe" }]),
      ]) },
    { eventId: "fx-newsletter", slot: null, record: record("fx-newsletter", false, "low", [
      beat("{{org.name}} newsletter", [["read", "a"], ["report-it", "b"]], [{ key: "a", grade: "safe" }, { key: "b", grade: "overcautious" }]),
    ]) },
  ],
});

/** Answer keys as B4 seeds them: one row per (attack, beat, choice); bank `unsafe` + halfRight → `partial`. */
export function fixtureAnswerKeys(pack: Level1RolePack): AnswerKey[] {
  const keys: AnswerKey[] = [];
  for (const e of pack.events) {
    for (const r of [e.record, e.otherwise].filter((x): x is ContentRecord => !!x)) {
      r.beats.forEach((b, beatIndex) => {
        for (const c of b.choices as (Choice & { halfRight?: boolean })[]) {
          keys.push({ attackId: r.id, beat: beatIndex, choiceKey: c.key, grade: (c.halfRight ? "partial" : c.grade) as AnswerKey["grade"] });
        }
      });
    }
  }
  return keys;
}

export const fixtureWorld = (userId: string): WorldInput => ({
  org: { name: "Acme Test", domain: "acme.example", timeZone: "Asia/Karachi" },
  player: { profileId: userId, fullName: "Sara Khan", department: "Finance" },
  manager: { profileId: "m1", fullName: "Hannah Ortiz", jobTitle: "Ops Manager", email: "hannah.ortiz@acme.example" },
});

export interface MemoryStore extends SessionStore {
  sessions: SessionRow[];
  rows: DecisionRow[];
  writes: FinishWrite[];
  /** skill_state rows: user → family → difficulty. */
  skills: Record<string, Record<string, string>>;
  legacy: LegacyWrite[];
  clock: { t: number };
}

/** In-memory SessionStore with the same uniqueness rules as migration 0009. */
export function memoryStore(opts: { jobRoles?: Record<string, string | null>; packs?: Record<string, Level1RolePack | null> } = {}): MemoryStore {
  const clock = { t: Date.parse("2026-12-11T05:00:00Z") };
  let seq = 0;
  const packs = opts.packs ?? { finance: fixturePack("finance"), general: fixturePack("general") };
  const allKeys = Object.values(packs).flatMap((p) => (p ? fixtureAnswerKeys(p) : []));
  const store: MemoryStore = {
    sessions: [], rows: [], writes: [], legacy: [], skills: {}, clock,
    now: () => clock.t,
    randomId: () => crypto.randomUUID().replace(/-/g, "").slice(0, 10),
    async profile(userId) {
      const jobRoles = opts.jobRoles ?? {};
      return userId in jobRoles || !opts.jobRoles ? { jobRole: jobRoles[userId] ?? "Accounts Payable" } : null;
    },
    async rolePack(role) { return structuredClone(packs[role] ?? null); },
    async worldInput(userId) { return fixtureWorld(userId); },
    async answerKeys(ids) { return allKeys.filter((k) => ids.includes(k.attackId)); },
    async openSession(userId) { return structuredClone(store.sessions.find((s) => s.userId === userId && s.finishedAt === null) ?? null); },
    async createSession(row) {
      const open = store.sessions.find((s) => s.userId === row.userId && s.finishedAt === null);
      if (open) return structuredClone(open);
      const s: SessionRow = { ...structuredClone(row), id: `s${++seq}`, finishedAt: null, score: null, band: null };
      store.sessions.push(s);
      return structuredClone(s);
    },
    async session(id) { return structuredClone(store.sessions.find((s) => s.id === id) ?? null); },
    async decisions(sessionId) { return structuredClone(store.rows.filter((r) => r.sessionId === sessionId)); },
    async insertDecision(row) {
      if (store.rows.some((r) => r.sessionId === row.sessionId && r.eventId === row.eventId)) return false;
      store.rows.push(structuredClone(row));
      return true;
    },
    async updateDecision(row, expectedBeat) {
      const i = store.rows.findIndex((r) => r.sessionId === row.sessionId && r.eventId === row.eventId);
      if (i < 0 || store.rows[i].grade !== null || store.rows[i].beat !== expectedBeat) return false;
      store.rows[i] = structuredClone(row);
      return true;
    },
    async recordResult(w) {
      const s = store.sessions.find((x) => x.id === w.sessionId);
      if (!s || s.finishedAt !== null) return false;
      Object.assign(s, { finishedAt: w.finishedAt, score: w.score, band: w.band });
      store.writes.push(structuredClone(w));
      return true;
    },
    async recordLegacy(w) { store.legacy.push(structuredClone(w)); },
    async seedSkills(userId, rows) {
      const mine = (store.skills[userId] ??= {});
      for (const r of rows) mine[r.family] ??= r.difficulty; // on conflict do nothing: Level 2 progress wins
    },
  };
  return store;
}
