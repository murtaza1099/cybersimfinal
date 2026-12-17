import { describe, expect, it } from "vitest";
import {
  composeShift, harder, nextSkill, startDifficulty, type BankEntry, type BankIndex, type History,
} from "./composer.ts";
import type { Difficulty } from "./scoring.ts";

/** Deterministic rng (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DIFFS: Difficulty[] = ["low", "medium", "high"];
const FAMILIES = ["f1", "f2", "f3", "f4", "f5", "f6"];

const entry = (o: Partial<BankEntry> & { id: string }): BankEntry => ({
  family: "f1", lever: "authority", difficulty: "low", isAttack: true, email: false, twinOf: null,
  onWrong: null, onRight: null, onWrongFallback: null, onRightFallback: null, ...o,
});

/** 6 families × 3 difficulties × 3 attacks (every third an email), one legit twin per family and difficulty. */
function bank(extra: BankEntry[] = []): BankIndex {
  const out: BankEntry[] = [];
  FAMILIES.forEach((family, fi) => DIFFS.forEach((difficulty) => {
    for (let n = 0; n < 3; n++) {
      out.push(entry({ id: `${family}-${difficulty}-${n}`, family, difficulty, lever: fi % 2 ? "urgency" : "authority", email: n === 0 }));
    }
    out.push(entry({ id: `${family}-${difficulty}-legit`, family, difficulty, isAttack: false, twinOf: `${family}-${difficulty}-1` }));
  }));
  return { general: [...out, ...extra] };
}

const history = (o: Partial<History> = {}): History => ({ band: "Beginner", level1: [], level2: [], seen: [], skill: {}, ...o });
const byId = (b: BankIndex) => new Map(b.general.map((e) => [e.id, e]));

describe("startDifficulty / harder / nextSkill (staircase)", () => {
  it("starts from the Level 1 band", () => {
    expect(startDifficulty("Beginner")).toBe("low");
    expect(startDifficulty("Developing")).toBe("low");
    expect(startDifficulty("Proficient")).toBe("medium");
    expect(startDifficulty("Advanced")).toBe("high");
  });
  it("harder is one step up, capped at high", () => {
    expect(harder("low")).toBe("medium");
    expect(harder("medium")).toBe("high");
    expect(harder("high")).toBe("high");
  });
  it("goes up after 2 correct in a row", () => {
    const one = nextSkill({ difficulty: "low", streak: 0 }, true);
    expect(one).toEqual({ difficulty: "low", streak: 1 });
    expect(nextSkill(one, true)).toEqual({ difficulty: "medium", streak: 0 });
  });
  it("goes down after 1 wrong and resets the streak", () => {
    expect(nextSkill({ difficulty: "high", streak: 1 }, false)).toEqual({ difficulty: "medium", streak: 0 });
  });
  it("floors at low and caps at high", () => {
    expect(nextSkill({ difficulty: "low", streak: 1 }, false)).toEqual({ difficulty: "low", streak: 0 });
    expect(nextSkill({ difficulty: "high", streak: 1 }, true)).toEqual({ difficulty: "high", streak: 0 });
  });
});

