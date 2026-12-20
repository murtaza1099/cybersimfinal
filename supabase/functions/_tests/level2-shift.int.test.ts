// Task D3: level2-shift on the LOCAL stack (npm run test:functions). Replaces the A4 level2-roster test: the roster
// now arrives inside the shift pack. Needs the answer keys seeded first: npx tsx scripts/bank/seed-answer-keys.ts
import { execSync } from "node:child_process";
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

type Choice = { key: string; grade: string; halfRight?: boolean };
type Scenario = { id: string; isAttack: boolean; beats: { choices: Choice[] }[]; bank: Record<string, unknown> };
type Pack = { sessionId: string; settings: Record<string, number>; org: { name: string; domain: string; people: unknown[] }; scenarios: Scenario[] };

async function makeOrg(name: string, domain: string | null): Promise<string> {
  const { data, error } = await admin.from("organizations")
    .insert({ name, domain, org_key: `ORG-${randomUUID().slice(0, 8).toUpperCase()}` }).select("id").single();
  if (error) throw error;
  orgIds.push(data.id);
  return data.id;
}
async function makeUser(tag: string, fullName: string, orgId: string, o: { role?: string; jobTitle?: string | null; jobRole?: string; level?: number } = {}) {
  const email = `d3-${tag}-${run}@test.invalid`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { role: o.role ?? "employee", org_id: orgId } });
  if (error) throw error;
  userIds.push(data.user.id);
  const up = await admin.from("profiles").update({ full_name: fullName, job_title: o.jobTitle ?? null, job_role: o.jobRole ?? null, level: o.level ?? 1 }).eq("id", data.user.id);
  if (up.error) throw up.error;
  const c = createClient(url, env.ANON_KEY, noSession);
  const s = await c.auth.signInWithPassword({ email, password });
  if (s.error) throw s.error;
  return { id: data.user.id, token: s.data.session.access_token, client: createClient(url, env.ANON_KEY, { ...noSession, global: { headers: { Authorization: `Bearer ${s.data.session.access_token}` } } }) };
}
async function call(path: string, body: unknown, token: string) {
  const res = await fetch(`${url}/functions/v1/level2-shift/${path}`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, apikey: env.ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

let player: Awaited<ReturnType<typeof makeUser>>;
let locked: Awaited<ReturnType<typeof makeUser>>;

beforeAll(async () => {
  const org = await makeOrg(`D3 Org ${run}`, "d3org.com");
  player = await makeUser("player", "Zara Malik", org, { jobRole: "Finance", level: 2 });
  const manager = await makeUser("manager", "Hannah Ortiz", org, { role: "org_admin", jobTitle: "Operations Manager" });
  await makeUser("colleague", "Tom Reid", org, { jobTitle: "Analyst" });
  locked = await makeUser("locked", "Lee Locked", org, { level: 1 });
  const m = await admin.from("profiles").update({ manager_id: manager.id }).eq("id", player.id);
  if (m.error) throw m.error;
  const p = await admin.from("organization_people").insert([{ org_id: org, slot: "ceo", display_name: "Omar Siddiqui", job_title: "Chief Executive", phone: "" }]);
  if (p.error) throw p.error;
}, 90_000);

afterAll(async () => {
  for (const id of userIds) await admin.auth.admin.deleteUser(id);
  for (const id of orgIds) await admin.from("organizations").delete().eq("id", id);
});

describe("level2-shift (local stack)", () => {
  let pack: Pack;

  it("start: today's shift with 10 scenarios, the real domain and the org roster", async () => {
    const r = await call("start", {}, player.token);
    expect(r.status).toBe(200);
    pack = r.body.pack;
    expect(r.body.shiftId).toBe(pack.sessionId);
    expect(pack.scenarios).toHaveLength(10);
    expect(pack.scenarios.filter((s) => s.isAttack)).toHaveLength(7);
    expect(pack.settings).toMatchObject({ dayIndex: 1, attackCount: 7, legitCount: 3 });
    expect(pack.org.domain).toBe("d3org.com");
    expect(pack.org.people).toEqual([
      { slot: "manager", fullName: "Hannah Ortiz", firstName: "Hannah", jobTitle: "Operations Manager" },
      { slot: "ceo", fullName: "Omar Siddiqui", firstName: "Omar", jobTitle: "Chief Executive" },
      { slot: "colleague", fullName: "Lee Locked", firstName: "Lee", jobTitle: "" },
      { slot: "colleague", fullName: "Tom Reid", firstName: "Tom", jobTitle: "Analyst" },
    ]);
    expect(JSON.stringify(pack)).not.toContain("{{");
  });

  it("a second start the same day returns the same shift", async () => {
    const r = await call("start", {}, player.token);
    expect(r.body.shiftId).toBe(pack.sessionId);
    expect(r.body.pack).toEqual(pack);
  });

  it("the player reads their shift but never the key map", async () => {
    const own = await player.client.from("level2_shifts").select("id, pack").eq("id", pack.sessionId);
    expect(own.data).toHaveLength(1);
    const km = await player.client.from("level2_shifts").select("key_map");
    expect(km.error?.code).toBe("42501");
  });

  it("result: re-graded on the server, forged grade ignored, idempotent, staircase moves once", async () => {
    const s = pack.scenarios.find((x) => x.isAttack && x.beats.length === 1)!;
    const unsafe = s.beats[0].choices.find((c) => c.grade === "unsafe" && !c.halfRight)!;
    const body = { clientAttemptId: `ca-${run}`, sessionId: pack.sessionId, scenarioId: s.id, choiceKey: unsafe.key, beat: 0, grade: "safe", correct: true };
    expect(await call("result", body, player.token)).toEqual({ status: 200, body: { ok: true } });
    expect((await call("result", body, player.token)).status).toBe(200);
    const rows = await admin.from("level2_results").select("grade, correct, shift_id").eq("user_id", player.id);
    expect(rows.data).toEqual([{ grade: "unsafe", correct: false, shift_id: pack.sessionId }]);
    const skill = await admin.from("skill_state").select("version").eq("user_id", player.id);
    expect((skill.data ?? []).length).toBeLessThanOrEqual(1);
    for (const k of skill.data ?? []) expect(k.version).toBe(1);
  });

  it("the browser cannot write a result itself", async () => {
    const w = await player.client.from("level2_results").insert({ user_id: player.id, client_attempt_id: "x", session_id: "x", save_key: "x", role_key: "finance", scenario_id: "x" });
    expect(w.error?.code).toBe("42501");
  });

  it("session-end: Correct/Wrong per scenario, recorded once", async () => {
    const body = { sessionEndId: `end-${run}`, sessionId: pack.sessionId, reason: "day-complete", durationSeconds: 300, played: 8, safe: 8 };
    const r = await call("session-end", body, player.token);
    expect(r.status).toBe(200);
    expect(r.body.scenarios).toHaveLength(10);
    expect(r.body.scenarios.filter((x: { correct: boolean | null }) => x.correct === false)).toHaveLength(1);
    await call("session-end", body, player.token);
    const rows = await admin.from("level2_sessions").select("played, safe, reason, shift_id").eq("user_id", player.id);
    expect(rows.data).toEqual([{ played: 1, safe: 0, reason: "day-complete", shift_id: pack.sessionId }]);
  });

  it("Level 2 still locked -> 403; anon key only -> 401", async () => {
    expect((await call("start", {}, locked.token)).status).toBe(403);
    expect((await call("start", {}, env.ANON_KEY)).status).toBe(401);
  });
});
