# CyberSim release report: Levels 1–2 (RELEASE-FINAL)

Written 2026-12-26 by Claude for Adil. **Status: Part 1 complete, every check PASS. STOPPED before W2.** Production has not
been written to. Branch `feat/cybersim-v2`, local only (nothing pushed).

## 1. Unity build

| Item | Value |
|---|---|
| Voice-fix commit (Unity) | `b93a57e` 2026-12-25 02:24 (+05), an amend of `97223e0` (00:18:51) |
| Build in `Builds/WebGL` | 2026-12-25 00:21–00:33, made from `97223e0` |
| Same code? | `git diff --stat 97223e0 b93a57e -- Assets Packages ProjectSettings` is **empty** (only docs, screenshots, `webgl_build.txt` differ) → build accepted |
| Copied to `public/level2` | commit `016325d` (4 build files + 6 re-synced packs, same content as web commit 6d67759) |

## 2. Local gates (all one at a time, nothing else running)

| Gate | Result |
|---|---|
| G4 Unity D3 settings | PASS (`dayIndex`, `attackCount`, `legitCount`, `ScenarioResult.beat` present) |
| G5 unity gate + bank build | PASS, no diff. Unity `b93a57e` leaves out 68 scenarios; only `unityCommit` changed (commit `933403c`) |
| G7 answer keys | PASS, **616 rows** → `tmp/release/answer-keys.sql` |
| G6 lint | PASS, 0 errors (17 warnings) |
| G6 tsc | PASS, 0 errors |
| G6 tests | PASS, 613/613 in 58 files |
| G6 build `VITE_LEVEL1_V2=true VITE_LEVEL2_SERVER_SHIFTS=true` | PASS |
| G1 Level 1 | PASS, **12/12**: 6 roles × all-safe (Advanced) and all-unsafe (Beginner), 2.2–4.2 min each, first attempt each. Built with `NODE_ENV=development` (keeps the test hook), served by `vite preview :5174` (no file watcher) |
| G1 Level 2 | PASS, **3/3** on the production build (`vite preview :5175`): General Advanced 10/10 + 10/10, General 10/10 + 10/10, IT 0/10 (unsafe day, as intended) + 10/10; 2 server shifts each |

Earlier G1 attempts that failed, with their causes (none was a game bug):
1. Dev server reloaded the game when `vercel link` changed `.env.local` (reproduced by touching the file).
2. Wi-Fi switched networks mid-run (`ERR_NETWORK_CHANGED`, Windows WLAN log).
3. and 4. Builds without the DEV-only test hook (`vite build` and `build:dev` both set `NODE_ENV=production`).

## 3. Vercel preview + Level 2 headers

Preview `dpl_DUvQkP9MTLXZaM37daqU2ibqSLY5` (cybersim-pjohrlrfi-murtaza1100.vercel.app), both flags as build env; production
untouched. `.vercelignore` (`f23741f`, committed before the deploy; `fe4f72d` adds `.superpowers/`) keeps `tmp/`, `.env*`
and build/test output out of CLI uploads. Deployment file list: 0 files under `tmp/`, 0 `.env*`; the 21 `.sql` files are
the committed migrations, rollbacks and pgTAP tests.

| File | Status | Content-Encoding | Content-Type | Body = local file |
|---|---|---|---|---|
| `/level2/Build/WebGL.data.unityweb` | 200 | br | application/octet-stream | yes (82,506,810 B) |
| `/level2/Build/WebGL.framework.js.unityweb` | 200 | br | application/javascript | yes |
| `/level2/Build/WebGL.wasm.unityweb` | 200 | br | application/wasm | yes (5,602,845 B) |
| `/level2/StreamingAssets/voice/common/idle-adrian-wells.mp3` | 200 | — | audio/mpeg | yes |
| `/level2/Build/WebGL.loader.js` | 200 | — | application/javascript | — |

