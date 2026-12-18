// L1-RESET: main's six attacks through the real session handlers. A chain (workstation, USB) is graded on its worst
// step; all-safe ≥ 800, all-unsafe < 400.
import { describe, expect, it } from "vitest";
import { MAIN_LEVEL1, mainLevel1Pack } from "../../../scripts/bank/level1Main.ts";
import { decide, finish, open, start, type BeatView, type Level1RolePack } from "./handlers.ts";
import { memoryStore } from "./handlers.fixture.ts";

type G = "safe" | "unsafe" | "partial" | "overcautious";

/** The fixture store reads grades off the choices; main's grades live beside the beats. */
function gradedPack(role: string): Level1RolePack {
  const pack = structuredClone(mainLevel1Pack(role));
  for (const e of pack.events) {
    const m = MAIN_LEVEL1.find((r) => r.id === e.record.id)!;
    e.record.beats.forEach((b, i) => { for (const c of b.choices) (c as { grade?: G }).grade = m.grades[i][c.key]; });
  }
  return pack;
}

/** The public action id of the first action on this beat whose content grade is `want` (else the best available). */
function pick(eventId: string, beatIndex: number, view: BeatView, want: G): string {
  const m = MAIN_LEVEL1.find((r) => r.id === eventId)!;
  const content = m.beats[beatIndex];
  const order: G[] = want === "safe" ? ["safe", "partial", "overcautious", "unsafe"] : ["unsafe", "overcautious", "partial", "safe"];
  for (const g of order) {
    const a = content.actions.find((x) => m.grades[beatIndex][x.choiceKey] === g);
    if (a) return view.actions.find((x) => x.label === a.label)!.id;
  }
  throw new Error("no action");
}

async function play(path: (eventId: string, beat: number) => G) {
  const store = memoryStore({ packs: { general: gradedPack("general") }, jobRoles: { u: "Office" } });
  const { sessionId, pack } = await start(store, "u", {});
  for (const e of pack.events) {
    await open(store, "u", { sessionId, eventId: e.eventId });
    let view: BeatView | undefined = e.beat!;
    let n = 0;
    while (view) {
      store.clock.t += 20_000;
      const r = await decide(store, "u", { sessionId, eventId: e.eventId, actionId: pick(e.eventId, n, view, path(e.eventId, n)) });
      view = r.nextBeat;
      n += 1;
    }
  }
  return { store, result: await finish(store, "u", { sessionId }) };
}

describe("Level 1 = main's six attacks", () => {
  it("all-safe scores ≥ 800, every event correct", async () => {
    const { result } = await play(() => "safe");
    expect(result.events).toHaveLength(6);
    expect(result.events.every((e) => e.correct && e.kind === "attack")).toBe(true);
    expect(result.score).toBeGreaterThanOrEqual(800);
  });

  it("all-unsafe scores < 400", async () => {
    const { result } = await play(() => "unsafe");
    expect(result.events.some((e) => e.correct)).toBe(false);
    expect(result.score).toBeLessThan(400);
  });

  it("one unsafe step in the workstation chain makes the whole workstation unsafe", async () => {
    const { store } = await play((id, beat) => (id === "l1main-workstation" && beat === 2 ? "unsafe" : "safe"));
    const row = store.rows.find((r) => r.eventId === "l1main-workstation")!;
    expect(row.beat).toBe(7);
    expect(row.grade).toBe("unsafe");
  });
});
