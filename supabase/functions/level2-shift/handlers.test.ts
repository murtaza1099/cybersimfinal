import { beforeEach, describe, expect, it } from "vitest";
import { buildRoster, buildWorld } from "../_shared/world.ts";
import { level2SaveKey, TRAINING_ROLES } from "../_shared/roles.ts";
import unityGate from "../../../content/attack-bank/unity-gate.json" with { type: "json" };
import fallbackPeople from "../_shared/fallback-people.json" with { type: "json" };
import { composeShift, SHIFT_CHANNELS } from "../_shared/composer.ts";
import { channelOf } from "../_shared/ratings.ts";
import {
  bankIndexOf, buildShiftPack, HttpError, PAGE_TEMPLATES, result, sessionEnd, start, type ShiftPack, type ShiftScenario,
} from "./handlers.ts";
import { MemoryShiftStore, ORG_INPUT, roles, seeded } from "./handlers.fixture.ts";

let store: MemoryShiftStore;
beforeEach(() => {
  store = new MemoryShiftStore();
  store.addPlayer("u-1", "Finance");
});

const attacksOf = (p: ShiftPack) => p.scenarios.filter((s) => s.isAttack);
const shownChoice = (s: ShiftScenario, beat: number, grade: string) => s.beats[beat].choices.find((c) => c.grade === grade && !c.halfRight)!;
const resultFor = (shiftId: string, s: ShiftScenario, choiceKey: string, o: Record<string, unknown> = {}) => ({
  clientAttemptId: `ca-${s.id}-${choiceKey}`, sessionId: shiftId, scenarioId: s.id, choiceKey, beat: 0, ...o,
});
async function code(p: Promise<unknown>): Promise<string> {
  try { await p; return "ok"; } catch (e) { return e instanceof HttpError ? `${e.status} ${e.code}` : String(e); }
}

describe("shift channel mix on the real role packs", () => {
  it("every role: 7 attacks = 2 email, 2 in person, 1 phone call, 1 SMS, 1 web; 3 legit (many seeds and bands)", () => {
    expect(Object.keys(roles).sort()).toEqual(["exec", "finance", "general", "hr", "it", "software-engineer"]);
    for (const [role, content] of Object.entries(roles)) {
      const index = bankIndexOf(role, content);
      const byId = new Map(index[role].map((e) => [e.id, e]));
      for (const band of ["Beginner", "Proficient", "Advanced"] as const) {
        for (let seed = 1; seed <= 40; seed++) {
          const plan = composeShift(index, role, { band, level1: [], level2: [], seen: [], skill: {} }, seeded(seed));
          const mix: Record<string, number> = {};
          for (const id of plan.attacks) { const c = byId.get(id)!.channel!; mix[c] = (mix[c] ?? 0) + 1; }
          expect(mix, `${role} ${band} seed ${seed}`).toEqual(SHIFT_CHANNELS);
          expect(plan.legit, `${role} ${band} seed ${seed}`).toHaveLength(3);
        }
      }
    }
  });

  it("the composed pack's attack mediums match the mix (start, finance)", async () => {
    const { pack } = await start(store, "u-1", {});
    const mix: Record<string, number> = {};
    for (const s of attacksOf(pack)) { const c = channelOf(s.medium)!; mix[c] = (mix[c] ?? 0) + 1; }
    expect(mix).toEqual(SHIFT_CHANNELS);
  });
});

