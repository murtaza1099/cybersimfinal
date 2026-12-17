// Task A5: server-run Level 1 sessions. The browser sends event ids, action ids and inspected fields only;
// the server stamps every time, grades every decision and writes every result.
import { describe, expect, it } from "vitest";
import { decide, finish, HttpError, legacyResult, open, start, world, type Level1Pack } from "./handlers.ts";
import { fixturePack, memoryStore, type MemoryStore } from "./handlers.fixture.ts";

const U1 = "user-1";
const U2 = "user-2";

/** Public action id for the action with this label (labels equal content action ids in the fixture). */
function act(pack: Level1Pack | { actions: { id: string; label: string }[] }, label: string, eventId?: string): string {
  const actions = "events" in pack ? pack.events.find((e) => e.eventId === eventId)!.beat!.actions : pack.actions;
  const a = actions.find((x) => x.label === label);
  if (!a) throw new Error(`no action ${label}`);
  return a.id;
}

async function begin(store: MemoryStore, userId = U1) {
  return start(store, userId, {});
}

async function expectHttp(p: Promise<unknown>, status: number, code: string) {
  await expect(p).rejects.toBeInstanceOf(HttpError);
  await expect(p).rejects.toMatchObject({ status, code });
}

describe("start", () => {
  it("returns a resolved pack with no grades, outcomes, answers or tokens", async () => {
    const { pack } = await begin(memoryStore());
    const text = JSON.stringify(pack);
    expect(text).not.toContain("{{");
    for (const leak of ['"grade"', '"outcome"', '"halfRight"', '"endsChain"', '"choiceKey"', '"choices"', '"inspect"',
      '"isAttack"', '"difficulty"', '"debrief"', '"title"', '"condition"', "fx-admin-alert-twin"]) {
      expect(text, leak).not.toContain(leak);
    }
    expect(text).toContain("Acme Test");
  });

  it("sends a browser beat's page (B4 content), with tokens resolved", async () => {
    const pack = fixturePack("finance");
    (pack.events[0].record.beats[0] as Record<string, unknown>).page = { template: "login", url: "https://{{org.lookalike_domain}}/x", title: "{{org.name}} sign-in" };
    const { pack: view } = await begin(memoryStore({ packs: { finance: pack } }));
    const page = (view.events.find((e) => e.eventId === "fx-a4")!.beat as Record<string, unknown>).page as Record<string, string>;
    expect(page).toMatchObject({ template: "login", title: "Acme Test sign-in" });
    expect(JSON.stringify(page)).not.toContain("{{");
  });

  it("gives everyone in a role the same events in the same order", async () => {
    const store = memoryStore();
    const a = await begin(store, U1);
    const b = await begin(store, U2);
    const ids = (p: Level1Pack) => p.events.map((e) => e.eventId);
    expect(ids(a.pack)).toEqual(["fx-a4", "fx-usb", "fx-courier", "fx-admin-alert", "fx-newsletter"]);
    expect(ids(b.pack)).toEqual(ids(a.pack));
  });

  it("re-maps action ids per session, including dialogue replies", async () => {
    const store = memoryStore();
    const a = await begin(store, U1);
    const b = await begin(store, U2);
    expect(act(a.pack, "report", "fx-a4")).not.toBe(act(b.pack, "report", "fx-a4"));
    expect(act(a.pack, "report", "fx-a4")).not.toBe("report");
    const courier = a.pack.events.find((e) => e.eventId === "fx-courier")!.beat!;
    const replyActions = courier.dialogue!.nodes.flatMap((n) => n.replies.map((r) => r.action)).filter(Boolean);
    expect(replyActions).toEqual([act(a.pack, "let-in", "fx-courier"), act(a.pack, "ask-id", "fx-courier")]);
  });

  it("holds back slot F until it is opened", async () => {
    const { pack } = await begin(memoryStore());
    expect(pack.events.find((e) => e.eventId === "fx-admin-alert")).toMatchObject({ slot: "F", beat: null });
  });

  it("resumes an unfinished session instead of creating a second one", async () => {
    const store = memoryStore();
    const a = await begin(store);
    store.clock.t += 60_000;
    const b = await begin(store);
    expect(b.sessionId).toBe(a.sessionId);
    expect(b.pack).toEqual(a.pack);
    expect(store.sessions).toHaveLength(1);
  });

  it("maps the job role to a training role and refuses when there is no content", async () => {
    const store = memoryStore({ jobRoles: { [U1]: "Software Developer" } });
    await expectHttp(begin(store), 503, "content_unavailable");
  });
});