describe("composeShift", () => {
  it("picks 5 attacks and 3 legit, all distinct and from the role's bank", () => {
    const b = bank();
    const s = composeShift(b, "general", history(), seeded(1));
    expect(s.attacks).toHaveLength(5);
    expect(s.legit).toHaveLength(3);
    expect(new Set([...s.attacks, ...s.legit]).size).toBe(8);
    const m = byId(b);
    expect(s.attacks.every((id) => m.get(id)?.isAttack)).toBe(true);
    expect(s.legit.every((id) => m.get(id)?.isAttack === false)).toBe(true);
  });

  it("never more than 2 email attacks (over many seeds)", () => {
    const b = bank();
    const m = byId(b);
    for (let seed = 0; seed < 200; seed++) {
      const s = composeShift(b, "general", history(), seeded(seed));
      expect(s.attacks.filter((id) => m.get(id)!.email).length).toBeLessThanOrEqual(2);
    }
  });

  it("legit scenarios come from distinct families", () => {
    const b = bank();
    const m = byId(b);
    for (let seed = 0; seed < 50; seed++) {
      const s = composeShift(b, "general", history(), seeded(seed));
      expect(new Set(s.legit.map((id) => m.get(id)!.family)).size).toBe(3);
    }
  });

  it("callbacks: onWrong after a wrong answer, onRight after a right one", () => {
    const b = bank([
      entry({ id: "src-wrong", family: "f1", onWrong: "f2-medium-1", onRight: "f3-medium-1" }),
      entry({ id: "src-right", family: "f4", onWrong: "f5-medium-1", onRight: "f6-medium-1" }),
    ]);
    const s = composeShift(b, "general", history({
      level2: [
        { attackId: "src-wrong", correct: false, date: "2026-12-10" },
        { attackId: "src-right", correct: true, date: "2026-12-10" },
      ],
      seen: ["src-wrong", "src-right"],
    }), seeded(3));
    expect(s.callbacks.sort()).toEqual(["f2-medium-1", "f6-medium-1"]);
    expect(s.attacks).toEqual(expect.arrayContaining(s.callbacks));
  });

  it("callbacks come from the most recent shift, or from Level 1 before the first shift", () => {
    const b = bank([entry({ id: "l1-a", family: "f1", onWrong: "f2-high-2" })]);
    const fromL1 = composeShift(b, "general", history({ level1: [{ attackId: "l1-a", correct: false }], seen: ["l1-a"] }), seeded(4));
    expect(fromL1.callbacks).toEqual(["f2-high-2"]);
    const later = composeShift(b, "general", history({
      level1: [{ attackId: "l1-a", correct: false }],
      level2: [{ attackId: "f3-low-1", correct: true, date: "2026-12-11" }],
      seen: ["l1-a", "f3-low-1"],
    }), seeded(4));
    expect(later.callbacks).not.toContain("f2-high-2");
  });

  it("a seen callback target uses the fallback; a seen fallback uses an unseen attack one step harder, same family first", () => {
    const b = bank([entry({ id: "src", family: "f1", difficulty: "low", onWrong: "f2-medium-1", onWrongFallback: "f3-medium-1" })]);
    const viaFallback = composeShift(b, "general", history({
      level2: [{ attackId: "src", correct: false, date: "2026-12-10" }], seen: ["src", "f2-medium-1"],
    }), seeded(5));
    expect(viaFallback.callbacks).toEqual(["f3-medium-1"]);

    const generic = composeShift(b, "general", history({
      level2: [{ attackId: "src", correct: false, date: "2026-12-10" }], seen: ["src", "f2-medium-1", "f3-medium-1"],
    }), seeded(5));
    expect(generic.callbacks).toHaveLength(1);
    const pick = byId(b).get(generic.callbacks[0])!;
    expect(pick).toMatchObject({ family: "f1", difficulty: "medium" });
  });

  it("the generic callback is capped at high", () => {
    const b = bank([entry({ id: "src", family: "f1", difficulty: "high", onWrong: "gone" })]);
    const s = composeShift(b, "general", history({ level2: [{ attackId: "src", correct: false, date: "2026-12-10" }], seen: ["src"] }), seeded(6));
    expect(byId(b).get(s.callbacks[0])).toMatchObject({ family: "f1", difficulty: "high" });
  });

  it("at most 2 callbacks, wrong answers first", () => {
    const b = bank([
      entry({ id: "a", family: "f1", onRight: "f2-low-1" }),
      entry({ id: "b", family: "f1", onWrong: "f3-low-1" }),
      entry({ id: "c", family: "f1", onWrong: "f4-low-1" }),
    ]);
    const s = composeShift(b, "general", history({
      level2: ["a", "b", "c"].map((id, i) => ({ attackId: id, correct: i === 0, date: "2026-12-10" })), seen: ["a", "b", "c"],
    }), seeded(7));
    expect(s.callbacks.sort()).toEqual(["f3-low-1", "f4-low-1"]);
  });

  it("2 weak-spot attacks from the lowest-skill families, at their staircase difficulty", () => {
    const b = bank();
    const skill = Object.fromEntries(FAMILIES.map((f) => [f, { difficulty: "high" as Difficulty, streak: 1 }]));
    skill.f5 = { difficulty: "low", streak: 0 };
    skill.f2 = { difficulty: "medium", streak: 0 };
    const m = byId(b);
    for (let seed = 0; seed < 30; seed++) {
      const s = composeShift(b, "general", history({ band: "Advanced", skill }), seeded(seed));
      const picked = s.attacks.map((id) => m.get(id)!);
      expect(picked.some((e) => e.family === "f5" && e.difficulty === "low")).toBe(true);
      expect(picked.some((e) => e.family === "f2" && e.difficulty === "medium")).toBe(true);
    }
  });

  it("other attacks follow their family's staircase (band start when the family has no state)", () => {
    const b = bank();
    const m = byId(b);
    const s = composeShift(b, "general", history({ band: "Proficient" }), seeded(8));
    expect(s.attacks.every((id) => m.get(id)!.difficulty === "medium")).toBe(true);
  });

  it("no repeats while the pool at that difficulty has unseen attacks", () => {
    const b = bank();
    const lowAttacks = b.general.filter((e) => e.isAttack && e.difficulty === "low").map((e) => e.id);
    const seen = lowAttacks.slice(0, lowAttacks.length - 5);
    const s = composeShift(b, "general", history({ seen }), seeded(9));
    for (const id of s.attacks) expect(seen).not.toContain(id);
  });

  it("when the pool at that difficulty is empty, the oldest-seen attack comes first", () => {
    const one = (id: string, family: string, email = false) => entry({ id, family, email });
    const b: BankIndex = {
      general: [
        one("a1", "f1"), one("a2", "f2"), one("a3", "f3"), one("a4", "f4"), one("a5", "f5"), one("a6", "f6"),
        ...FAMILIES.map((f) => entry({ id: `${f}-legit`, family: f, isAttack: false })),
      ],
    };
    const dates: Record<string, string> = { a1: "2026-12-05", a2: "2026-12-01", a3: "2026-12-02", a4: "2026-12-03", a5: "2026-12-04", a6: "2026-12-06" };
    const s = composeShift(b, "general", history({
      level2: Object.entries(dates).map(([attackId, date]) => ({ attackId, correct: true, date })),
      seen: Object.keys(dates),
    }), seeded(10));
    expect(s.attacks.sort()).toEqual(["a1", "a2", "a3", "a4", "a5"]);
  });

  it("uses only the requested role's bank", () => {
    const b: BankIndex = { ...bank(), hr: [entry({ id: "hr-only", family: "f1" })] };
    const s = composeShift(b, "general", history(), seeded(11));
    expect([...s.attacks, ...s.legit]).not.toContain("hr-only");
  });
});

