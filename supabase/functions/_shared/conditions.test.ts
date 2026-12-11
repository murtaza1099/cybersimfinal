// Condition grammar (docs/contracts/conditions.md): one parser for the bank build and level1-session.
import { describe, expect, it } from "vitest";
import { ConditionError, conditionRefs, evaluateCondition, parseCondition } from "./conditions.ts";

describe("parseCondition", () => {
  it("parses every atom form", () => {
    expect(parseCondition("l1.A4 == b").any).toEqual([[{ kind: "slot", slot: "A4", op: "==", key: "b" }]]);
    expect(parseCondition("beat1 != c").any).toEqual([[{ kind: "beat", beat: 1, op: "!=", key: "c" }]]);
    expect(parseCondition("beat2.open").any).toEqual([[{ kind: "open", beat: 2 }]]);
    expect(parseCondition("beat1.done(phone.hangup)").any).toEqual([[{ kind: "done", beat: 1, control: "phone.hangup" }]]);
  });

  it("&& binds tighter than ||", () => {
    const c = parseCondition("l1.D == a && l1.A4 != b || beat1 == c");
    expect(c.any).toHaveLength(2);
    expect(c.any[0]).toHaveLength(2);
    expect(c.any[1]).toEqual([{ kind: "beat", beat: 1, op: "==", key: "c" }]);
  });

  it("tolerates spaces and keeps the source", () => {
    expect(parseCondition("  beat1==a||beat1 ==  b ").source).toBe("beat1==a||beat1 ==  b");
    expect(parseCondition("beat1==a||beat1 ==  b ").any).toHaveLength(2);
  });

  it.each([
    "", "l1.G == a", "l1.A6 == a", "l1.A4 = b", "beat0 == a", "beat1 == ab", "beat1 == A", "beat1.closed",
    "beat1.done()", "beat1.done(Phone Hangup)", "(beat1 == a)", "beat1 == a &&", "|| beat1 == a", "beat1 == a & beat1 == b", "!beat1.open",
  ])("rejects %j with a ConditionError", (src) => {
    expect(() => parseCondition(src)).toThrow(ConditionError);
  });
});

describe("evaluateCondition", () => {
  const ctx = {
    slot: (s: string) => ({ A4: "b", D: "a" } as Record<string, string>)[s] ?? null,
    beat: (n: number) => (n === 1 ? "c" : null),
    open: (n: number) => n === 2,
    done: (n: number, control: string) => n === 1 && control === "phone.hangup",
  };
  it.each([
    ["l1.A4 == b", true], ["l1.A4 != b", false], ["l1.D == a && l1.A4 != b", false], ["l1.D == a && l1.A4 != a", true],
    ["l1.C == a", false], ["l1.C != a", true], // undecided slot: == false, != true
    ["beat1 == c", true], ["beat1 != c", false], ["beat2 == a", false],
    ["beat2.open", true], ["beat1.open", false], ["beat1.open && beat1.done(phone.hangup)", false],
    ["beat2.open || beat1 == a", true], ["beat1.done(phone.hangup)", true], ["beat1.done(mail.report)", false],
  ])("%s → %s", (src, want) => {
    expect(evaluateCondition(parseCondition(src), ctx)).toBe(want);
  });

  it("throws when the context cannot answer a reference", () => {
    expect(() => evaluateCondition(parseCondition("beat1.done(phone.hangup)"), { beat: () => null })).toThrow(ConditionError);
  });

  it("lists references", () => {
    expect(conditionRefs(parseCondition("l1.D == a && l1.A4 != b")).map((r) => r.kind)).toEqual(["slot", "slot"]);
  });
});