describe("world (Task C2: one world, one clock)", () => {
  it("returns the player's world and the Level 1 sim start (09:00 Monday, org time zone) without creating a session", async () => {
    const store = memoryStore(); // clock: Friday 11 Dec 2026 10:00 Karachi
    const w = await world(store, U1, {});
    expect(store.sessions).toHaveLength(0);
    expect(w).toEqual({
      org: { name: "Acme Test", domain: "acme.example", officeCity: "Head office", timeZone: "Asia/Karachi", emailSuite: "microsoft", chatApp: "Teams" },
      player: { firstName: "Sara", displayName: "Sara Khan", department: "Finance" },
      clock: { simStart: "2026-12-07T04:00:00.000Z", timeZone: "Asia/Karachi", localTime: "09:00", weekday: "Monday", date: "7 December 2026" },
    });
    expect(JSON.stringify(w)).not.toMatch(/people|lookalike|phone/);
  });

  it("session packs resolve now.* to the sim start, not the real time", async () => {
    const pack = fixturePack("finance");
    pack.events[0].record.beats[0].notification = "{{now.weekday}} {{now.local_time}}";
    const { pack: view } = await begin(memoryStore({ packs: { finance: pack } }));
    expect(view.events[0].beat?.notification).toBe("Monday 09:00");
  });
});

