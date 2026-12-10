# Plan verification report (9 Dec 2026, rev 2)

What I checked against the real code, what was wrong in rev 1, and what rev 2 changed. Code: WEB `cybersimfinal`
commit `0dc91e6` (GitHub and `D:\cybersimfinal-1` identical, clean); UNITY `MRBLACKCYBERSIM` branch
`feature/level2-polish` commit `ea77db7`.

## Rev 1 problems found and fixed

| # | Rev 1 assumption | Reality in the code | Rev 2 fix |
|---|---|---|---|
| 1 | Make one React PC and open it inside Level 2 now | Unity already has a full desktop (≈3,400 lines: mail, chat, browser with 11 page templates, files, calendar, work app with 5 skins) driven by an action model | Staged: Stage 1 = one PC **spec** + action model in both, parity screenshots; Stage 2 (one React PC) optional later |
| 2 | Simple bank schema converted into Unity packs | Unity beats need `actions`, `dialogue`, `page`, `records`, `contacts`, `verify`; a lossy converter would be the riskiest code | Bank format **is** Unity `PackScenario` v2 + a `bank` block. Schema tested: all 108 existing scenarios + gold example load with 0 errors |
| 3 | 88 existing attacks | 3 scenarios are copied into all 6 roles (18 records) | 73 unique (60 role + 3 universal + 10 Level 1) |
| 4 | Universal attacks go straight into role packs | Unity only plays ids starting with `<role>-` (`CyberSimPack.cs:185`) | Build emits `<role>-u-<slug>`, maps back to bank id |
| 5 | Grade "partial" | Unity grades are `safe/unsafe/overcautious` + `halfRight` | Partial = `unsafe` + `halfRight:true`, mapped on the server |
| 6 | Server composes Level 2 shift; Unity plays it | Unity composes its own shift (`ShiftComposer.cs`: max 2 email attacks, 45-min gaps, missed-family repeats) | Server sends exactly 8 and passes `settings.attackCount/legitCount/dayIndex`; Unity honours them (D3 Unity part) |
| 7 | Tokens like `{{manager.full_name}}` | No manager, org domain, time zone or key people exist in the database | New Task A4: world data + admin form + fallbacks; tokens resolved on the server |
| 8 | `tsx`, `supabase test db`, scripts tests just work | `tsx` not installed; no `supabase/config.toml` or tests; Vitest only runs `src/**` | New Task P1: tooling, Vitest include, test DB choice (local Docker or separate test project) |
| 9 | Login is in the repo | `key-login` Edge Function is deployed but not in the repo; lockout is client-only | P1 downloads it; A3 adds server rate limiting |
| 10 | A1 only changes RLS | `provision-employee` sends role/org in `user_metadata`, which the trigger trusts | A1 moves both to `app_metadata` and updates the function |
| 11 | it-14 bug = chip mapping | Chip mapping is correct; saying "I'll confirm" leads to a `wait` node, and the 60 s missed-approach timer (`CyberSimGame.cs:1421-1460`) can resolve it while the player goes to dial | D1 reproduces with the play harness and pauses the timer during verification |
| 12 | Level 1 v2 replaces v1 directly | A1 blocks the v1 client writes immediately | A5 `legacy-result` endpoint keeps v1 working; v2 behind `VITE_LEVEL1_V2` until E1 |
| 13 | No rollback story | — | Down-migrations, `pg_dump` before production, rollback rehearsal in E1 |
| 14 | Backlog items without a task | SMS "RETURN TO OFFICE" behind phone, hotspots off-screen, NPC name mismatch | Added tests to C5, C3, D1 |

## Things you should know (trade-offs, not bugs)

- **100 attacks total** means each role has 10 role attacks; 5 are used in Level 1, so Level 2 has 5 role-specific + 35
  universal per player (≈ 8 daily shifts before repeats). Grow later without design changes.
- **Level 2 packs still contain grades** (Unity plays consequences locally). Scores cannot be forged (server re-grades,
  keys re-shuffled per shift), but a determined player could read answers in dev tools.
- **Docker**: local Supabase testing needs Docker Desktop on Windows. Without it, use a separate free Supabase project
  as the test database.

## Checked and correct (no change needed)

File/line references for all defects in spec §4; Vitest/Playwright/zod versions; `resolveTrainingRole` and
`validateRoleTemplate` in `level2Contract.ts`; host bridge origin checks in `level2Host.ts`; Unity test folder
`Assets/CyberSim/Editor/Tests` (incl. `CyberSimActionTests.cs`, `CyberSimBridgeTests.cs`); `tools/check_level2_content.py --strict`;
play harness commands; WebGL build path `public/level2`.