Fixed by `d7233d3` (`vercel.json` headers for the three `.unityweb` files). Link: `.vercel/repo.json` (project cybersim),
accepted by Adil; there is no `.vercel/project.json` (the watcher's "Vercel link OPEN" row checks for that file only).

## 4. Production, read-only (run `tmp/release/20261226-010641/`, `-ProdOnly`)

| Check | Result |
|---|---|
| R1 functions | `create-employee`, `create-org`, `key-login`, `provision-employee`, all version 4 (July 2026). `level1-session`, `level2-shift` do not exist yet |
| R2 migration history | **Case D**: exactly the 7 known versions `20260701062021, 20260701062536, 20260702094715, 20260702181539, 20260702182000, 20260702182033, 20261129124421`; local 0001–0010 not recorded |
| R2c schema vs 0005 | **0** statements differ (public + private schema and `auth.users` triggers) |
| R3 `auth.users` triggers | exactly `on_auth_user_created … EXECUTE FUNCTION handle_new_user()` |
| R4 secrets (names) | `SUPABASE_ANON_KEY, SUPABASE_DB_URL, SUPABASE_JWKS, SUPABASE_PUBLISHABLE_KEYS, SUPABASE_SECRET_KEYS, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL`; no `KEY_LOGIN_HASH_SECRET` |
| R5 client IP | PASS 2026-12-21 (hosted gateway drops spoofed headers; `clientIp()` correct) |
| Live front end | Vercel production `dpl_3Q53F9o3ipXCUQxGhtfz5ra7pF8D` (main `0dc91e6`, 2026-11-30), domain cybersim.prropapanda.com |

## 5. W1 backup

`tmp/release/20261226-010641/prod-backup-20261226-010641.sql`: **256,747 bytes (251 KB)**, schemas public, private, auth,
supabase_migrations. It was restored into a throwaway local database (`release_restore_check`, dropped afterwards), and
the counts are equal in all 15 tables. A CLI re-count at report time also matched (0 differences).

| Table | Production | Restored copy |
|---|---|---|
| auth.identities | 9 | 9 |
| auth.users | 9 | 9 |
| public.attack_modules | 7 | 7 |
| public.badges | 7 | 7 |
| public.badges_earned | 12 | 12 |
| public.events | 77 | 77 |
| public.level1_results | 11 | 11 |
| public.level2_results | 2 | 2 |
| public.level2_sessions | 1 | 1 |
| public.module_progress | 21 | 21 |
| public.organizations | 4 | 4 |
| public.points_ledger | 68 | 68 |
| public.profiles | 9 | 9 |
| public.sa_credentials | 0 | 0 |
| supabase_migrations.schema_migrations | 7 | 7 |

Undo file for W2: `tmp/release/20261226-010641/undo-history-repair.sql` puts back the 7 history rows exactly (name and
statements included). It refuses unless the history is exactly 0001–0005, as tested locally. Keep a copy of the backup off the laptop.

## 6. KEY_LOGIN_HASH_SECRET

Not required: `key-login` falls back to the service-role key. It is only used to hash IPs and keys in `login_attempts`
(new in 0007, so no existing hashes change). **Decision (Adil): yes.** In W5 it is generated and set in one command;
the value is never printed or saved.

## 7. Remaining steps (Part 2: only after Adil's "go", one step at a time, result shown after each)

`REF=kjcsopsddlbnuzdvewnb`. Commands run from the repo root. "You" = Adil runs it in his own terminal, because it needs the DB
password (via `scripts/release/prod-sql.ps1`, which asks for it like the watcher, shows the file, and runs it only after
you type `yes`). Everything else runs via the Supabase/Vercel CLI login, without the password. Hosted writes need `--yes`
(CLI rule for non-interactive runs; Adil's W2 instruction).

| Step | Command | Pass when | Undo |
|---|---|---|---|
| **W2a** history: the 7 → reverted | `npx supabase migration repair 20260701062021 20260701062536 20260702094715 20260702181539 20260702182000 20260702182033 20261129124421 --status reverted --remote=$REF --yes` | exit 0 | You: `powershell -NoExit -File scripts\release\prod-sql.ps1 -File tmp\release\20261226-010641\undo-history-repair.sql` (after W2b; restores the 7 rows, removes 0001–0005) |
| **W2b** history: 0001–0005 → applied | `npx supabase migration repair 0001 0002 0003 0004 0005 --status applied --remote=$REF --yes` | `npx supabase migration list --remote=$REF`: 0001–0005 remote, 0006–0010 local only, none of the 7 | same undo file |
| **W2c** dry run | `npx supabase db push --remote=$REF --skip-vault --dry-run` | lists **exactly** 0006, 0007, 0008, 0009, 0010. Anything else → undo W2, stop | — |
| **W3** migrations | `npx supabase db push --remote=$REF --skip-vault --yes` | `migration list` shows 0001–0010 remote; `npx supabase db query --remote=$REF --read-only -o json -f tmp/release/row-counts.sql` → the 15 counts equal the table above; triggers `on_auth_user_app_metadata`, `on_auth_user_created`; `has_table_privilege('authenticated','public.level1_results','insert')` = false | Undo W5 first. Then you, in this order: `prod-sql.ps1 -File supabase\rollback\0010_down.sql`, then `0009_down`, `0008_down`, `0007_down`, `0006_down` (read each WARNING line); then `npx supabase migration repair 0006 0007 0008 0009 0010 --status reverted --remote=$REF --yes` |
| **W4** answer keys | You: `powershell -NoExit -File scripts\release\prod-sql.ps1 -File tmp\release\answer-keys.sql` | ends `COMMIT`, `OK: psql exit 0` (file aborts unless 616); `db query --read-only "select count(*) from public.attack_answer_keys"` = 616 | none needed (read only by the new functions; W3's rollback removes the table) |
| **W5a** secret | `npx supabase secrets set KEY_LOGIN_HASH_SECRET="$(openssl rand -hex 32)" --remote=$REF --yes` (value generated inline, never printed) | `secrets list` shows the name | `npx supabase secrets unset KEY_LOGIN_HASH_SECRET --remote=$REF --yes` |
| **W5b** functions | `npx supabase functions deploy key-login create-org create-employee provision-employee level1-session level2-shift --remote=$REF --yes` | each "Deployed"; `functions list` shows new versions; `level2-shift` bundles 3.4 MB of packs (hosted bundling untested: if it fails, roll back W5 only) | `npx supabase functions delete level1-session --remote=$REF --yes`, same for `level2-shift`; redeploy old sources on a scratch branch: `key-login` from `61675b3`, `create-org` + `create-employee` from `de31973`, `provision-employee` from `70581a3` (closest to hosted v4 of 2026-07-01), each `npx supabase functions deploy <fn> --remote=$REF --yes`. Old functions + 0006 do not mix: undo W3 too |
| **F1** flags in Vercel Production | `printf true \| npx vercel env add VITE_LEVEL1_V2 production` and `printf true \| npx vercel env add VITE_LEVEL2_SERVER_SHIFTS production` (before the push: Vercel builds `main` for production automatically) | `npx vercel env ls` shows both for Production | `npx vercel env rm VITE_LEVEL1_V2 production --yes`, same for the other |
| **F2** merge + push | `git fetch origin && git checkout main && git merge --ff-only origin/main && git merge --ff-only feat/cybersim-v2 && git push origin main feat/cybersim-v2` (fast-forward: origin/main is an ancestor) | push OK; Vercel production deployment from the new `main` head is READY; report its URL + id | `npx vercel rollback dpl_3Q53F9o3ipXCUQxGhtfz5ra7pF8D --yes` (old site back at once); git history stays |
| **F3** live headers | `vercel curl` / `curl` on cybersim.prropapanda.com for the 4 files of §3 | same headers as §3 | F2 undo |
| **S1** smoke org | You, in the live admin panel: org **"ZZ Smoke Test"** + 1 employee; give Claude only the employee key | — | S3 |
| **S2** smoke run | `SMOKE_KEY=EMP-… npx tsx scripts/release/smoke-live.ts --prod` (key in an environment variable, never in a file) | `SMOKE PASS`: all 8 checks (§7a) | S3 |
| **S3** smoke cleanup | Claude shows the org, user and result IDs and the generated `tmp/release/smoke-cleanup-<run>.sql`; after your "yes", you: `powershell -NoExit -File scripts\release\prod-sql.ps1 -File tmp\release\smoke-cleanup-<run>.sql` | `DELETE 2`, `DELETE 1`, `COMMIT`, `OK`; row counts back to §5 (plus any real activity) | — (it only deletes the smoke org) |

### 7a. Smoke test (`scripts/release/smoke-live.ts`, commit `c1e7529`)

The only credential is the employee key: no admin password and no service-role key. It signs in like the browser
(`key-login` → `verifyOtp`; the public key is read from the live site's own bundle) and checks the employee is in
"ZZ Smoke Test" (otherwise it stops before playing). It plays one Level 1 session with safe answers (picked from the
repo's bank; the server grades for itself), then one Level 2 day, through `level1-session` and `level2-shift`. The 8
checks run read-only through `supabase db query`:
- Level 1 session finished
- `level1_results` row with the finish score
- `points_ledger` row equal to the score
- `module_progress` rows
- Level 2 unlocked
- `level2_shifts` row
- one `level2_results` row per beat answered
- `level2_sessions` row

Then it prints every ID and writes the cleanup SQL, which it does not run. That SQL refuses unless the org is named
"ZZ Smoke Test" and has exactly the listed users. It deletes those users (the cascade removes all their rows) and the
org, and checks nothing is left.

**Rehearsed locally 3 times**, with the org and employee created the admin panel's way (`create-org` → ORG key →
`key-login` → `create-employee`):
- Level 1: score 841, Advanced, 6/6 correct.
- Level 2: 10/10 correct; 13–15 result rows, one per beat.
- All 8 checks PASS (the first run failed only on my own check, which expected one row per scenario; fixed).
- Cleanup through `prod-sql.ps1 -Local`: `DELETE 2`, `DELETE 1`, `COMMIT`, nothing left.

## 7b. Order and downtime window (pick the time from this)

| Phase | Steps | Effect on players | Expected time |
|---|---|---|---|
| Before the window | W2a, W2b, W2c (history only, no schema change) | none | ~5 min |
| **Window starts: W3** | W3 migrations → W3 checks → W4 answer keys (you) → W5a secret → W5b 6 functions → F1 Vercel flags → F2 merge, push, Vercel production build | **The old site runs against the new schema:** players can still sign in, but Level 1 and Level 2 results **do not save**. New employees created in the admin panel get **no org**. | W3 ~2 min, W4 ~3 min, W5 ~5–8 min (6 function deploys), F1 ~1 min, F2 ~5–8 min (push + Vercel build) → **~15–25 min; plan 30** |
| **Window ends: F2 READY** | new site live with both flags | normal | — |
| After | F3 header check, S1–S3 smoke test + cleanup | none (smoke uses its own org) | ~15 min, plus your admin-panel step |

Pick a time when nobody plays or creates employees. W3 → F2 run back to back; each step's result is shown before the next.
If any step fails inside the window: undo per §7 newest-first, and roll back Vercel to `dpl_3Q53F9o3ipXCUQxGhtfz5ra7pF8D`
so the old site stays as it is now.

**Any failure:** run that step's undo (newest step first). Vercel → `npx vercel rollback dpl_3Q53F9o3ipXCUQxGhtfz5ra7pF8D --yes`.
DB → the undo column; last resort, restore the W1 backup into a new project (decision Adil/Murtaza). Keep the old site live, stop, report.

## 8. Not verified / open

1. `migration repair --status reverted` on versions that have no local file (W2a): CLI 3.5 `--help` read only. If the CLI refuses, it has changed nothing → stop.
2. Hosted bundling of `level1-session` / `level2-shift` (W5b).
3. Smoke script: rehearsed on the local stack only. On live, two things are untested until S2: that the new functions accept the site's publishable key as the bundle sends it, and that `postgres` can delete from `auth.users` through the pooler in S3 (it can locally).
4. `supabase db query -f` cannot run multi-statement files (it uses one prepared statement), hence `prod-sql.ps1`. Tested locally only.

## 9. Post-release cleanup

- Revoke **Protection Bypass for Automation** on Vercel project cybersim (created 2026-12-26 00:47 by `vercel curl`; Settings → Deployment Protection).
- Optional: delete preview `dpl_DUvQkP9MTLXZaM37daqU2ibqSLY5`.
- Copy `tmp/release/20261226-010641/prod-backup-*.sql` off the laptop, then remove old backups from `tmp/release/`.
- Remove `tmp/g1-dev-dist`, `tmp/g1-dev-dist2`, `tmp/g1-prod-dist`, `tmp/release/smoke-cleanup-*.sql` (local rehearsals, already run).
- Update the Supabase CLI (3.5 → 3.8) after the release, not during it.
