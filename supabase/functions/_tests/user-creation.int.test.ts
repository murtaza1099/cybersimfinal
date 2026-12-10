// Task A1: the user-creation Edge Functions still put new users in the right org with the right role
// now that handle_new_user reads role/org from app_metadata only.
// Runs against the LOCAL Supabase stack only: `npm run test:functions` (Docker + `npx supabase start`).
import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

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
  const { data, error } = await admin
    .from("organizations")
    .insert({ name, org_key: `ORG-${randomUUID().slice(0, 8).toUpperCase()}` })
    .select("id")
    .single();
  if (error) throw error;
  orgIds.push(data.id);
  return data.id;
}

async function makeUser(email: string, app_metadata: Record<string, string>): Promise<string> {
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, app_metadata });
  if (error) throw error;
  userIds.push(data.user.id);
  return data.user.id;
}

async function tokenFor(email: string): Promise<string> {
  const c: SupabaseClient = createClient(url, env.ANON_KEY, noSession);
  const { data, error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.session.access_token;
}

async function call(fn: string, token: string, body: unknown) {
  const res = await fetch(`${url}/functions/v1/${fn}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, apikey: env.ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let parsed: any;
  try { parsed = JSON.parse(text); } catch { parsed = { raw: text }; }
  // Never echo secrets (provision-employee returns a temporary password).
  if (res.status !== 200) console.error(fn, res.status, JSON.stringify({ ...parsed, password: undefined }));
  return { status: res.status, body: parsed };
}

async function profile(id: string) {
  const { data, error } = await admin.from("profiles").select("role, org_id, access_key").eq("id", id).single();
  if (error) throw error;
  return data;
}

let orgA: string, orgB: string, orgAdminToken: string, superToken: string;

beforeAll(async () => {
  orgA = await makeOrg(`A1 Org A ${run}`);
  orgB = await makeOrg(`A1 Org B ${run}`);
  await makeUser(`a1-orgadmin-${run}@test.invalid`, { role: "org_admin", org_id: orgA });
  await makeUser(`a1-super-${run}@test.invalid`, { role: "super_admin" });
  orgAdminToken = await tokenFor(`a1-orgadmin-${run}@test.invalid`);
  superToken = await tokenFor(`a1-super-${run}@test.invalid`);
}, 60_000);

afterAll(async () => {
  for (const id of userIds) await admin.auth.admin.deleteUser(id);
  for (const id of orgIds) await admin.from("organizations").delete().eq("id", id);
});

describe("user creation after A1 (local stack)", () => {
  it("provision-employee creates an employee in the org admin's own org, even if another org is named", async () => {
    const r = await call("provision-employee", orgAdminToken, { name: "Prov One", email: `a1-prov-${run}@test.invalid`, orgId: orgB });
    expect(r.status).toBe(200);
    userIds.push(r.body.id);
    expect(await profile(r.body.id)).toMatchObject({ role: "employee", org_id: orgA });
  });

  it("provision-employee by a super admin uses the named org", async () => {
    const r = await call("provision-employee", superToken, { name: "Prov Two", email: `a1-prov2-${run}@test.invalid`, orgId: orgB });
    expect(r.status).toBe(200);
    userIds.push(r.body.id);
    expect(await profile(r.body.id)).toMatchObject({ role: "employee", org_id: orgB });
  });

  it("create-employee creates an employee with an EMP- key in the caller's org", async () => {
    const r = await call("create-employee", orgAdminToken, { full_name: "Emp Three" });
    expect(r.status).toBe(200);
    userIds.push(r.body.employee.id);
    const p = await profile(r.body.employee.id);
    expect(p).toMatchObject({ role: "employee", org_id: orgA });
    expect(p.access_key).toMatch(/^EMP-[0-9A-F]{8}$/);
  });

  it("create-org creates an org and its org admin", async () => {
    const r = await call("create-org", superToken, { name: `A1 Org C ${run}` });
    expect(r.status).toBe(200);
    orgIds.push(r.body.org.id);
    const { data } = await admin.from("profiles").select("id, role, org_id").eq("org_id", r.body.org.id);
    expect(data).toHaveLength(1);
    userIds.push(data![0].id);
    expect(data![0]).toMatchObject({ role: "org_admin", org_id: r.body.org.id });
  });
});