describe("open and decide", () => {
  it("stamps opened_at on the first open only, with server time", async () => {
    const store = memoryStore();
    const { sessionId } = await begin(store);
    expect(await open(store, U1, { sessionId, eventId: "fx-a4" })).toEqual({ ok: true });
    const first = store.clock.t;
    store.clock.t += 9_000;
    await open(store, U1, { sessionId, eventId: "fx-a4" });
    expect(store.rows).toHaveLength(1);
    expect(store.rows[0].openedAt).toBe(first);
  });

  it("grades on the server, never trusts client grade or timestamps, and returns no grade", async () => {
    const store = memoryStore();
    const { sessionId, pack } = await begin(store);
    await open(store, U1, { sessionId, eventId: "fx-a4" });
    store.clock.t += 20_000;
    const res = await decide(store, U1, {
      sessionId, eventId: "fx-a4", actionId: act(pack, "open-qr", "fx-a4"), tells: [], grade: "safe", decidedAtMs: 1, openedAtMs: 0,
    });
    expect(res).toEqual({ reaction: "" });
    expect(store.rows[0]).toMatchObject({ choiceKey: "a", grade: "unsafe", decidedAt: store.clock.t });
    expect(store.rows[0].openedAt).toBe(store.clock.t - 20_000);
  });

  it("records one decision per event: a second decide changes nothing", async () => {
    const store = memoryStore();
    const { sessionId, pack } = await begin(store);
    const first = await decide(store, U1, { sessionId, eventId: "fx-a4", actionId: act(pack, "report", "fx-a4"), tells: [] });
    store.clock.t += 5_000;
    const again = await decide(store, U1, { sessionId, eventId: "fx-a4", actionId: act(pack, "open-qr", "fx-a4"), tells: [] });
    expect(first).toEqual({ reaction: "Reported." });
    expect(again).toEqual(first);
    expect(store.rows).toHaveLength(1);
    expect(store.rows[0]).toMatchObject({ choiceKey: "b", grade: "safe" });
  });

  it("decide without open sets opened_at = decided_at", async () => {
    const store = memoryStore();
    const { sessionId, pack } = await begin(store);
    await decide(store, U1, { sessionId, eventId: "fx-usb", actionId: act(pack, "hand-in", "fx-usb"), tells: [] });
    expect(store.rows[0].openedAt).toBe(store.rows[0].decidedAt);
  });

  it("counts only real tells (inspect fields and verify checks), each once", async () => {
    const store = memoryStore();
    const { sessionId, pack } = await begin(store);
    await decide(store, U1, { sessionId, eventId: "fx-a4", actionId: act(pack, "report", "fx-a4"), tells: ["from", "verify.1", "from", "link.x", "made-up"] });
    expect(store.rows[0].tells).toBe(2);
  });

  it("rejects unknown actions, unknown events, bad bodies and other people's sessions", async () => {
    const store = memoryStore();
    const { sessionId, pack } = await begin(store);
    await expectHttp(decide(store, U1, { sessionId, eventId: "fx-a4", actionId: "report", tells: [] }), 400, "unknown_action");
    await expectHttp(decide(store, U1, { sessionId, eventId: "nope", actionId: act(pack, "report", "fx-a4"), tells: [] }), 400, "unknown_event");
    await expectHttp(decide(store, U1, { sessionId, eventId: "fx-a4" }), 400, "bad_request");
    await expectHttp(open(store, U2, { sessionId, eventId: "fx-a4" }), 404, "session_not_found");
    await expectHttp(decide(store, U2, { sessionId, eventId: "fx-a4", actionId: act(pack, "report", "fx-a4"), tells: [] }), 404, "session_not_found");
  });

  it("plays a chain: a continuing choice returns the next beat, the last beat decides the grade", async () => {
    const store = memoryStore();
    const { sessionId, pack } = await begin(store);
    const r1 = await decide(store, U1, { sessionId, eventId: "fx-courier", actionId: act(pack, "ask-id", "fx-courier"), tells: [] });
    expect(r1.nextBeat?.notification).toBe("Courier: sign here");
    expect(JSON.stringify(r1)).not.toContain("grade");
    expect(store.rows[0]).toMatchObject({ beat: 1, grade: null });
    // a retried first-beat request returns the same next beat and changes nothing
    expect(await decide(store, U1, { sessionId, eventId: "fx-courier", actionId: act(pack, "ask-id", "fx-courier"), tells: [] })).toEqual(r1);
    await decide(store, U1, { sessionId, eventId: "fx-courier", actionId: act(r1.nextBeat!, "sign-desk"), tells: [] });
    expect(store.rows[0]).toMatchObject({ beat: 1, choiceKey: "a", grade: "safe" });
  });

  it("keeps the keys chosen so far in an open chain's row; finish still reads only the grade", async () => {
    const store = memoryStore();
    const { sessionId, pack } = await begin(store);
    await decide(store, U1, { sessionId, eventId: "fx-courier", actionId: act(pack, "ask-id", "fx-courier"), tells: [] });
    expect(store.rows[0]).toMatchObject({ beat: 1, choiceKey: "b", grade: null });
  });

  it("shows an evidence row only when its condition holds, and never sends the condition", async () => {
    const content = fixturePack("finance");
    const courier = content.events.find((e) => e.eventId === "fx-courier")!.record;
    courier.beats[0].choices[0].endsChain = false; // both answers continue
    courier.beats[1].condition = "beat1 == a || beat1 == b";
    courier.beats[1].supportingData = [
      { key: "verify.1", label: "Visitor log", value: "Booked by facilities", condition: "beat1 == b" },
      { key: "verify.1.none", label: "Visitor log", value: "No booking", condition: "beat1 != b" },
      { key: "badge", label: "Badge", value: "Quick Parcel" },
    ];
    const rows = async (answer: string) => {
      const store = memoryStore({ packs: { finance: content } });
      const { sessionId, pack } = await begin(store);
      const r = await decide(store, U1, { sessionId, eventId: "fx-courier", actionId: act(pack, answer, "fx-courier"), tells: [] });
      expect(JSON.stringify(r)).not.toContain("condition");
      return (r.nextBeat!.supportingData as { value: string }[]).map((x) => x.value);
    };
    expect(await rows("ask-id")).toEqual(["Booked by facilities", "Quick Parcel"]);
    expect(await rows("let-in")).toEqual(["No booking", "Quick Parcel"]);
  });

  it("answers content_error for a condition the server cannot evaluate", async () => {
    const content = fixturePack("finance");
    content.events.find((e) => e.eventId === "fx-courier")!.record.beats[1].condition = "beat1.done(phone.hangup)";
    const store = memoryStore({ packs: { finance: content } });
    const { sessionId, pack } = await begin(store);
    await expectHttp(decide(store, U1, { sessionId, eventId: "fx-courier", actionId: act(pack, "ask-id", "fx-courier"), tells: [] }), 500, "content_error");
  });
});

