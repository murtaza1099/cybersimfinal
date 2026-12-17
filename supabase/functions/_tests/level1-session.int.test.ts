// Task A5: level1-session on the LOCAL stack (npm run test:functions). The v1 bridge writes results with the
// service role; the browser itself still cannot. Since Task B4 a whole finance session runs start → finish.
// Needs the answer keys seeded first: npx tsx scripts/bank/seed-answer-keys.ts
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  execSync("npx supabase status -o env", { encoding: "utf8" })
    .split(/\r?\n/)
    .map((l) => l.match(/^([A-Z_]+)="?(.*?)"?$/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map((m) => [m[1], m[2]]),
);
const url = env.API_URL;
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url ?? "")) throw new Error(`Refusing non-local URL: ${url}`);
const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, env.SERVICE_ROLE_KEY, noSession);

const run = randomUUID().slice(0, 8);
const password = `Aa1!${randomUUID()}`;
const userIds: string[] = [];
const orgIds: string[] = [];

async function makeOrg(name: string): Promise<string> {
  const { data, error } = await admin.from("organizations")
    .insert({ name, org_key: `ORG-${randomUUID().slice(0, 8).toUpperCase()}` }).select("id").single();
  if (error) throw error;
  orgIds.push(data.id);
  return data.id;
}

let player: { id: string; token: string };

async function call(path: string, body: unknown, token = player.token) {
  return callAs(path, body, token);
}

async function callAs(path: string, body: unknown, token: string) {
  const res = await fetch(`${url}/functions/v1/level1-session/${path}`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, apikey: env.ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

async function makePlayer(orgId: string, name: string): Promise<{ id: string; token: string }> {
  const email = `${name}-${run}@test.invalid`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { role: "employee", org_id: orgId } });
  if (error) throw error;
  userIds.push(data.user.id);
  const c = createClient(url, env.ANON_KEY, noSession);
  const s = await c.auth.signInWithPassword({ email, password });
  if (s.error) throw s.error;
  return { id: data.user.id, token: s.data.session.access_token };
}

let orgId: string;
beforeAll(async () => {
  orgId = await makeOrg(`A5 Org ${run}`);
  player = await makePlayer(orgId, "a5-player");
}, 60_000);

afterAll(async () => {
  for (const id of userIds) await admin.auth.admin.deleteUser(id);
  for (const id of orgIds) await admin.from("organizations").delete().eq("id", id);
});

