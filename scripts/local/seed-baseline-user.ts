// Seeds one org + one employee into the LOCAL Supabase stack for screenshots/E2E.
// Usage: npx tsx scripts/local/seed-baseline-user.ts
// Reads keys from `npx supabase status -o env` at run time (nothing stored). Refuses any non-local URL.
import { execSync } from "node:child_process";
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

const admin = createClient(url, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
export const BASELINE_KEY = "EMP-BASELINE1";
const email = "baseline-employee@test.invalid";

let { data: org } = await admin.from("organizations").select("id").eq("name", "Baseline Test Org").maybeSingle();
if (!org) {
  const r = await admin.from("organizations").insert({ name: "Baseline Test Org", org_key: "ORG-BASELINE1" }).select("id").single();
  if (r.error) throw r.error;
  org = r.data;
}

const { data: list } = await admin.auth.admin.listUsers();
let user = list.users.find((u) => u.email === email);
if (!user) {
  const r = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: "Baseline Employee" } });
  if (r.error) throw r.error;
  user = r.data.user!;
}
// Fresh progress on every run, so baseline screens always start from a new employee (local stack only).
for (const table of ["level1_results", "module_progress", "badges_earned", "points_ledger", "level2_results", "level2_sessions"]) {
  const r = await admin.from(table).delete().eq("user_id", user.id);
  if (r.error) throw r.error;
}
const p = await admin
  .from("profiles")
  .update({ role: "employee", org_id: org.id, access_key: BASELINE_KEY, job_role: "general", full_name: "Baseline Employee", xp: 0, level: 1 })
  .eq("id", user.id);
if (p.error) throw p.error;
console.log(`seeded ${email} key=${BASELINE_KEY} org=${org.id}`);