describe("Level 1 ratings seed the first shift (L1-POLISH phase 1)", () => {
  /** Email families m1–m3 and in-person families p1–p3, 2 attacks per difficulty; one legit per family. */
  function channelBank(): BankIndex {
    const out: BankEntry[] = [];
    for (const [family, channel] of [["m1", "email"], ["m2", "email"], ["m3", "email"], ["p1", "in_person"], ["p2", "in_person"], ["p3", "in_person"]] as const) {
      for (const difficulty of DIFFS) for (let n = 0; n < 2; n++) {
        out.push(entry({ id: `${family}-${difficulty}-${n}`, family, difficulty, channel, email: channel === "email" }));
      }
      out.push(entry({ id: `${family}-legit`, family, isAttack: false, channel }));
    }
    return { general: out };
  }

  it("weak at email + strong in person → email attacks start low, in-person attacks medium/high", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const b = channelBank();
      const plan = composeShift(b, "general", history({
        band: "Developing",
        skill: { "channel:email": { difficulty: "low", streak: 0 }, "channel:in_person": { difficulty: "high", streak: 0 } },
      }), seeded(seed));
      const picked = plan.attacks.map((id) => byId(b).get(id)!);
      expect(picked).toHaveLength(5);
      for (const e of picked.filter((x) => x.channel === "email")) expect(e.difficulty).toBe("low");
      for (const e of picked.filter((x) => x.channel === "in_person")) expect(["medium", "high"]).toContain(e.difficulty);
      expect(picked.some((x) => x.channel === "email")).toBe(true);
      expect(picked.some((x) => x.channel === "in_person")).toBe(true);
    }
  });

  it("a family row from Level 1 wins over its channel row", () => {
    const b = channelBank();
    const plan = composeShift(b, "general", history({
      skill: { "channel:email": { difficulty: "low", streak: 0 }, m1: { difficulty: "high", streak: 0 } },
    }), seeded(3));
    for (const e of plan.attacks.map((id) => byId(b).get(id)!).filter((x) => x.family === "m1")) expect(e.difficulty).toBe("high");
  });
});