describe("start", () => {
  it("composes 10 scenarios (7 attacks + 3 legit) with the shift settings, ids from the role pack", async () => {
    const { shiftId, pack, dayIndex } = await start(store, "u-1", {});
    expect(pack.scenarios).toHaveLength(10);
    expect(attacksOf(pack)).toHaveLength(7);
    expect(pack.settings).toMatchObject({ dayIndex: 1, attackCount: 7, legitCount: 3 });
    expect(dayIndex).toBe(1);
    expect(pack).toMatchObject({ contractVersion: 1, level: 2, sessionId: shiftId, saveKey: level2SaveKey("u-1") });
    expect(pack.player).toMatchObject({ roleKey: "finance", displayName: "Ada Lovelace", firstName: "Ada", email: "u-1@acme.com" });
    const ids = new Set(roles.finance.scenarios.map((s) => s.id));
    for (const s of pack.scenarios) expect(ids.has(s.id)).toBe(true);
    expect(attacksOf(pack).filter((s) => s.medium === "PC_EMAIL").length).toBeLessThanOrEqual(2);
  });

  it("resolves every token; no '{{' or 'TechCorp' reaches the pack", async () => {
    for (let i = 0; i < 10; i++) {
      store.t += 86_400_000;
      const { pack } = await start(store, "u-1", {});
      const text = JSON.stringify(pack);
      expect(text).not.toContain("{{");
      expect(text).not.toContain("TechCorp");
    }
  });

  it("a second start the same day returns the same shift; the next day is day 2", async () => {
    const a = await start(store, "u-1", {});
    store.rand = seeded(999);
    const b = await start(store, "u-1", {});
    expect(b.shiftId).toBe(a.shiftId);
    expect(b.pack).toEqual(a.pack);
    store.t += 86_400_000;
    const c = await start(store, "u-1", {});
    expect(c.shiftId).not.toBe(a.shiftId);
    expect(c.pack.settings.dayIndex).toBe(2);
  });

  it("the date boundary is the org's time zone (23:59 vs 00:01 Asia/Karachi)", async () => {
    store.t = Date.parse("2026-12-14T18:59:00Z"); // 23:59 PKT on the 14th
    const late = await start(store, "u-1", {});
    expect(late.shiftDate).toBe("2026-12-14");
    store.t = Date.parse("2026-12-14T19:01:00Z"); // 00:01 PKT on the 15th (still the 14th in UTC)
    const early = await start(store, "u-1", {});
    expect(early.shiftDate).toBe("2026-12-15");
    expect(early.shiftId).not.toBe(late.shiftId);
  });

  it("org block: real domain, roster from buildRoster, nothing else about people", async () => {
    const { pack } = await start(store, "u-1", {});
    expect(pack.org).toMatchObject({ name: "Acme Ltd", domain: "acme.com", emailSuite: "microsoft", chatApp: "Teams" });
    expect(pack.org.people).toEqual(buildRoster(ORG_INPUT("u-1")));
    store.addPlayer("u-2", "HR", { input: ORG_INPUT("u-2", { domain: null, name: "Blue Fern & Co" }) });
    expect((await start(store, "u-2", {})).pack.org.domain).toBe("bluefernco.example");
  });

  it("a player without Level 2 access or without an org cannot start", async () => {
    store.addPlayer("u-3", "IT", { level: 1 });
    expect(await code(start(store, "u-3", {}))).toBe("403 level2_locked");
    store.addPlayer("u-4", "IT");
    delete store.inputs["u-4"];
    expect(await code(start(store, "u-4", {}))).toBe("403 no_org");
  });

  it("re-maps choice keys: the safe choice is not at the same position in more than 40 % of beats", async () => {
    const positions = [0, 0, 0];
    for (let day = 0; day < 40; day++) {
      store.t += 86_400_000;
      const { pack } = await start(store, "u-1", {});
      for (const s of pack.scenarios) {
        for (const b of s.beats) {
          if (b.choices.length !== 3) continue;
          positions[b.choices.findIndex((c) => c.grade === "safe")]++;
        }
      }
    }
    const total = positions.reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThan(100);
    for (const n of positions) expect(n / total).toBeLessThanOrEqual(0.4);
  });

  it("re-mapped keys stay consistent: choices sorted by key, actions and beat conditions use the shown keys", async () => {
    for (let day = 0; day < 15; day++) {
      store.t += 86_400_000;
      const { pack } = await start(store, "u-1", {});
      for (const s of pack.scenarios) {
        expect(s.choices).toEqual(s.beats[0].choices);
        s.beats.forEach((b) => {
          const keys = b.choices.map((c) => c.key);
          expect(keys).toEqual([...keys].sort());
          for (const a of b.actions ?? []) expect(keys).toContain(a.choiceKey);
          const conds = [b.condition, ...(b.supportingData ?? []).map((r) => r.condition)].filter((c): c is string => !!c);
          for (const c of conds) {
            for (const m of c.matchAll(/beat(\d+)\s*(?:==|!=)\s*([A-Za-z0-9_]+)/g)) {
              expect(s.beats[Number(m[1]) - 1].choices.map((x) => x.key)).toContain(m[2]);
            }
          }
        });
      }
    }
  });

  it("strips research links (bank references) and keeps every link inside the game", async () => {
    const allowed = (host: string) =>
      host === "acme.com" || host.endsWith(".acme.com")
      || /(^|\.)example\.(com|org|net)$/.test(host) || /\.(test|invalid|example)$/.test(host);
    for (let day = 0; day < 15; day++) {
      store.t += 86_400_000;
      const { pack } = await start(store, "u-1", {});
      for (const s of pack.scenarios) {
        expect(s.bank).not.toHaveProperty("references");
        for (const b of s.beats) if (b.page) expect(PAGE_TEMPLATES).toContain((b.page as { template: string }).template);
      }
      const hosts = [...JSON.stringify(pack).matchAll(/https?:\/\/([a-z0-9.-]+)/gi)].map((m) => m[1].toLowerCase().replace(/\.$/, ""));
      expect(hosts.filter((h) => !allowed(h))).toEqual([]);
    }
  });
});

