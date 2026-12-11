// Task A5: level1-session on the LOCAL stack (npm run test:functions). The v1 bridge writes results with the
// service role; the browser itself still cannot. Until Task B4 ships Level 1 content, start answers 503.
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

async function makeOrg(name: string): Promise<string> {
  const { data, error } = await admin.from("organizations")
    .insert({ name, org_key: `ORG-${randomUUID().slice(0, 8).toUpperCase()}` }).select("id").single();
  if (error) throw error;
  orgIds.push(data.id);
  return data.id;
}

let player: { id: string; token: string };

async function call(path: string, body: unknown, token = player.token) {
  const res = await fetch(`${url}/functions/v1/level1-session/${path}`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, apikey: env.ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

beforeAll(async () => {
  const orgId = await makeOrg(`A5 Org ${run}`);
  const email = `a5-player-${run}@test.invalid`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { role: "employee", org_id: orgId } });
  if (error) throw error;
  userIds.push(data.user.id);
  const c = createClient(url, env.ANON_KEY, noSession);
  const s = await c.auth.signInWithPassword({ email, password });
  if (s.error) throw s.error;
  player = { id: data.user.id, token: s.data.session.access_token };
}, 60_000);

afterAll(async () => {
  for (const id of userIds) await admin.auth.admin.deleteUser(id);
  for (const id of orgIds) await admin.from("organizations").delete().eq("id", id);
});

describe("level1-session (local stack)", () => {
  it("refuses callers without a user token", async () => {
    expect(await call("start", {}, env.ANON_KEY)).toEqual({ status: 401, body: { error: "unauthorized" } });
  });

  it("answers 503 content_unavailable until Level 1 content is built", async () => {
    expect(await call("start", {})).toEqual({ status: 503, body: { error: "content_unavailable" } });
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