describe("level1-session (local stack)", () => {
  it("refuses callers without a user token", async () => {
    expect(await call("start", {}, env.ANON_KEY)).toEqual({ status: 401, body: { error: "unauthorized" } });
  });

  it("plays a whole finance Level 1 session start → finish (B4 content, server grading)", async () => {
    // Content as built by B4: used here only to pick actions by their (unmapped) label, as a player would by sight.
    const content = JSON.parse(readFileSync("content/build/level1/finance.json", "utf8")) as {
      events: { eventId: string; slot: string | null; record: { beats: { actions: { id: string; label: string; choiceKey: string }[]; choices: { key: string }[] }[] } }[];
    };
    const keys = await admin.from("attack_answer_keys").select("*", { count: "exact", head: true });
    expect(keys.count, "seed answer keys first: npx tsx scripts/bank/seed-answer-keys.ts").toBeGreaterThan(500);
    const fin = await makePlayer(orgId, "b4-finance");
    const upd = await admin.from("profiles").update({ job_role: "Accounts Payable Clerk" }).eq("id", fin.id);
    expect(upd.error).toBeNull();
    const call = (path: string, body: unknown) => callAs(path, body, fin.token);

    const started = await call("start", {});
    expect(started.status).toBe(200);
    const { sessionId, pack } = started.body;
    expect(pack.role).toBe("finance");
    expect(pack.events.map((e: { eventId: string }) => e.eventId)).toEqual(content.events.map((e) => e.eventId));
    expect(JSON.stringify(pack)).not.toMatch(/\{\{|"grade"|"outcome"|"condition"/);
    expect((await call("start", {})).body.sessionId).toBe(sessionId);

    // Unsafe at A4 (finance: 'a', scan the QR code) so slot F plays its A4 consequence; otherwise the first action.
    const a4Unsafe = content.events.find((e) => e.slot === "A4")!.record.beats[0].actions.find((a) => a.choiceKey === "a")!.label;
    let fNotification = "";
    for (const e of pack.events as { eventId: string; slot: string | null; beat: { actions: { id: string; label: string }[]; notification?: string } | null }[]) {
      const opened = await call("open", { sessionId, eventId: e.eventId });
      expect(opened.status).toBe(200);
      let beat = e.beat ?? opened.body.beat;
      expect(beat, e.eventId).toBeTruthy();
      if (e.slot === "F") fNotification = beat.notification;
      for (let guard = 0; beat && guard < 5; guard++) {
        const pick = e.slot === "A4" ? beat.actions.find((a: { label: string }) => a.label === a4Unsafe) : beat.actions[0];
        const d = await call("decide", { sessionId, eventId: e.eventId, actionId: pick.id, tells: [] });
        expect(d.status, `${e.eventId}: ${JSON.stringify(d.body)}`).toBe(200);
        expect(JSON.stringify(d.body)).not.toContain('"grade"');
        beat = d.body.nextBeat;
      }
    }
    const fBeat0 = content.events.find((e) => e.slot === "F")!.record.beats[0] as unknown as { notification: string };
    expect(fNotification).toBe(fBeat0.notification.replace("{{org.name}}", `A5 Org ${run}`));

    const done = await call("finish", { sessionId });
    expect(done.status).toBe(200);
    expect(done.body.score).toBeGreaterThanOrEqual(0);
    expect(done.body.score).toBeLessThanOrEqual(1000);
    expect(["Beginner", "Developing", "Proficient", "Advanced"]).toContain(done.body.band);
    expect(done.body.events).toHaveLength(content.events.length);
    expect(done.body.events.find((x: { eventId: string }) => x.eventId === "finance-supplier-qr-remittance").correct).toBe(false);

    const row = await admin.from("level1_results").select("score, details").eq("user_id", fin.id).eq("details->>sessionId", sessionId).single();
    expect(row.error).toBeNull();
    expect(row.data!.score).toBe(done.body.score);
    expect(row.data!.details).toMatchObject({ version: 2, role: "finance", band: done.body.band });
    expect(row.data!.details.events.find((x: { eventId: string }) => x.eventId === "finance-admin-pc-alert").attackId).toBe("finance-admin-pc-alert");
    // L1-POLISH phase 1: the ratings seed skill_state (family rows + "channel:<c>" rows) for the Level 2 composer.
    const toDiff = { easy: "low", medium: "medium", hard: "high" } as const;
    const skills = await admin.from("skill_state").select("family, difficulty, version").eq("user_id", fin.id);
    expect(skills.error).toBeNull();
    const got = Object.fromEntries(skills.data!.map((r) => [r.family, r.difficulty]));
    for (const c of done.body.ratings.channels as { channel: string; rating: keyof typeof toDiff }[]) expect(got[`channel:${c.channel}`]).toBe(toDiff[c.rating]);
    for (const f of done.body.ratings.families as { family: string; rating: keyof typeof toDiff }[]) expect(got[f.family]).toBe(toDiff[f.rating]);
    expect(got["channel:email"]).toBe("low"); // the QR remittance email was answered unsafely
    console.log(`E2E finance: score ${done.body.score} (${done.body.band}), ${done.body.events.filter((x: { correct: boolean }) => x.correct).length}/${done.body.events.length} correct`);
  });

  it("world returns the player's world and the 09:00 Monday sim clock, and creates no session (Task C2)", async () => {
    const w = await makePlayer(orgId, "c2-world");
    const res = await callAs("world", {}, w.token);
    expect(res.status).toBe(200);
    expect(res.body.clock).toMatchObject({ localTime: "09:00", weekday: "Monday" });
    expect(typeof res.body.org.name).toBe("string");
    expect(JSON.stringify(res.body)).not.toMatch(/people|lookalike|phone|\{\{/);
    const { count } = await admin.from("level1_sessions").select("id", { count: "exact", head: true }).eq("user_id", w.id);
    expect(count).toBe(0);
  });

  it("legacy-result writes the v1 result, XP, modules, badges and the Level 2 unlock with the service role", async () => {
    const res = await call("legacy-result", { score: 9999, status: "completed", completedAttacks: 2, failedAttacks: 1 });
    expect(res).toEqual({ status: 200, body: { ok: true } });
    const [results, ledger, modules, badges, profile] = await Promise.all([
      admin.from("level1_results").select("score, details").eq("user_id", player.id),
      admin.from("points_ledger").select("delta").eq("user_id", player.id),
      admin.from("module_progress").select("module_id, score").eq("user_id", player.id),
      admin.from("badges_earned").select("badge_id").eq("user_id", player.id).order("badge_id"),
      admin.from("profiles").select("level").eq("id", player.id).single(),
    ]);
    expect(results.data).toEqual([{ score: 940, details: expect.objectContaining({ legacy: true, completedAttacks: 2 }) }]);
    expect(ledger.data).toEqual([{ delta: 940 }]);
    expect(modules.data).toHaveLength(7);
    expect(badges.data!.map((b) => b.badge_id)).toEqual(["call_screener", "phishing_spotter"]);
    expect(profile.data!.level).toBe(2);
  });

  it("the browser still cannot write a result directly", async () => {
    const c = createClient(url, env.ANON_KEY, { ...noSession, global: { headers: { Authorization: `Bearer ${player.token}` } } });
    const { error } = await c.from("level1_results").insert({ user_id: player.id, score: 1000 });
    expect(error).not.toBeNull();
  });
});
