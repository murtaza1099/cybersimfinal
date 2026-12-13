# Release runbook: Levels 1–2 to production (plan Task E1 Step 4)

Written 2026-12-14 (prep for E1, nothing here has been run against production). Rules: `CLAUDE.md` hard rules,
`docs/ENVIRONMENTS.md`. Production = project ref `kjcsopsddlbnuzdvewnb`.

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

## 0. Gate before any PROD step (all LOCAL)

| # | Check | Status 2026-12-14 |
|---|---|---|
| G1 | E1 Steps 1–2: role playthroughs, Level 2 two days, 9 viewport projects, fps | **not done** |
| G2 | E1 Step 3: rollback rehearsal 0006–0010: `bash scripts/local/rollback-rehearsal.sh`, then `npm run test:db` and `npm run test:functions -- <file>` one file at a time | **PASS** on the local stack (down = 0005 schema, up = 0010 schema, pgTAP 139/139, functions 7 + 5 + 4) |
| G3 | Deno type-check of every function: install Deno 2 (needs your OK: installs software), then `deno check supabase/functions/*/index.ts` | **not run** (no Deno CLI here; the local edge runtime only runs the code, it does not type-check) |
| G4 | Unity WebGL build that contains Unity D3 (`PackSettings.dayIndex/attackCount/legitCount`) and D4 (bank packs) copied into `public/level2/` | **missing**: newest build is 2026-12-01, before Unity D4 (`c670a32`); D3's Unity part is not done |
| G5 | `npm run bank:unity-gate` (with `UNITY_PROJECT_PATH`) then `npm run bank:build`: no diff | PASS at Unity `c670a32` (68 left out) |
| G6 | `npm test`, `npm run lint`, `npx tsc --noEmit -p tsconfig.app.json`, `npm run build` | PASS at the D4 commit |
| G7 | Answer-key file: `npx tsx scripts/bank/answer-keys-sql.ts tmp/release/answer-keys.sql` → "581 rows" | PASS (applied locally: same 581 rows as `seed-answer-keys.ts`) |

Without G4, Level 2 can only go live with `VITE_LEVEL2_SERVER_SHIFTS=false`: it then plays the old static packs and,
after 0006, **stores no Level 2 results** (D3 ruling). Decide that before R-steps start.

## R. Read-only checks on production (PROD, read-only; still one approval each)

| # | Command | Expect / decide |
|---|---|---|
| R1 | `npx supabase functions list --remote=$PROD_REF` | Note which of `key-login, create-org, create-employee, provision-employee, level1-session, level2-shift` exist and their versions (rollback needs them). |
| R2 | `npx supabase migration list --remote=$PROD_REF` | Remote column. If 0001–0004 are **not** recorded (production was built outside the CLI), `db push` would re-run them: do W2. If 0005+ are recorded, stop: someone migrated production. |
| R3 | `$PSQL "$PROD_DB_URL" -At -c "select tgname, pg_get_triggerdef(oid) from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal order by 1"` | Exactly `on_auth_user_created … EXECUTE FUNCTION handle_new_user()` (as 0001). Anything else on `auth.users`: stop and compare with 0006 before migrating. |
| R4 | `npx supabase secrets list --remote=$PROD_REF` | Names only. Note whether `KEY_LOGIN_HASH_SECRET` exists. |
| R5 | Gateway client-IP header (deploys a throwaway function, then deletes it): `mkdir -p supabase/functions/echo-headers && cp scripts/release/echo-headers.ts supabase/functions/echo-headers/index.ts && npx supabase functions deploy echo-headers --remote=$PROD_REF`; then from two networks (office + phone hotspot) `curl -s https://$PROD_REF.supabase.co/functions/v1/echo-headers -H "Authorization: Bearer <anon key>"` and once with `-H "x-real-ip: 1.2.3.4" -H "x-forwarded-for: 1.2.3.4"`; then `npx supabase functions delete echo-headers --remote=$PROD_REF` and `rm supabase/functions/echo-headers/index.ts && rmdir supabase/functions/echo-headers` | `x-real-ip` = your public IP on both networks and **not** `1.2.3.4` when spoofed. Otherwise fix `clientIp` in `supabase/functions/key-login/limits.ts` (with a test) before W6. |

