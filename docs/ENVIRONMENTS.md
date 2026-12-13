# Environments

Recorded in Task P1 (2026-12-10). Rules: `CLAUDE.md` → Hard rules.

## Supabase

| Name | Where | Use |
|---|---|---|
| **production (read-only for us)** | project ref `kjcsopsddlbnuzdvewnb` | Only `npx supabase functions download <fn> --project-ref kjcsopsddlbnuzdvewnb`. Never `supabase link`, `db push`, seeds, migrations or deploys here, except Task E1 Step 4 with Murtaza watching. The ref is **not** stored in `supabase/config.jsonc`. |
| **local test stack** (chosen: option a) | Docker Desktop + `npx supabase start` → API `http://localhost:54321` | All DB tests, migrations, seeds and Edge Function runs. |

- Supabase CLI is a devDependency (`supabase@^3.5.0`); always `npx supabase …`, no global install.
- CLI 3.x `supabase init` writes **`supabase/config.jsonc`** (the plan says `config.toml`; same role). The
  experimental local stack (`SUPABASE_EXPERIMENTAL_STACK=1`) was **not** enabled.
- `npm run test:db` = `supabase test db` against the local stack only. There is no remote fallback: if Docker is
  not running, DB steps stop.
- pgTAP is enabled per test file (`create extension if not exists pgtap with schema extensions;` inside the test
  transaction, see `supabase/tests/00_pgtap_smoke.test.sql`), not by a migration, so nothing test-only can ever
  reach production.
- `.env.example`: `VITE_LEVEL1_V2=false`, `SUPABASE_TEST_URL=http://localhost:54321`, `UNITY_PROJECT_PATH`.

## Unity

- Local checkout (read-only from WEB tasks): `C:\Users\Adil\.gemini\antigravity\scratch\MRBLACKCYBERSIM`,
  branch `feature/level2-polish`, commit `ea77db7` (43 uncommitted changes already present, not ours).
- Editor: `C:\Program Files\Unity\Hub\Editor\6000.6.4f1\Editor\Unity.exe`.

## Baseline (2026-12-10, WEB `main` @ `adcfbaf`, branch `feat/cybersim-v2`)

| Check | Result |
|---|---|
| `npm ci` | pass |
| `npm test` | pass: 15 files, 73 tests |
| `npm run lint` | pass: 0 errors, 11 warnings (all `react-refresh/only-export-components`: `src/components/ui/{badge,button,form,navigation-menu,sidebar,sonner,toggle}.tsx`, `Level1/components/android/AndroidContext.tsx`, `Level1/components/windows/WindowsContext.tsx`, `Level2/Level2Route.tsx`, +1) |
| `npx tsc --noEmit -p tsconfig.app.json` | pass: 0 errors |
| `npm run build` | pass (chunk-size warning only) |
| `npm run test:db` (local stack, Postgres 17) | pass: 1 file, 2 tests |
| `npx playwright test` (new plain config) | pass: 1 test (`tests/smoke.spec.ts`) |
| UNITY compile (batchmode, 6000.6.4f1) | 0 `error CS` |
| UNITY EditMode tests | 185 / 185 passed |
| UNITY `python tools/check_level2_content.py --strict` | 0 errors, 0 warnings; 6 roles × 18 scenarios |

Fixed in P1: `playwright.config.ts` used `lovable-agent-playwright-config` (never installed); it is now a plain
`@playwright/test` `defineConfig` (resolves to 1.59.1), web server on :5173 pointed at the local stack.

Local-stack notes:
- Docker Desktop was installed after this terminal started; if `docker` is not found, prefix
  `PATH="/c/Program Files/Docker/Docker/resources/bin:$PATH"`.
- `npx supabase functions download --project-ref …` writes `supabase/.temp/linked-project.json` (a link to
  production). It was deleted after the P1 download; delete it again after any future download.

## Schema drift: production vs. migrations (P1 step 5, 2026-12-11)

Method: `tmp/prod-schema.sql` (schema-only dump of production, made by the owner, gitignored) diffed against
`npx supabase db dump --local` after `db reset` with 0001–0004. Scope of the dump: `public`, `private`, extensions,
grants, publication. It does **not** contain `auth`/`storage` objects (e.g. the `auth.users` trigger that calls
`handle_new_user`), so those are unverified.

