// Test-only: an in-memory ShiftStore over the real bundled Level 2 role packs (_shared/level2-packs.json).
import packs from "../_shared/level2-packs.json" with { type: "json" };
import type { Band } from "../_shared/scoring.ts";
import type { WorldInput } from "../_shared/world.ts";
import type {
  AnswerKey, Level2RolePack, ResultRow, SessionEndRow, ShiftMeta, ShiftRow, ShiftStore, SkillRow, SkillWrite,
} from "./handlers.ts";

export const roles = (packs as unknown as { roles: Record<string, Level2RolePack> }).roles;

/** Answer keys as B4 seeds them: bank id, beat index, original key; unsafe + halfRight → partial. */
export function answerKeysFor(pack: Level2RolePack): AnswerKey[] {
  return pack.scenarios.flatMap((s) => s.beats.flatMap((b, beat) => (b.choices ?? []).map((c) => ({
    attackId: s.bank.bankId, beat, choiceKey: c.key,
    grade: (c.grade === "unsafe" && c.halfRight ? "partial" : c.grade) as AnswerKey["grade"],
  }))));
}

/** Deterministic rng (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ORG_INPUT = (userId: string, o: Partial<WorldInput["org"]> = {}): WorldInput => ({
  org: { name: "Acme Ltd", domain: "acme.com", officeCity: "Lahore", timeZone: "Asia/Karachi", emailSuite: "microsoft", chatApp: "Teams", ...o },
  player: { profileId: userId, fullName: "Ada Lovelace", department: "Finance" },
  manager: { profileId: "m-1", fullName: "Hannah Ortiz", jobTitle: "Operations Manager", email: "hannah.ortiz@acme.com" },
  people: [{ slot: "ceo", profileId: null, fullName: "Omar Siddiqui", jobTitle: "Chief Executive", phone: "555-0101" }],
  colleagues: [{ profileId: "c-2", fullName: "Tom Reid", jobTitle: "Analyst" }, { profileId: "c-1", fullName: "Priya Shah", jobTitle: "" }],
});

export class MemoryShiftStore implements ShiftStore {
  t = Date.parse("2026-12-14T06:00:00Z");
  rand = seeded(42);
  ids = 0;
  shiftRows: ShiftRow[] = [];
  resultRows: (ResultRow & { userId: string })[] = [];
  sessionRows: SessionEndRow[] = [];
  skillRows = new Map<string, SkillRow & { version: number }>();
  profiles: Record<string, { jobRole: string | null; level: number; email: string }> = {};
  inputs: Record<string, WorldInput> = {};
  level1Rows: Record<string, { band: Band; events: { attackId: string; correct: boolean }[] }> = {};
  keys: AnswerKey[] = Object.values(roles).flatMap(answerKeysFor);
  /** Fail the next N skill writes with a version conflict (race simulation). */
  conflicts = 0;

  addPlayer(userId: string, jobRole = "Finance", o: { level?: number; input?: WorldInput; band?: Band } = {}) {
    this.profiles[userId] = { jobRole, level: o.level ?? 2, email: `${userId}@acme.com` };
    this.inputs[userId] = o.input ?? ORG_INPUT(userId);
    this.level1Rows[userId] = { band: o.band ?? "Developing", events: [] };
  }

  now() { return this.t; }
  rng() { return this.rand(); }
  randomId() { this.ids++; return `00000000-0000-4000-8000-${String(this.ids).padStart(12, "0")}`; }
  async profile(userId: string) { return this.profiles[userId] ?? null; }
  async rolePack(role: string) { return roles[role] ?? null; }
  async worldInput(userId: string) { return this.inputs[userId] ?? null; }
  async level1(userId: string) { return this.level1Rows[userId] ?? null; }
  async shifts(userId: string): Promise<ShiftMeta[]> {
    return this.shiftRows.filter((s) => s.userId === userId)
      .map(({ id, shiftDate, dayIndex, keyMap }) => ({ id, shiftDate, dayIndex, attackIds: Object.values(keyMap).map((k) => k.attackId) }));
  }
  async shiftOn(userId: string, date: string) { return this.shiftRows.find((s) => s.userId === userId && s.shiftDate === date) ?? null; }
  async createShift(row: ShiftRow) {
    const existing = await this.shiftOn(row.userId, row.shiftDate);
    if (existing) return existing;
    this.shiftRows.push(structuredClone(row));
    return row;
  }
  async shift(id: string) { return this.shiftRows.find((s) => s.id === id) ?? null; }
  async userResults(userId: string) {
    return this.resultRows.filter((r) => r.userId === userId).map((r) => ({
      ...r, shiftDate: this.shiftRows.find((s) => s.id === r.shiftId)!.shiftDate,
    }));
  }
  async shiftResults(shiftId: string) { return this.resultRows.filter((r) => r.shiftId === shiftId); }
  async skills(userId: string) {
    return Object.fromEntries([...this.skillRows].filter(([k]) => k.startsWith(`${userId}|`)).map(([k, v]) => [k.split("|")[1], v]));
  }
  async answerKeys(ids: string[]) { return this.keys.filter((k) => ids.includes(k.attackId)); }
  async recordResult(userId: string, row: ResultRow, skill: SkillWrite | null) {
    if (this.resultRows.some((r) => r.userId === userId && r.clientAttemptId === row.clientAttemptId)) return "duplicate" as const;
    if (skill) {
      const k = `${userId}|${skill.family}`;
      const cur = this.skillRows.get(k)?.version ?? 0;
      if (this.conflicts > 0 || cur !== skill.expectedVersion) { this.conflicts = Math.max(0, this.conflicts - 1); return "conflict" as const; }
      this.skillRows.set(k, { difficulty: skill.next.difficulty, streak: skill.next.streak, version: cur + 1 });
    }
    this.resultRows.push({ ...structuredClone(row), userId });
    return "stored" as const;
  }
  async recordSessionEnd(row: SessionEndRow) {
    if (!this.sessionRows.some((r) => r.userId === row.userId && r.sessionEndId === row.sessionEndId)) this.sessionRows.push(structuredClone(row));
  }
}
