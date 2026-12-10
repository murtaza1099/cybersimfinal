import { describe, expect, it } from "vitest";
import { bandFor, scoreEvent, scoreSession, type DecisionRecord } from "./scoring.ts";

const d = (o: Partial<DecisionRecord> = {}): DecisionRecord => ({
  eventId: "e1", isAttack: true, difficulty: "low", grade: "safe",
  openedAtMs: 0, decidedAtMs: 60_000, tellsInspected: 0, ...o,
});
const perfect10 = Array.from({ length: 10 }, (_, i) =>
  d({ eventId: `e${i}`, difficulty: (["low", "medium", "high"] as const)[i % 3], tellsInspected: 3 }));

describe("scoreEvent (plan A2)", () => {
  it('high safe attack, 4 tells capped: 2.0*50+15', () => expect(scoreEvent(d({difficulty:'high',grade:'safe',tellsInspected:4})).points).toBe(115))
  it('no tell bonus on legit', () => expect(scoreEvent(d({isAttack:false,grade:'safe',tellsInspected:3})).points).toBe(50))
  it('reckless unsafe 4999 ms, 0 tells = -10', () => expect(scoreEvent(d({grade:'unsafe',openedAtMs:0,decidedAtMs:4999,tellsInspected:0})).points).toBe(-10))
  it('unsafe at 5000 ms not reckless', () => expect(scoreEvent(d({grade:'unsafe',openedAtMs:0,decidedAtMs:5000})).reckless).toBe(false))
  it('attack timeout = -5, wrong', () => expect(scoreEvent(d({grade:'timeout'}))).toMatchObject({points:-5,correct:false}))
  it('legit timeout = 0, wrong', () => expect(scoreEvent(d({isAttack:false,grade:'timeout'}))).toMatchObject({points:0,correct:false}))
  it('partial medium = 30, wrong', () => expect(scoreEvent(d({difficulty:'medium',grade:'partial'}))).toMatchObject({points:30,correct:false}))
  it('overcautious legit = 15', () => expect(scoreEvent(d({isAttack:false,grade:'overcautious'})).points).toBe(15))
});

describe("scoreEvent (edge cases)", () => {
  it("max points: weight*50, +15 on attacks", () => {
    expect(scoreEvent(d({ difficulty: "medium" })).maxPoints).toBe(90);
    expect(scoreEvent(d({ isAttack: false, difficulty: "high" })).maxPoints).toBe(100);
  });
  it("only safe is correct", () => {
    expect(scoreEvent(d({ grade: "safe" })).correct).toBe(true);
    expect(scoreEvent(d({ isAttack: false, grade: "overcautious" })).correct).toBe(false);
  });
  it("reckless needs 0 tells and an unsafe decision", () => {
    expect(scoreEvent(d({ grade: "unsafe", decidedAtMs: 100, tellsInspected: 1 })).reckless).toBe(false);
    expect(scoreEvent(d({ grade: "safe", decidedAtMs: 100 })).reckless).toBe(false);
    expect(scoreEvent(d({ grade: "timeout", decidedAtMs: 100 })).reckless).toBe(false);
  });
  it("timeout gets no verify bonus", () => expect(scoreEvent(d({ grade: "timeout", tellsInspected: 3 })).points).toBe(-5));
  it("unsafe + 3 tells = 0 bonus", () => expect(scoreEvent(d({ grade: "unsafe", tellsInspected: 3 })).points).toBe(0));
  it("overcautious attack gets no verify bonus", () =>
    expect(scoreEvent(d({ grade: "overcautious", tellsInspected: 3 })).points).toBe(15));
  it("partial (halfRight) attack keeps the verify bonus: 0.4*50 + 10", () =>
    expect(scoreEvent(d({ grade: "partial", tellsInspected: 2 })).points).toBe(30));
  it("overcautious medium legit = 22.5 (no float noise)", () =>
    expect(scoreEvent(d({ isAttack: false, difficulty: "medium", grade: "overcautious" })).points).toBe(22.5));
});

describe("scoreSession", () => {
  it('floor at 0', () => expect(scoreSession([d({grade:'unsafe',decidedAtMs:1})]).score).toBe(0))
  it('perfect = 1000 Advanced', () => expect(scoreSession(perfect10)).toMatchObject({score:1000,band:'Advanced'}))
  it("score = round(1000 * sum / max)", () => {
    // 115/115 + 30/90 = 145/205 -> 707.3 -> 707
    const r = scoreSession([d({ difficulty: "high", tellsInspected: 3 }), d({ eventId: "e2", difficulty: "medium", grade: "partial" })]);
    expect(r.score).toBe(707);
    expect(r.band).toBe("Proficient");
    expect(r.events.map((e) => e.eventId)).toEqual(["e1", "e2"]);
  });
  it("empty session scores 0", () => expect(scoreSession([])).toMatchObject({ score: 0, band: "Beginner", events: [] }));
});

describe("bandFor", () => {
  it('bands', () => { expect(bandFor(399)).toBe('Beginner'); expect(bandFor(400)).toBe('Developing'); expect(bandFor(600)).toBe('Proficient'); expect(bandFor(800)).toBe('Advanced') })
  it("band edges", () => { expect(bandFor(599)).toBe("Developing"); expect(bandFor(799)).toBe("Proficient"); expect(bandFor(0)).toBe("Beginner"); expect(bandFor(1000)).toBe("Advanced") })
});