describe("buildShiftPack: every record of every role builds", () => {
  it.each(Object.keys(roles))("%s: all scenarios resolve and keep their links in the game", (role) => {
    const input = ORG_INPUT("u-1", { domain: "real-company.co.uk" });
    const world = buildWorld({ ...input, player: { ...input.player, role: role as "general" } }, new Date(store.t));
    const content = roles[role];
    const { pack } = buildShiftPack({
      content, ids: content.scenarios.map((s) => s.bank.bankId), callbacks: [], input, world, userId: "u-1", shiftId: "s-1",
      dayIndex: 1, player: { email: "" }, rng: seeded(2),
    });
    expect(pack.scenarios).toHaveLength(content.scenarios.length);
  });
});

describe("buildShiftPack: people in the text are the roster's", () => {
  it("{{people.<slot>}} names are the roster person, or the fallback for a missing slot", () => {
    const input = ORG_INPUT("u-1");
    const world = buildWorld({ ...input, player: { ...input.player, role: "finance" } }, new Date(store.t));
    const content = roles.finance;
    const uses = (slot: string) => content.scenarios.filter((s) => JSON.stringify(s).includes(`{{people.${slot}.full_name}}`)).map((s) => s.bank.bankId);
    const managerIds = uses("manager").slice(0, 2);
    const cfoIds = uses("cfo").slice(0, 2);
    expect(managerIds.length).toBeGreaterThan(0);
    expect(cfoIds.length).toBeGreaterThan(0);
    const { pack } = buildShiftPack({
      content, ids: [...managerIds, ...cfoIds], callbacks: [], input, world, userId: "u-1", shiftId: "s-1",
      dayIndex: 1, player: { email: "u-1@acme.com" }, rng: seeded(1),
    });
    const text = JSON.stringify(pack);
    const roster = buildRoster(input);
    expect(pack.org.people).toEqual(roster);
    expect(text).toContain("Hannah Ortiz");
    const cfoFallback = (fallbackPeople as { slot: string; fullName: string }[]).find((p) => p.slot === "cfo")!.fullName;
    expect(roster.some((p) => p.slot === "cfo")).toBe(false);
    expect(text).toContain(cfoFallback);
    const managerFallback = (fallbackPeople as { slot: string; fullName: string }[]).find((p) => p.slot === "manager")!.fullName;
    expect(text).not.toContain(managerFallback);
  });
});

