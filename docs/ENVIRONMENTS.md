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

**Schema drift (blocks local sign-in, found in P1):** production has columns and functions that no migration or
source in this repo creates: `profiles.access_key`, `organizations.org_key` (read by `key-login`, present in
`src/lib/database.types.ts`), and Edge Functions `create-org`, `create-employee` (called by `src/store/dataStore.ts`).
Until they are added from production (read-only download / schema diff), the local stack cannot log anyone in.
- Baseline screenshots use `npx tsx scripts/visual/baseline-screens.ts`; local test user: `npx tsx scripts/local/seed-baseline-user.ts` (fails until the drift above is fixed).
  Captured: `tmp/baseline/01-login.png` (1440×900, 100 %). Signed-in screens (dashboard, Level 1 intro, PC,
  phone, Level 1 end, Level 2 menu) need the local stack plus a seeded employee, so they are still pending.
