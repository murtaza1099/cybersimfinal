# CyberSim web — rules for Claude Code

Spec: docs/superpowers/specs/2026-12-09-cybersim-levels-1-2-attack-bank-design.md
Plan: docs/superpowers/plans/2026-12-09-cybersim-levels-1-2.md — one task at a time, in the plan's dependency order.
Also read when relevant: docs/WORLD_BIBLE.md, docs/LEVEL1_BLUEPRINT.md, docs/PC_SPEC.md, content/attack-bank/attack.schema.json, docs/backlog.md, docs/ENVIRONMENTS.md.

## Stack facts (verified 2026-12-09)
React 18 + Vite 5 + TS 5.8, Zustand 5, three r160 / @react-three/fiber 8, Vitest 3 (jsdom, setup src/test/setup.ts), Playwright 1.57 via lovable-agent-playwright-config, zod 3, Supabase (migrations in supabase/migrations, Edge Functions in supabase/functions on Deno). `key-login` must be in supabase/functions after Task P1. Level 2 build is served from public/level2.

## Loop for every task (never skip a step)
1. Read the task, its Interfaces block, Global Constraints and Review Focus.
2. Bugs: reproduce first with a failing test or a Playwright script (superpowers:systematic-debugging).
3. Write the failing tests the task names. Run them; confirm they fail for the right reason.
4. Implement the smallest change that passes. No unrelated refactors, no renames the plan did not ask for.
5. Run all: npm test · npm run lint · npx tsc --noEmit -p tsconfig.app.json · npm run build · (DB) npm run test:db · (UI) npx playwright test <spec>.
6. UI tasks: screenshots at 1366x768, 1440x900, 1920x1080 and 100/125/150 % into tmp/visual/<task-id>/ — open and look at them.
7. Commit with the task's message; tick the task's checkboxes in the plan in the same commit.
8. Report (≤ 15 lines): files changed · each command + result · what you could not verify.
Never write "done", "fixed" or "verified" for a step you did not run. A failing check sends you back to step 4. After two failed attempts, stop and follow superpowers:systematic-debugging.

## Hard rules
- Never run migrations, seeds or deploys against production. Use the test project / local Supabase in docs/ENVIRONMENTS.md. Production only in Task E1 Step 4, with the user watching.
- The browser never decides a grade or a score. Scoring lives in supabase/functions/_shared/scoring.ts and runs only in Edge Functions. Client never writes points_ledger, level1_results, module_progress, badges_earned, level2_results, level2_sessions.
- During play: elapsed timer (mm:ss) and in-world clock only. No score, points, XP, "+N pts", THREAT, INVESTIGATE or attack names before a decision.
- All player-facing text comes from server-resolved packs; tests fail on "{{", "TechCorp" or device time on screen.
- Keep Level 1's look and feel (CyberTheme, fonts, scene, camera). Improve realism; do not restyle the game.
- Level 1 v2 work stays behind VITE_LEVEL1_V2 until Task E1 passes; v1 must keep working.
- Never put the service-role key in client code or any VITE_ variable. Never commit .env files.
- Do not edit content/attack-bank/attacks/*.json by hand except to apply validator fixes the user approved; content comes from the Claude Project.