describe("result (re-graded on the server)", () => {
  it("grades by the shown key through the key map; a forged grade or 'correct' is ignored", async () => {
    const { shiftId, pack } = await start(store, "u-1", {});
    const s = attacksOf(pack)[0];
    const unsafe = shownChoice(s, 0, "unsafe");
    expect(await result(store, "u-1", resultFor(shiftId, s, unsafe.key, { grade: "safe", correct: true, isAttack: false }))).toEqual({ ok: true });
    const row = store.resultRows[0];
    expect(row).toMatchObject({ grade: "unsafe", correct: false, isAttack: true, scenarioId: s.id, attackId: s.bank.bankId, shiftId });
  });

  it("is idempotent on clientAttemptId (skill moves once)", async () => {
    const { shiftId, pack } = await start(store, "u-1", {});
    const s = attacksOf(pack).find((x) => !(store.shiftRows[0].keyMap[x.id].callback))!;
    const body = resultFor(shiftId, s, shownChoice(s, 0, "unsafe").key);
    await result(store, "u-1", body);
    await result(store, "u-1", body);
    expect(store.resultRows).toHaveLength(1);
    expect([...store.skillRows.values()].map((v) => v.version)).toEqual([1]);
  });

  it("moves the family's staircase for a non-callback attack: down after a wrong one", async () => {
    store.level1Rows["u-1"].band = "Proficient";
    const { shiftId, pack } = await start(store, "u-1", {});
    const km = store.shiftRows[0].keyMap;
    const s = attacksOf(pack).find((x) => !km[x.id].callback)!;
    await result(store, "u-1", resultFor(shiftId, s, shownChoice(s, 0, "unsafe").key));
    expect(store.skillRows.get(`u-1|${km[s.id].family}`)).toMatchObject({ difficulty: "low", streak: 0 });
  });

  it("legit results and callbacks never move the staircase", async () => {
    const { shiftId, pack } = await start(store, "u-1", {});
    const legit = pack.scenarios.find((x) => !x.isAttack)!;
    await result(store, "u-1", resultFor(shiftId, legit, legit.beats[0].choices[0].key));
    expect(store.skillRows.size).toBe(0);
    store.shiftRows[0].keyMap[attacksOf(pack)[0].id].callback = true;
    const cb = attacksOf(pack)[0];
    await result(store, "u-1", resultFor(shiftId, cb, shownChoice(cb, 0, "unsafe").key));
    expect(store.skillRows.size).toBe(0);
    expect(store.resultRows).toHaveLength(2);
  });

  it("retries a skill write that lost a race", async () => {
    const { shiftId, pack } = await start(store, "u-1", {});
    const km = store.shiftRows[0].keyMap;
    const s = attacksOf(pack).find((x) => !km[x.id].callback)!;
    store.conflicts = 2;
    await result(store, "u-1", resultFor(shiftId, s, shownChoice(s, 0, "safe").key));
    expect(store.resultRows).toHaveLength(1);
    expect(store.skillRows.get(`u-1|${km[s.id].family}`)).toMatchObject({ streak: 1 });
  });

  it("without a beat, grades the first beat where the key ends the chain", async () => {
    const { shiftId, pack } = await start(store, "u-1", {});
    const s = attacksOf(pack).find((x) => x.beats.length === 1)!;
    const { beat: _beat, ...noBeat } = resultFor(shiftId, s, shownChoice(s, 0, "safe").key);
    await result(store, "u-1", noBeat);
    expect(store.resultRows[0]).toMatchObject({ beat: 0, grade: "safe" });
  });

  it("rejects another player's shift, unknown scenarios and keys, and malformed bodies", async () => {
    const { shiftId, pack } = await start(store, "u-1", {});
    const s = pack.scenarios[0];
    store.addPlayer("u-9", "Finance");
    expect(await code(result(store, "u-9", resultFor(shiftId, s, "a")))).toBe("404 shift_not_found");
    expect(await code(result(store, "u-1", resultFor(shiftId, { ...s, id: "finance-nope" }, "a")))).toBe("400 unknown_scenario");
    expect(await code(result(store, "u-1", resultFor(shiftId, s, "z")))).toBe("400 unknown_choice");
    expect(await code(result(store, "u-1", { sessionId: shiftId }))).toBe("400 bad_request");
    expect(await code(result(store, "u-1", null))).toBe("400 bad_request");
  });
});