## W. Release window (PROD, writes). Quiet hour; nobody creates employees or plays between W4 and W6

Between W4 (0006 applied) and W6/F2, the live site still runs the old code: its browser writes of results fail, and
the old `create-employee` puts role/org in `user_metadata`, which 0006 no longer reads (new users would get no org).
Keep W4 → W6 → F2 back to back.

| # | Command | Check |
|---|---|---|
| W1 | Backup: `npx supabase db dump --remote=$PROD_REF -f tmp/release/backup/prod-schema.sql`; `npx supabase db dump --remote=$PROD_REF --data-only -f tmp/release/backup/prod-data.sql`; `$PSQL "$PROD_DB_URL" -At -c "select tgname, pg_get_triggerdef(oid) from pg_trigger where tgrelid='auth.users'::regclass and not tgisinternal" > tmp/release/backup/prod-auth-triggers.txt` | Files non-empty; data file has `COPY public.profiles` and `COPY public.level1_results`. `tmp/` is gitignored; keep a copy off the laptop. |
| W2 | Only if R2 showed 0001–0004 missing: `npx supabase migration repair 0001 0002 0003 0004 --status applied --remote=$PROD_REF` | Writes only the migration-history table. `migration list` then shows 0001–0004 remote. |
| W3 | `npx supabase db push --remote=$PROD_REF --skip-vault --dry-run` | Lists exactly 0005, 0006, 0007, 0008, 0009, 0010. Anything else: stop. |
| W4 | `npx supabase db push --remote=$PROD_REF --skip-vault` | Applies 0005–0010 (0005 is a no-op on production per ENVIRONMENTS.md). Then `migration list` shows 0001–0010 remote. |
| W5 | `npx supabase secrets set KEY_LOGIN_HASH_SECRET=<32+ random chars, typed here> --remote=$PROD_REF` (skip if R4 shows it; optional: it defaults to the service-role key) | `secrets list` shows the name. |
| W6 | `npx supabase functions deploy key-login create-org create-employee provision-employee level1-session level2-shift --remote=$PROD_REF` | Each prints "Deployed". `level2-shift` bundles the 3.4 MB `_shared/level2-packs.json` (hosted bundling unverified: if it fails, stop and roll back W6 only, Level 2 stays off). `functions list` shows new versions. |
| W7 | Answer keys: `$PSQL "$PROD_DB_URL" -f - < tmp/release/answer-keys.sql` | Ends with `COMMIT`; the file aborts itself unless 581 rows. |
| W8 | Checks: `$PSQL "$PROD_DB_URL" -At -c "select count(*) from public.attack_answer_keys"` → 581; `… -c "select tgname from pg_trigger where tgrelid='auth.users'::regclass and not tgisinternal order by 1"` → `on_auth_user_app_metadata`, `on_auth_user_created`; `… -c "select has_table_privilege('authenticated','public.level1_results','insert')"` → `f` | All as stated. |

## F. Front end (Vercel; PROD for players)

| # | Step | Check |
|---|---|---|
| F1 | Push the branch for a preview: `git push -u origin feat/cybersim-v2`; on the preview set `VITE_LEVEL1_V2=true` and `VITE_LEVEL2_SERVER_SHIFTS=true` (the latter only with G4 done) in Vercel → Settings → Environment Variables → Preview, and redeploy | The preview talks to production Supabase (the only hosted project). Click through as 2 roles (e.g. finance + software-engineer): key login, Level 1 v2 to the end screen (score only at the end), Level 2 shift of 8, result rows in `level2_results`, dashboard. No console errors. |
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
5. **Migration history on production** (R2) and that 0005 is a no-op there (claimed from the P1 schema diff, never
   run against a copy of production).
6. **Every deployment step above**: none has been run; Supabase CLI 3.5 flags were read from `--help` only.
7. **Unity**: no WebGL build after Unity D4; Unity's D3 part (`PackSettings`, EditMode test) not done; whether that
   build plays a server shift end to end is untested (G4).
8. **E1 Steps 1–2** (G1) and one real shift on a Vercel preview (D3 Step 2–4).