describe("slot F", () => {
  async function playF(a4: "open-qr" | "report", usb: "plug" | "hand-in") {
    const store = memoryStore();
    const { sessionId, pack } = await begin(store);
    await decide(store, U1, { sessionId, eventId: "fx-a4", actionId: act(pack, a4, "fx-a4"), tells: [] });
    await decide(store, U1, { sessionId, eventId: "fx-usb", actionId: act(pack, usb, "fx-usb"), tells: [] });
    const opened = await open(store, U1, { sessionId, eventId: "fx-admin-alert" });
    return { store, sessionId, opened };
  }

  it("shows the A4 consequence after an unsafe A4 (also when D was unsafe)", async () => {
    expect((await playF("open-qr", "hand-in")).opened.beat?.notification).toBe("A4 consequence: new inbox rule");
    expect((await playF("open-qr", "plug")).opened.beat?.notification).toBe("A4 consequence: new inbox rule");
  });

  it("shows the D consequence after an unsafe D only", async () => {
    expect((await playF("report", "plug")).opened.beat?.notification).toBe("D consequence: drive E: quarantined");
  });

  it("otherwise plays the legitimate twin, scored as a legitimate event", async () => {
    const { store, sessionId, opened } = await playF("report", "hand-in");
    expect(opened.beat?.notification).toBe("Legitimate security notice");
    expect(JSON.stringify(opened)).not.toContain("twin");
    await decide(store, U1, { sessionId, eventId: "fx-admin-alert", actionId: act(opened.beat!, "ack"), tells: [] });
    const res = await finish(store, U1, { sessionId });
    expect(res.events.find((e) => e.eventId === "fx-admin-alert")).toMatchObject({ correct: true, title: "Title fx-admin-alert-twin at Acme Test" });
  });

  it("keeps the variant chosen at open even if earlier answers could change later", async () => {
    const store = memoryStore();
    const { sessionId, pack } = await begin(store);
    const opened = await open(store, U1, { sessionId, eventId: "fx-admin-alert" });
    expect(opened.beat?.notification).toBe("Legitimate security notice");
    await decide(store, U1, { sessionId, eventId: "fx-a4", actionId: act(pack, "open-qr", "fx-a4"), tells: [] });
    expect((await open(store, U1, { sessionId, eventId: "fx-admin-alert" })).beat).toEqual(opened.beat);
  });
});

