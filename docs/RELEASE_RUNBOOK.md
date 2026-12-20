# Release runbook: Levels 1–2 to production (plan Task E1 Step 4)

Written 2026-12-14 (prep for E1, nothing here has been run against production). Rules: `CLAUDE.md` hard rules,
`docs/ENVIRONMENTS.md`. Production = project ref `kjcsopsddlbnuzdvewnb`.

**Release decision (Murtaza, 2026-12-14): one release, no partial release.** Production is touched only when all of
these hold: Unity's D3 part is done; a fresh Unity WebGL build from Unity `feat/level2-v2` is in `public/level2/`;
server shifts are on (`VITE_LEVEL2_SERVER_SHIFTS=true`, with `VITE_LEVEL1_V2=true`); the role playthroughs pass
(gate G1–G7 all PASS). Until then no step below marked PROD is run, the read-only R-steps included.

**How to use it.** Every step marked **PROD** touches production. Each one is approved by Murtaza on its own, with
Murtaza watching, in the order below; Claude runs one step, shows its output, and waits. A step whose check fails
stops the release: go to **Rollback** for the steps already done. Steps marked **LOCAL** touch nothing remote.

Never: `supabase link` (it writes `supabase/.temp/linked-project.json`; every command below passes
`--remote=$PROD_REF` instead), `db reset --remote`, `--include-seed`, `--prune`, `--yes`. Nothing in `.env*` points
at production; secrets are typed into the terminal, never written to a file.

```bash
PROD_REF=kjcsopsddlbnuzdvewnb          # set in the terminal for the session
# PROD_DB_URL: Dashboard → Connect → Session pooler URI (with the password). Typed in the terminal only, never saved.
PSQL="docker exec -i supabase_db_cybersimfinal-1 psql -X -v ON_ERROR_STOP=1"   # the local container's psql client
```

**Script (2026-12-20).** `scripts/release/wait-and-release.ps1` waits for a new Unity build, runs G1 (Level 2), G4-G7,
then R1-R4 and the W1 backup with a restore test into a throwaway local database, writes `docs/release/RELEASE-REPORT.md`
and stops. It contains no production write; W2 onwards stays step by step below, on Adil's go. It continues only in
migration case A. G1 runs: `bash scripts/release/run-g1.sh l1|l2`.