| # | Kind | Production | Migrations 0001–0004 | 0005 |
|---|---|---|---|---|
| 1 | column | `organizations.org_key text NOT NULL` (no default) + unique index `organizations_org_key_key` | missing | added (existing rows get `ORG-xxxxxxxx` first) |
| 2 | column | `profiles.access_key text` (nullable) + unique index `profiles_access_key_key` | missing | added |
| 3 | indexes | `idx_badges_earned_badge_id`, `idx_badges_module`, `idx_events_user_id`, `idx_module_progress_module_id` | missing | added |
| 4 | realtime | publication `supabase_realtime` also has `module_progress`, `profiles` | only `events`, `points_ledger` | added |
| 5 | RLS names/shape | merged policies: `attack_modules_{select,insert,update,delete}`, `badges_{select,insert,update,delete}`, `organizations_{select,insert,update,delete}`, and one `*_access` (ALL) policy on `badges_earned, events, level1_results, module_progress, points_ledger, profiles` = self OR (org_admin AND same org) OR super_admin, with `(select …)` wrappers | three policies per table: `*_self`, `*_org_admin`, `*_super` (+ `attack_modules_read/_super`, `badges_read/_super`, `organizations_employee_read/_org_admin/_super`) | renamed to production's; access unchanged |
| 6 | RLS same | `level2_results_*`, `level2_sessions_*`, `sa_credentials_no_client_access` | identical | — |
| 7 | functions | `handle_points_ledger`, `sync_profile_xp`: same SQL, different line breaks; `auth_org`, `auth_role`, `user_in_my_org`, `handle_new_user`: identical | — | not touched |
| 8 | triggers, tables, other columns, constraints, FKs, grants, types, extensions | identical | — | — |
| 9 | Edge Functions | `create-org`, `create-employee` deployed | missing | downloaded read-only into `supabase/functions/` (deployed form, types stripped) |

For **A1**: policies to replace are production's names (`profiles_access`, `level1_results_access`, `points_ledger_access`,
…), not the 0001 names. Security problems seen and left for A1: every `*_access` policy is `FOR ALL` (employees can
write their own results, points, badges, progress and any `profiles` column incl. `role`/`org_id`/`xp`);
`level2_*_self_insert`; `handle_new_user` reads `role`/`org_id` from `raw_user_meta_data`; `create-org` and
`create-employee` pass `role`/`org_id` in `user_metadata`; org_admin can delete its own organization.

`0005_baseline_drift.sql` is idempotent (`IF NOT EXISTS`, policy/publication checks in `DO` blocks; old local policy
names are dropped only if present). On production every statement is a no-op.

## Integrity lockdown (A1, `0006_integrity_lockdown.sql`)

- Clients can only read results, points, badges, progress, events and Level 2 rows; table privileges for
  insert/update/delete are revoked from `anon` and `authenticated`. Writes need the service role (Edge Functions).
- `profiles`: `profiles_select` + `profiles_update`; trigger `private.guard_profile_columns()` raises `42501` when
  anyone but a super admin (or the service role) changes a column other than `full_name`, `last_active`.
- Role and org come only from `raw_app_meta_data`. GoTrue's admin `createUser` inserts the user first and writes
  `app_metadata` in a later UPDATE, so 0006 adds `on_auth_user_app_metadata` (AFTER UPDATE OF raw_app_meta_data on
  `auth.users`) to copy role/org onto the profile. `create-org`, `create-employee`, `provision-employee` now send
  role/org in `app_metadata`; production runs the old versions until they are deployed (E1).
- **Before E1: compare production's `auth` schema triggers.** The P1 dump has no `auth` schema, so it is unverified
  that production has `on_auth_user_created` → `public.handle_new_user()` as in 0001, and nothing else on
  `auth.users`. Dump `auth` triggers (schema only, read-only) and diff against 0001 + 0006 before migrating production.
- Until A5's `legacy-result` endpoint exists, Level 1 v1 cannot save results, points, events or the level-up from
  the browser, and Level 2 cannot save results (expected by the plan).