describe("session-end", () => {
  it("returns Correct/Wrong per scenario from the server's grades and records the shift once", async () => {
    const { shiftId, pack } = await start(store, "u-1", {});
    const [a, b] = attacksOf(pack);
    await result(store, "u-1", resultFor(shiftId, a, shownChoice(a, 0, "safe").key));
    await result(store, "u-1", resultFor(shiftId, b, shownChoice(b, 0, "unsafe").key, { correct: true }));
    const body = { sessionEndId: "end-1", sessionId: shiftId, reason: "day-complete", played: 99, safe: 99, durationSeconds: 600 };
    const out = await sessionEnd(store, "u-1", body);
    expect(out.scenarios.map((x) => x.scenarioId)).toEqual(pack.scenarios.map((x) => x.id));
    expect(out.scenarios.find((x) => x.scenarioId === a.id)).toMatchObject({ kind: "attack", correct: true });
    expect(out.scenarios.find((x) => x.scenarioId === b.id)).toMatchObject({ kind: "attack", correct: false });
    expect(out.scenarios.filter((x) => x.correct === null)).toHaveLength(8);
    expect(JSON.stringify(out)).not.toMatch(/score|points|\{\{/i);
    await sessionEnd(store, "u-1", body);
    expect(store.sessionRows).toHaveLength(1);
    expect(store.sessionRows[0]).toMatchObject({ played: 2, safe: 1, reason: "day-complete", durationSeconds: 600, shiftId });
  });

  it("rejects another player's shift", async () => {
    const { shiftId } = await start(store, "u-1", {});
    store.addPlayer("u-9", "Finance");
    expect(await code(sessionEnd(store, "u-9", { sessionEndId: "e", sessionId: shiftId, reason: "quit" }))).toBe("404 shift_not_found");
  });
});

describe("history feeds the composer", () => {
  it("never repeats a record already served while unseen ones remain", async () => {
    // Developing → low; two days (14 attacks) never need a repeat: a channel short of unseen low attacks takes an
    // unseen one at another difficulty before it repeats.
    const served = new Set<string>();
    for (let day = 0; day < 2; day++) {
      store.t += 86_400_000;
      const { pack } = await start(store, "u-1", {});
      for (const s of attacksOf(pack)) {
        expect(served.has(s.id)).toBe(false);
        served.add(s.id);
      }
    }
  });

  it("Task D4: 20 days per role, wrong answers included, never serve a scenario Unity left out; always 7 + 3", async () => {
    const gate = unityGate as { roles: Record<string, { excluded: string[] }> };
    for (const role of TRAINING_ROLES) {
      const out = new Set(gate.roles[role].excluded);
      expect(out.size, role).toBeGreaterThan(0);
      const user = `u-${role}`;
      store.addPlayer(user, role);
      for (let day = 0; day < 20; day++) {
        store.t += 86_400_000;
        const { pack, shiftId } = await start(store, user, {});
        expect(pack.scenarios.length, role).toBe(10);
        expect(attacksOf(pack).length, role).toBe(7);
        for (const s of pack.scenarios) expect(out.has(s.id), `${role} day ${day + 1}: ${s.id}`).toBe(false);
        // Answer every attack wrong on odd days, so the callback path (onWrong → fallback) is exercised too.
        if (day % 2) for (const s of attacksOf(pack)) await result(store, user, resultFor(shiftId, s, shownChoice(s, 0, "unsafe")?.key ?? s.beats[0].choices[0].key));
      }
    }
  });

  it("a wrong answer yesterday brings its onWrong callback (or a fallback) today", async () => {
    const day1 = await start(store, "u-1", {});
    const km = store.shiftRows[0].keyMap;
    const s = attacksOf(day1.pack).find((x) => roles.finance.scenarios.find((r) => r.id === x.id)!.bank.onWrong)!;
    await result(store, "u-1", resultFor(day1.shiftId, s, shownChoice(s, 0, "unsafe").key));
    store.t += 86_400_000;
    await start(store, "u-1", {});
    const today = store.shiftRows[1].keyMap;
    expect(Object.values(today).filter((k) => k.callback).length).toBeGreaterThanOrEqual(1);
    expect(km[s.id].attackId).toBeTruthy();
  });
});

// Release G1 follow-up (22 Dec 2026): 3 consecutive days for every role and band. A day never repeats an attack
// from the days before while that channel still had an unseen attack (any difficulty); the channel mix and the
// 3 legit stay; every timed beat sits inside the shift (09:00–17:00). A channel with fewer records than its slots
// over 3 days (web: 2 records, 1 slot a day) must repeat on day 3; those forced repeats are counted, not failed.
describe("3 days per role and band: no avoidable repeats, mix kept, beats inside the shift", () => {
  const BANDS = ["Beginner", "Developing", "Proficient", "Advanced"] as const;
  const SEEDS = 300;
  const forced: Record<string, number> = {};
  const clock = (w: unknown) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(w ?? "").trim()); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };

  for (const role of TRAINING_ROLES) for (const band of BANDS) {
    it(`${role} / ${band}: ${SEEDS} seeds × 3 days`, async () => {
      const chOf = new Map(roles[role].scenarios.filter((s) => s.isAttack).map((s) => [s.id, channelOf(s.medium)!]));
      const perChannel: Record<string, string[]> = {};
      for (const [id, c] of chOf) (perChannel[c] ??= []).push(id);
      for (let seed = 1; seed <= SEEDS; seed++) {
        // Let the worker's event loop breathe: a 10 s loop of microtasks starves vitest's RPC (onTaskUpdate timeout).
        await new Promise((r) => setImmediate(r));
        const st = new MemoryShiftStore();
        st.rand = seeded(seed);
        const answer = seeded(seed + 100_000);
        st.addPlayer("u", role, { band });
        const before = new Set<string>();
        for (let day = 1; day <= 3; day++) {
          st.t += 86_400_000;
          const { pack, shiftId } = await start(st, "u", {});
          const tag = `${role} ${band} seed ${seed} day ${day}`;
          const mix: Record<string, number> = {};
          for (const s of attacksOf(pack)) { const c = channelOf(s.medium)!; mix[c] = (mix[c] ?? 0) + 1; }
          expect(mix, tag).toEqual(SHIFT_CHANNELS);
          expect(pack.scenarios.length - attacksOf(pack).length, tag).toBe(3);
          for (const s of pack.scenarios) for (const b of s.beats) {
            const t = clock((b as { when?: unknown }).when);
            if (t !== null) expect(t >= 9 * 60 && t < 17 * 60, `${tag}: ${s.id} at ${String((b as { when?: unknown }).when)}`).toBe(true);
          }
          const repeats: Record<string, number> = {};
          for (const s of attacksOf(pack)) if (before.has(s.id)) { const c = channelOf(s.medium)!; repeats[c] = (repeats[c] ?? 0) + 1; }
          for (const [c, n] of Object.entries(repeats)) {
            const unseenBefore = perChannel[c].filter((id) => !before.has(id)).length;
            // Allowed only for the slots the channel could not fill with unseen attacks.
            expect(n, `${tag}: ${c} repeats with ${unseenBefore} unseen left`).toBeLessThanOrEqual(Math.max(0, SHIFT_CHANNELS[c] - unseenBefore));
            forced[`${role} ${c}`] = (forced[`${role} ${c}`] ?? 0) + n;
          }
          for (const s of attacksOf(pack)) {
            before.add(s.id);
            const grade = answer() < 0.5 ? "safe" : "unsafe";
            await result(st, "u", resultFor(shiftId, s, (shownChoice(s, 0, grade) ?? s.beats[0].choices[0]).key));
          }
        }
      }
    }, 600_000);
  }

  it("forced repeats (channel out of unseen records), for the report", () => {
    console.log(`forced repeats over ${SEEDS} seeds × 4 bands × 3 days: ${JSON.stringify(forced)}`);
  });
});