G3 command: `DENO_NO_PACKAGE_JSON=1 deno check --no-config supabase/functions/*/index.ts` (without the variable Deno
resolves from the repo's Node `package.json` and fails before checking anything).

## 0. Gate before any PROD step (all LOCAL)

| # | Check | Status |
|---|---|---|
| G1 | E1 Steps 1–2: role playthroughs, Level 2 two days, 9 viewport projects, fps | **PASS 2026-12-20.** Level 1: 6 roles x all-safe (850) / all-unsafe (0), every voice line OK. Level 2: General and IT x 2 server days on Unity build 19 Dec: real login, Unity boot, pack accepted 10/10, results stored. The 3D day itself is not clicked through in the browser (Unity's harness is Editor-only) |
| G2 | E1 Step 3: rollback rehearsal 0006–0010: `bash scripts/local/rollback-rehearsal.sh`, then `npm run test:db` and `npm run test:functions -- <file>` one file at a time | **PASS 2026-12-18**: down = 0005, up = 0010, pgTAP 139/139, functions 5 + 7 + 4 |
| G3 | Deno type-check of every function: install Deno 2 (needs your OK: installs software), then `deno check supabase/functions/*/index.ts` | **PASS 2026-12-18**: Deno 2.9.9, 6 of 6 functions |
| G4 | Unity D3 part done (`PackSettings.dayIndex/attackCount/legitCount`, `ScenarioResult.beat`) and a fresh Unity WebGL build from Unity `feat/level2-v2` (D3 + D4) copied into `public/level2/`; then G5 again and the D3/E1 tests | **PASS 2026-12-20**: Unity D3 settings present, build of 2026-12-19 in `public/level2/` |
| G5 | `npm run bank:unity-gate` (with `UNITY_PROJECT_PATH`) then `npm run bank:build`: no diff | **PASS 2026-12-20** at Unity `8186da0` (68 left out; 18 proposed CAPTCHA records reported, never served) |
| G6 | `npm test`, `npm run lint`, `npx tsc --noEmit -p tsconfig.app.json`, `npm run build` | **PASS 2026-12-20**: 567 tests, lint 0 errors, tsc 0, build with both release flags |
| G7 | Answer-key file: `npx tsx scripts/bank/answer-keys-sql.ts tmp/release/answer-keys.sql` → "616 rows" | PASS (616 since l1-reset: 581 bank rows + 35 for Level 1's six attacks; without those Level 1 fails with `answer_key_missing`) |

All of G1–G7 must be PASS before R1. There is no release with `VITE_LEVEL2_SERVER_SHIFTS=false` (that path stores no
Level 2 results after 0006, D3 ruling): if G4 is not ready, the release waits.

## R. Checks on production before any write (PROD; one approval each; all read-only except R5)

| # | Command | Expect / decide |
|---|---|---|
| R1 | `npx supabase functions list --remote=$PROD_REF` | Note which of `key-login, create-org, create-employee, provision-employee, level1-session, level2-shift` exist and their versions (rollback needs them). |
| R2a | Migration history, CLI view: `npx supabase migration list --remote=$PROD_REF` | Note the Remote column next to Local 0001–0010. |
| R2b | Migration history, table view: `$PSQL "$PROD_DB_URL" -At -c "select to_regclass('supabase_migrations.schema_migrations')"`; if not empty: `$PSQL "$PROD_DB_URL" -At -c "select version, coalesce(name,'') from supabase_migrations.schema_migrations order by version"` | Save both outputs to `tmp/release/prod-migrations.txt`. Then pick the case in **Migration history cases** below. |
| R2c | Schema now vs. our 0005 schema (no writes): run `bash scripts/local/rollback-rehearsal.sh` first (makes `tmp/rehearsal/A-0005.sql`), then `docker exec supabase_db_cybersimfinal-1 pg_dump "$PROD_DB_URL" --schema-only --no-owner --schema=public --schema=private \| grep -v '^--' \| grep -v '^SET ' \| grep -Ev '^\\(un)?restrict ' \| grep -v '^SELECT pg_catalog.set_config' \| sed '/^$/d' > tmp/release/prod-schema-now.sql` (the rehearsal script's filter) and `diff -u tmp/rehearsal/A-0005.sql tmp/release/prod-schema-now.sql > tmp/release/prod-vs-0005.diff` | Read every diff line with Murtaza. Expected: none, or only platform noise (extension/default-privilege lines the local stack adds). Any table, column, constraint, index, policy, function, trigger or grant difference: stop; production is not at 0005 and needs its own migration before 0006. |
| R3 | `$PSQL "$PROD_DB_URL" -At -c "select tgname, pg_get_triggerdef(oid) from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal order by 1"` | Exactly `on_auth_user_created … EXECUTE FUNCTION handle_new_user()` (as 0001). Anything else on `auth.users`: stop and compare with 0006 before migrating. |
| R4 | `npx supabase secrets list --remote=$PROD_REF` | Names only. Note whether `KEY_LOGIN_HASH_SECRET` exists. |
| R5 | Gateway client-IP header (deploys a throwaway function, then deletes it): `mkdir -p supabase/functions/echo-headers && cp scripts/release/echo-headers.ts supabase/functions/echo-headers/index.ts && npx supabase functions deploy echo-headers --remote=$PROD_REF`; then from two networks (office + phone hotspot) `curl -s https://$PROD_REF.supabase.co/functions/v1/echo-headers -H "Authorization: Bearer <anon key>"` and once with `-H "x-real-ip: 1.2.3.4" -H "x-forwarded-for: 1.2.3.4"`; then `npx supabase functions delete echo-headers --remote=$PROD_REF` and `rm supabase/functions/echo-headers/index.ts && rmdir supabase/functions/echo-headers` | `x-real-ip` = your public IP on both networks and **not** `1.2.3.4` when spoofed. Otherwise fix `clientIp` in `supabase/functions/key-login/limits.ts` (with a test) before W6. |

### Migration history cases (decided from R2a–R2c, before W2)

| Case | What R2 shows | Then |
|---|---|---|
| A | No history table, or it is empty; R2c = 0005 schema | W2: mark **0001–0005 applied** (history only, no SQL runs): `npx supabase migration repair 0001 0002 0003 0004 0005 --status applied --remote=$PROD_REF`. W3 must then list exactly 0006–0010. |
| B | 0001–0005 recorded with our names; R2c = 0005 schema | No W2. W3 must list exactly 0006–0010. |
| C | 0001–0004 recorded, 0005 not; R2c = 0005 schema | W2: `npx supabase migration repair 0005 --status applied --remote=$PROD_REF`. (Pushing 0005 instead is also safe: it is idempotent and a no-op on a 0005 schema; marking keeps the window to 0006–0010.) |
| D | Versions that are not ours (e.g. dashboard timestamps), or names that differ | Stop. `db push` would refuse or mis-order; decide with Murtaza (never `--include-all`, never `repair --status reverted` on them without a decision). |
| E | Any of 0006–0010 recorded, or R2c ≠ 0005 schema | Stop: someone changed production; compare before anything else. |

`migration repair` writes only `supabase_migrations.schema_migrations` (it creates that table if missing). Undo:
`npx supabase migration repair <versions> --status reverted --remote=$PROD_REF`.

## W. Release window (PROD, writes). Quiet hour; nobody creates employees or plays between W4 and W6

Between W4 (0006 applied) and W6/F2, the live site still runs the old code: its browser writes of results fail, and
the old `create-employee` puts role/org in `user_metadata`, which 0006 no longer reads (new users would get no org).
Keep W4 → W6 → F2 back to back.

| # | Command | Check |
|---|---|---|
| W1 | Backup: `npx supabase db dump --remote=$PROD_REF -f tmp/release/backup/prod-schema.sql`; `npx supabase db dump --remote=$PROD_REF --data-only -f tmp/release/backup/prod-data.sql`; `$PSQL "$PROD_DB_URL" -At -c "select tgname, pg_get_triggerdef(oid) from pg_trigger where tgrelid='auth.users'::regclass and not tgisinternal" > tmp/release/backup/prod-auth-triggers.txt` | Files non-empty; data file has `COPY public.profiles` and `COPY public.level1_results`. `tmp/` is gitignored; keep a copy off the laptop. |
| W2 | Only per **Migration history cases** (A or C): the `migration repair … --status applied` command given there | `migration list --remote=$PROD_REF` shows 0001–0005 remote, 0006–0010 local only. |
| W3 | `npx supabase db push --remote=$PROD_REF --skip-vault --dry-run` | Lists exactly 0006, 0007, 0008, 0009, 0010. Anything else: stop. |
| W4 | `npx supabase db push --remote=$PROD_REF --skip-vault` | Applies 0006–0010. Then `migration list` shows 0001–0010 remote. |
| W5 | `npx supabase secrets set KEY_LOGIN_HASH_SECRET=<32+ random chars, typed here> --remote=$PROD_REF` (skip if R4 shows it; optional: it defaults to the service-role key) | `secrets list` shows the name. |
| W6 | `npx supabase functions deploy key-login create-org create-employee provision-employee level1-session level2-shift --remote=$PROD_REF` | Each prints "Deployed". `level2-shift` bundles the 3.4 MB `_shared/level2-packs.json` (hosted bundling unverified: if it fails, stop and roll back W6 only, Level 2 stays off). `functions list` shows new versions. |
| W7 | Answer keys: `$PSQL "$PROD_DB_URL" -f - < tmp/release/answer-keys.sql` | Ends with `COMMIT`; the file aborts itself unless 616 rows. |
| W8 | Checks: `$PSQL "$PROD_DB_URL" -At -c "select count(*) from public.attack_answer_keys"` → 616; `… -c "select tgname from pg_trigger where tgrelid='auth.users'::regclass and not tgisinternal order by 1"` → `on_auth_user_app_metadata`, `on_auth_user_created`; `… -c "select has_table_privilege('authenticated','public.level1_results','insert')"` → `f` | All as stated. |

## F. Front end (Vercel; PROD for players)

| # | Step | Check |
|---|---|---|
| F1 | Push the branch for a preview: `git push -u origin feat/cybersim-v2`; on the preview set `VITE_LEVEL1_V2=true` and `VITE_LEVEL2_SERVER_SHIFTS=true` (both required; G4 done) in Vercel → Settings → Environment Variables → Preview, and redeploy | The preview talks to production Supabase (the only hosted project). Click through as 2 roles (e.g. finance + software-engineer): key login, Level 1 v2 to the end screen (score only at the end), Level 2 shift of 8, result rows in `level2_results`, dashboard. No console errors. |
| F2 | Merge to `main` (PR, after the preview pass); production env: same two flags | Vercel production deploy green; repeat the two-role click-through on production. |

## Rollback (newest step first; each is its own PROD approval)

| Undo | Command |
|---|---|
| F2 | Vercel → Deployments → previous production deployment → "Instant Rollback"; or set both flags to `false` and redeploy (v1 Level 1, static Level 2). |
| W7 | Nothing to undo (answer keys are read only by `level1-session` / `level2-shift`). |
| W6 | Redeploy the previous sources. Pre-release `key-login`: `git show 61675b3:supabase/functions/key-login/index.ts`; `create-org`, `create-employee`: `git show de31973:supabase/functions/<fn>/index.ts`, each written into `supabase/functions/<fn>/index.ts` on a scratch branch, then `npx supabase functions deploy <fn> --remote=$PROD_REF`. Delete functions R1 did not list: `npx supabase functions delete <fn> --remote=$PROD_REF`. Old functions + 0006 do not mix (user_metadata): roll back W4 too. |
| W4 | Undo W6 first (the new functions put role/org in `app_metadata`, which pre-0006 `handle_new_user` does not read). Then `$PSQL "$PROD_DB_URL" -f - < supabase/rollback/0010_down.sql`, then `0009_down`, `0008_down`, `0007_down`, `0006_down` (that order), then `npx supabase migration repair 0006 0007 0008 0009 0010 --status reverted --remote=$PROD_REF`. Each down drops what its migration added (shifts, Level 1 v2 sessions, world data, login log) — read the WARNING line at the top of each file. Rehearsed locally (G2). |
| everything | Restore from W1: last resort, only with Murtaza deciding; restore schema + data into a new project rather than over the live one. |

## Still unverified (as of 2026-12-14)

1. **Production `auth` triggers** (R3): the P1 dump had no `auth` schema.
2. **Gateway client-IP header** on hosted Supabase (R5): checked on the local Kong only.
3. **Hosted bundling** of the new functions (W6): `level1-session` and `level2-shift` import JSON packs with
   `with { type: "json" }`; `level2-shift` carries 3.4 MB of packs. Only the local edge runtime has run them.
4. **Deno type-check** of the functions (G3): Vitest + the local runtime only.
5. **Migration history on production** (R2a/R2b) and that production's schema equals 0005 (R2c; so far claimed from the P1 schema diff, never
   run against a copy of production).
6. **Every deployment step above**: none has been run; Supabase CLI 3.5 flags were read from `--help` only.
7. **Unity**: no WebGL build after Unity D4; Unity's D3 part (`PackSettings`, EditMode test) not done; whether that
   build plays a server shift end to end is untested (G4).
8. **E1 Steps 1–2** (G1) and one real shift on a Vercel preview (D3 Step 2–4).