- Rollback: `supabase/rollback/0006_down.sql` (restores the 0005 / pre-A1 production state).

## Key-login rate limit (A3, `0007_login_attempts.sql`)

- `key-login` records each failed attempt in `public.login_attempts` (HMAC of the client IP and of the submitted key,
  key type prefix, time; service role only). Offices share one public IP, so the tight limit is per key:
  - per submitted key: 5 failures within 10 min -> that key gets `429 {"error":"too_many_attempts"}` for 15 min;
  - per IP (backstop): 50 failures within 10 min -> every request from that IP gets 429 for 15 min, valid keys too.
  `Retry-After` gives the seconds left. Refused attempts are not recorded. Rows older than 1 day are pruned on each
  failure. Optional secret `KEY_LOGIN_HASH_SECRET` (defaults to the service-role key).
- **Client IP header, verified on the local stack only:** Kong overwrites `x-real-ip`, so a client-sent value is
  ignored; a client-sent `cf-connecting-ip` is passed through, so the function does not use it. Order used:
  `x-real-ip`, then the first `x-forwarded-for` entry.
- **Before E1, check on a hosted project** (with a throwaway function that echoes request headers): `x-real-ip` must be
  the caller's IP and must not be settable by the caller. If it is a proxy address, every user shares one IP bucket
  and 50 failures from anyone lock everyone out for 15 min; if the caller can set it, the per-IP backstop can be
  dodged (the per-key limit still holds). Fix `clientIp` in
  `supabase/functions/key-login/limits.ts` accordingly.
- The client (`src/store/authStore.ts`) shows "Too many attempts. Try again in 15 minutes." on 429 (not counted by its
  own 5-try lockout).
- Local stack: after editing a function, `docker restart supabase_edge_runtime_cybersimfinal-1`; the runtime kept
  serving the old code otherwise. A **new** function is only registered by `npx supabase stop && npx supabase start`
  (data is kept); the runtime container mounts only `supabase/functions`.

## Rollbacks and release (E1 prep, 2026-12-14)

- Every migration from 0006 has a written rollback: `supabase/rollback/0006_down.sql` … `0010_down.sql` (run newest
  first). `bash scripts/local/rollback-rehearsal.sh` rehearses 0006–0010 on the local stack only (schema dumps
  compared down = 0005 and up = 0010; output in `tmp/rehearsal/`); run `npm run test:db` after it.
- After the rehearsal the local DB has no answer keys: `npx tsx scripts/bank/seed-answer-keys.ts`, then
  `docker restart supabase_edge_runtime_cybersimfinal-1`.
- Production steps, each for approval, and what is still unverified: `docs/RELEASE_RUNBOOK.md`.

## Baseline screenshots (P1 step 5)

- Local test user: `npx tsx scripts/local/seed-baseline-user.ts` (org `ORG-BASELINE1`, employee `EMP-BASELINE1`;
  resets that user's progress each run). Local stack only.
- Dev server pointed at the local stack (anon key from `npx supabase status -o env`), then
  `BASELINE_KEY=EMP-BASELINE1 npx tsx scripts/visual/baseline-screens.ts http://localhost:5174`.
  Port 5173 was taken by another dev server without Supabase env, so 5174 was used.
- Chromium needs `--use-angle=d3d11` (in the script): under software GL the Level 1 scene starves the page.
- Captured at 1440×900 / 100 %: `tmp/baseline/01-login … 08-level2-menu.png` (login, dashboard, Level 1 intro,
  Level 1 scene, PC, phone, Level 1 end, Level 2 menu). PC, phone and Level 1 end are opened through the Level 1
  game store, so the end screen shows score 0; "Continue to Level 2" saved the Level 1 result (v1 client write).
- v1 behaviour visible in the baseline (not fixed here): Level 1 HUD shows `[ SCORE ] 0 / 1290 PTS` during play;
  PC taskbar and phone show device time/date (00:18, 11/12/2026); intro says "Your organisation" instead of the
  org name; dashboard shows XP. Intro typing starts only after the scene loads (~15 s); the Unity Level 2 menu
  takes 30–90 s.