describe("finish", () => {
  it("grades unanswered events timeout, scores on the server and writes results once", async () => {
    const store = memoryStore();
    const { sessionId, pack } = await begin(store);
    await open(store, U1, { sessionId, eventId: "fx-a4" });
    store.clock.t += 30_000;
    await decide(store, U1, { sessionId, eventId: "fx-a4", actionId: act(pack, "report", "fx-a4"), tells: ["from"] });
    store.clock.t += 600_000;
    const res = await finish(store, U1, { sessionId, score: 1000, events: [] });
    // a4 safe medium: 75 + 5 tell; usb timeout low: −5; courier timeout medium: −5; F twin (legit high) timeout: 0;
    // newsletter (legit low) timeout: 0. Σ = 70; Σmax = 90 + 65 + 90 + 100 + 50 = 395 → round(1000 × 70 / 395) = 177
    expect(res).toMatchObject({ score: 177, band: "Beginner", totalSeconds: 630 });
    expect(res.events.map((e) => [e.eventId, e.correct])).toEqual([
      ["fx-a4", true], ["fx-usb", false], ["fx-courier", false], ["fx-admin-alert", false], ["fx-newsletter", false],
    ]);
    expect(res.events[0]).toEqual({ eventId: "fx-a4", kind: "attack", title: "Title fx-a4 at Acme Test", correct: true, debrief: "Debrief fx-a4: acme.example" });
    // C5: the end screen lists attacks and legitimate items apart.
    expect(res.events.map((e) => e.kind)).toEqual(["attack", "attack", "attack", "legit", "legit"]);
    expect(store.writes).toHaveLength(1);
    expect(store.writes[0]).toMatchObject({ userId: U1, sessionId, score: 177, band: "Beginner" });
    expect(store.writes[0].details.events.map((e: { grade: string }) => e.grade)).toEqual(["safe", "timeout", "timeout", "timeout", "timeout"]);
    // A6: dashboards (player and org admin) read the band and per-event results from level1_results.details.
    expect(store.writes[0].details).toMatchObject({ version: 2, band: "Beginner" });
    expect(store.writes[0].details.events[0]).toMatchObject({ attackId: "fx-a4", correct: true });

    store.clock.t += 5_000;
    expect(await finish(store, U1, { sessionId })).toEqual(res);
    expect(store.writes).toHaveLength(1);
    await expectHttp(decide(store, U1, { sessionId, eventId: "fx-usb", actionId: act(pack, "hand-in", "fx-usb"), tells: [] }), 409, "session_finished");
  });

  it("scores a mid-chain event as timeout and counts module scores per place", async () => {
    const store = memoryStore();
    const { sessionId, pack } = await begin(store);
    await decide(store, U1, { sessionId, eventId: "fx-courier", actionId: act(pack, "ask-id", "fx-courier"), tells: [] });
    await decide(store, U1, { sessionId, eventId: "fx-usb", actionId: act(pack, "hand-in", "fx-usb"), tells: [] });
    const res = await finish(store, U1, { sessionId });
    expect(res.events.find((e) => e.eventId === "fx-courier")?.correct).toBe(false);
    expect(store.writes[0].modules).toEqual([
      { moduleId: "password", score: 0 }, { moduleId: "usbDrop", score: 77 }, { moduleId: "tailgating", score: 0 }, { moduleId: "data", score: 0 },
    ]);
  });

  it("rates each attack family and channel and seeds skill_state for Level 2 (L1-POLISH phase 1)", async () => {
    const store = memoryStore();
    const { sessionId, pack } = await begin(store);
    // Email attack (A4) wrong, USB attack right, courier (in person) right over both beats.
    await decide(store, U1, { sessionId, eventId: "fx-a4", actionId: act(pack, "open-qr", "fx-a4"), tells: [] });
    await decide(store, U1, { sessionId, eventId: "fx-usb", actionId: act(pack, "hand-in", "fx-usb"), tells: [] });
    const next = await decide(store, U1, { sessionId, eventId: "fx-courier", actionId: act(pack, "ask-id", "fx-courier"), tells: [] });
    await decide(store, U1, { sessionId, eventId: "fx-courier", actionId: act(next.nextBeat!, "sign-desk"), tells: [] });
    store.skills[U1] = { "fam-fx-usb": "low" }; // a Level 2 row already there is kept
    const res = await finish(store, U1, { sessionId });
    expect(res.ratings.channels).toEqual(expect.arrayContaining([
      { channel: "email", label: "Email", rating: "easy" },
      { channel: "in_person", label: "In person", rating: "hard" },
      { channel: "usb", label: "USB", rating: "hard" },
    ]));
    expect(res.ratings.families).toContainEqual({ family: "fam-fx-a4", label: "Family fx-a4", rating: "easy" });
    expect(store.skills[U1]).toMatchObject({
      "channel:email": "low", "channel:in_person": "high", "fam-fx-a4": "low", "fam-fx-courier": "high", "fam-fx-usb": "low",
    });
  });

  it("starts a new session after finishing", async () => {
    const store = memoryStore();
    const a = await begin(store);
    await finish(store, U1, { sessionId: a.sessionId });
    const b = await begin(store);
    expect(b.sessionId).not.toBe(a.sessionId);
  });
});

describe("legacy-result (v1 client, removed in C5)", () => {
  it("clamps what it cannot re-score and writes with the v1 module and badge rules", async () => {
    const store = memoryStore();
    expect(await legacyResult(store, U1, { score: 5000, status: "completed", completedAttacks: 99, failedAttacks: -3, pcSubAttackResults: [] })).toEqual({ ok: true });
    expect(store.legacy[0]).toMatchObject({ userId: U1, score: 940, unlockLevel2: true, badges: [
      "phishing_spotter", "call_screener", "deal_refuser", "access_guardian", "usb_warrior", "password_keeper", "data_protector",
    ] });
    expect(store.legacy[0].modules).toHaveLength(7);
    expect(store.legacy[0].modules.every((m) => m.score === 100)).toBe(true);
    expect(store.legacy[0].details).toMatchObject({ version: 1, legacy: true, status: "completed", completedAttacks: 7, failedAttacks: 0 });
  });

  it("a failed run unlocks nothing and earns badges only for completed modules", async () => {
    const store = memoryStore();
    await legacyResult(store, U1, { score: 470, status: "failed", completedAttacks: 2, failedAttacks: 4 });
    expect(store.legacy[0]).toMatchObject({ score: 470, unlockLevel2: false, badges: ["phishing_spotter", "call_screener"] });
    expect(store.legacy[0].modules[0]).toEqual({ moduleId: "phishing", score: 50 });
  });

  it("rejects in-progress and malformed payloads", async () => {
    const store = memoryStore();
    await expectHttp(legacyResult(store, U1, { score: 10, status: "in-progress" }), 400, "bad_request");
    await expectHttp(legacyResult(store, U1, { score: "lots", status: "completed" }), 400, "bad_request");
    expect(store.legacy).toHaveLength(0);
  });
});
