// Task A4: level2-roster on the LOCAL stack (npm run test:functions). Also proves the Deno runtime loads
// _shared/world.ts with its JSON import (fallback-people.json inside supabase/functions).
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

async function makeOrg(name: string, domain: string | null): Promise<string> {
  const { data, error } = await admin.from("organizations")
    .insert({ name, domain, org_key: `ORG-${randomUUID().slice(0, 8).toUpperCase()}` }).select("id").single();
  if (error) throw error;
  orgIds.push(data.id);
  return data.id;
}
async function makeUser(tag: string, fullName: string, orgId: string, role = "employee", jobTitle: string | null = null) {
  const email = `a4-${tag}-${run}@test.invalid`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { role, org_id: orgId } });
  if (error) throw error;
  userIds.push(data.user.id);
  const up = await admin.from("profiles").update({ full_name: fullName, job_title: jobTitle }).eq("id", data.user.id);
  if (up.error) throw up.error;
  return { id: data.user.id, email };
}
async function roster(email: string | null) {
  let token = env.ANON_KEY;
  if (email) {
    const c = createClient(url, env.ANON_KEY, noSession);
    const { data, error } = await c.auth.signInWithPassword({ email, password });
    if (error) throw error;
    token = data.session.access_token;
  }
  const res = await fetch(`${url}/functions/v1/level2-roster`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, apikey: env.ANON_KEY },
  });
  return { status: res.status, body: await res.json() };
}

let player: { id: string; email: string }, other: { id: string; email: string };

beforeAll(async () => {
  const orgA = await makeOrg(`A4 Org A ${run}`, "orga.example");
  const orgB = await makeOrg(`A4 Org B ${run}`, null);
  player = await makeUser("player", "Zara Malik", orgA);
  const manager = await makeUser("manager", "Hannah Ortiz", orgA, "org_admin", "Operations Manager");
  const cfo = await makeUser("cfo", "Lena Fischer", orgA, "employee", "CFO");
  await makeUser("colleague", "Tom Reid", orgA, "employee", "Analyst");
  other = await makeUser("other", "Bea Other", orgB);
  const m = await admin.from("profiles").update({ manager_id: manager.id }).eq("id", player.id);
  if (m.error) throw m.error;
  const p = await admin.from("organization_people").insert([
    { org_id: orgA, slot: "cfo", profile_id: cfo.id, display_name: "Lena Fischer", job_title: "Chief Financial Officer", phone: "555-0102" },
    { org_id: orgA, slot: "ceo", display_name: "Omar Siddiqui", job_title: "Chief Executive", phone: "" },
  ]);
  if (p.error) throw p.error;
}, 60_000);

afterAll(async () => {
  for (const id of userIds) await admin.auth.admin.deleteUser(id);
  for (const id of orgIds) await admin.from("organizations").delete().eq("id", id);
});

describe("level2-roster (local stack)", () => {
  it("returns the player's org with real people only, in contract order", async () => {
    const r = await roster(player.email);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({
      org: {
        name: `A4 Org A ${run}`,
        domain: "orga.example",
        people: [
          { slot: "manager", fullName: "Hannah Ortiz", firstName: "Hannah", jobTitle: "Operations Manager" },
          { slot: "ceo", fullName: "Omar Siddiqui", firstName: "Omar", jobTitle: "Chief Executive" },
          { slot: "cfo", fullName: "Lena Fischer", firstName: "Lena", jobTitle: "Chief Financial Officer" },
          { slot: "colleague", fullName: "Tom Reid", firstName: "Tom", jobTitle: "Analyst" },
        ],
      },
    });
  });

  it("another org's employee sees only their own (empty) org; domain falls back to the name", async () => {
    const r = await roster(other.email);
    expect(r.status).toBe(200);
    expect(r.body.org.people).toEqual([]);
    expect(r.body.org.domain).toBe(`a4orgb${run}.example`.replace(/[^a-z0-9.]/g, ""));
  });

  it("anon key only -> 401", async () => expect((await roster(null)).status).toBe(401));
});
