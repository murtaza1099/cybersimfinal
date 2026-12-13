# CyberSim Levels 1–2 Implementation Plan (rev 2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make CyberSim a role-based assessment (Level 1) plus a daily personal training loop (Level 2), driven by one researched bank of 100 attacks, graded only on the server, played on one Windows 11-style PC specification.

**Architecture:** The bank lives in the WEB repo as Unity `PackScenario` v2 files plus a `bank` metadata block. Build scripts turn it into Level 1 role packs, Level 2 role packs (synced into Unity and checked by Unity's strict checker) and a server answer key. Supabase Edge Functions resolve world tokens, start sessions, stamp times, grade decisions and compose daily shifts. Both PCs follow one written spec and one action vocabulary; screenshot parity reviews keep them in step.

**Tech Stack:** React 18, Vite 5, TypeScript 5.8, Zustand 5, three r160 / r3f 8, Vitest 3 (jsdom), Playwright 1.57, zod 3, Supabase (Postgres RLS, Edge Functions on Deno, pgTAP), Unity 6000.6.4f1 URP WebGL, C# EditMode tests, Python 3 tools in UNITY.

**Spec:** `docs/superpowers/specs/2026-12-09-cybersim-levels-1-2-attack-bank-design.md` (pack file `02-DESIGN-SPEC.md`)

**Repos:** WEB = `cybersimfinal` (local `D:\cybersimfinal-1`) · UNITY = `MRBLACKCYBERSIM` (`AGENTS.md` rules apply to every Unity task).

## Global Constraints

- Bank: exactly 100 attacks = 40 universal + 10 × (`general, finance, hr, it, software-engineer, exec`); ~40 legitimate twins extra; difficulty 35 low · 40 medium · 25 high; 20 chains (2–4 beats); each lever ≥ 8.
- Every attack: ≥ 2 references, ≥ 1 primary; `twinId`, `onWrong`, `onRight` resolve to bank files.
- Level 1 per role: slots A1–A5, B, C, D, E, F; universal = A1, A3, A5, D, E; role = A2, A4, B, C, F; difficulty 4 low · 4 medium · 2 high.
- Scoring: `BASE=50`; weight low 1.0 · medium 1.5 · high 2.0; value safe 1.0 · partial 0.4 · unsafe 0 · overcautious 0.3; verify +5/tell max 15 (attacks only, outcome safe or partial; never unsafe, overcautious or timeout); reckless −10 (unsafe, < 5000 ms after open, 0 tells); timeout −5 (attack = unsafe; legit = value 0); score 0–1000; bands < 400 Beginner · 400–599 Developing · 600–799 Proficient · ≥ 800 Advanced; Correct = value ≥ 1.0.
- Times are server timestamps from **open**; client clocks are never trusted.
- On screen during play: `mm:ss` elapsed timer + in-world clock only. Never score/points/XP, `+N pts`, THREAT, INVESTIGATE, attack names.
- Level 2 shift: 8 scenarios (5 attacks + 3 legit), once per calendar day in `organizations.time_zone`; ≤ 2 email attacks; staircase up after 2 correct, down after 1 wrong; start from band (Beginner/Developing → low, Proficient → medium, Advanced → high).
- Fictional senders: `example.com|org|net`, `*.test`, `*.invalid`, `{{org.domain}}`; phones 555-0100–555-0199; no real brand as sender.
- Visual: 1366×768, 1440×900, 1920×1080 × 100/125/150 %; nothing clipped/overlapping a primary button/off-screen; text ≥ 14 px; animations ≤ 250 ms; reduced motion respected.
- Performance: Level 1 ≥ 55 fps median; Level 2 WebGL ≥ 30 fps.
- Safety: DB work only on the Supabase **test** project until Task E1 passes; `pg_dump` before production migrations; Level 1 v2 behind `VITE_LEVEL1_V2` until E1 passes.
- Unity: `AGENTS.md` (no answer cards, no score on screen, append-only enums, one commit per prompt, never edit `docs/research/*.txt`).

## Review Focus

- **Reopening the PC, refreshing, or a second tab mid-level** must not replay notifications, re-buzz, double-record a decision or start a second session → C1 test, A5 idempotency test, D3 unique-per-day test.
- **A player who walks away to verify** (dials, asks a colleague) must not be auto-failed by a missed/timeout timer while the verification is in progress → D1 it-14 test.
- **A player who never answers** an event gets `timeout` at finish (attack = unsafe −5; legit = 0) → A2 + A5 tests.
- **Missing world data** (no manager, no CFO, empty `job_role`, no org domain) renders sensible fallbacks and never an unresolved `{{token}}` → A4 + C2 tests.
- **Client clock skew or forged payloads** (grade, timestamps, score) change nothing → A5 + D3 tests.

---

## Part 0 — Preflight (WEB + UNITY)

### Task P1: Environments, missing sources and tooling

**Files:**
- Create: `supabase/config.jsonc` (via `npx supabase init`; CLI 3.x writes `.jsonc`, not `.toml`), `supabase/tests/00_pgtap_smoke.test.sql`, `docs/PC_SPEC.md`, `scripts/visual/baseline-screens.ts`, `supabase/functions/key-login/index.ts` (downloaded from the deployed project), `docs/ENVIRONMENTS.md`
- Modify: `package.json` (devDependency `tsx`; scripts `bank:validate`, `bank:build`, `test:db`), `vitest.config.ts` (`include: ["src/**/*.{test,spec}.{ts,tsx}", "scripts/**/*.test.ts", "supabase/functions/**/*.test.ts"]`), `.env.example` (add `VITE_LEVEL1_V2=false`, `SUPABASE_TEST_URL`, `UNITY_PROJECT_PATH`)

- [x] **Step 1:** `supabase functions download key-login --project-ref <prod-ref>` → file exists; commit it unchanged.
- [x] **Step 2:** Choose DB test mode and record it in `docs/ENVIRONMENTS.md`: (a) Docker available → `supabase start` locally; (b) no Docker → a separate Supabase project "cybersim-test" with migrations applied by `supabase db push --db-url $SUPABASE_TEST_DB_URL`. Never point tests at production. Set `npm run test:db` to `supabase test db` (a) or `supabase test db --db-url $SUPABASE_TEST_DB_URL` (b); pgTAP must be enabled (`create extension if not exists pgtap` in a test-only migration).
- [x] **Step 3:** Run `npm ci && npm test && npm run lint && npx tsc --noEmit -p tsconfig.app.json && npm run build` → record pass/fail counts as the **baseline** in `docs/ENVIRONMENTS.md` (pre-existing failures listed, not fixed here).
- [x] **Step 4:** UNITY: compile via CyberSimCmd, run EditMode tests and `python tools/check_level2_content.py --strict` → record baseline in UNITY `docs/ENVIRONMENTS.md`.
- [x] **Step 5 (schema drift fixed by `0005_baseline_drift.sql`, see docs/ENVIRONMENTS.md):** Playwright baseline: screenshots of login, dashboard, Level 1 intro, PC, phone, Level 1 end, Level 2 menu at 1440×900/100 % into `tmp/baseline/`.
- [x] **Step 6: Commit** WEB `chore: preflight environments, key-login source, test tooling`; UNITY `chore: record baseline`.

---

## Part A — Integrity and world data (WEB)

### Task A1: Lock down RLS and role assignment

**Files:** Create `supabase/migrations/0005_integrity_lockdown.sql`, `supabase/tests/0005_integrity_lockdown.test.sql`, `supabase/rollback/0005_down.sql` (written as `0006_*`: `0005` is the P1 baseline drift migration)

**Interfaces:** Produces: employees `select` own rows in `profiles, level1_results, module_progress, badges_earned, points_ledger, events, level2_results, level2_sessions`; employees may `update` only `profiles.full_name, profiles.last_active`; all result/points writes via service role.

- [x] **Step 1: Failing pgTAP tests** (as employee JWT):
```sql
select throws_ok($$ update public.profiles set role='super_admin' where id = auth.uid() $$, '42501');
select throws_ok($$ update public.profiles set org_id = gen_random_uuid() where id = auth.uid() $$, '42501');
select throws_ok($$ update public.profiles set xp = 99999 where id = auth.uid() $$, '42501');
select throws_ok($$ insert into public.points_ledger(user_id, delta, reason) values (auth.uid(), 5000, 'x') $$, '42501');
select throws_ok($$ delete from public.points_ledger where user_id = auth.uid() $$, '42501');
select throws_ok($$ insert into public.level1_results(user_id, score) values (auth.uid(), 999) $$, '42501');
select throws_ok($$ insert into public.level2_results(user_id, client_attempt_id, session_id, save_key, role_key, scenario_id) values (auth.uid(),'a','s','k','it','it-1') $$, '42501');
select lives_ok($$ update public.profiles set last_active = now() where id = auth.uid() $$);
select is((select role from public.profiles where email = 'meta-role@test.invalid'), 'employee'::public.user_role); -- user created with raw_user_meta_data {"role":"super_admin"}
select lives_ok($$ select * from public.points_ledger where user_id = auth.uid() $$);
```
- [x] **Step 2:** `npm run test:db` → the security assertions FAIL.
- [x] **Step 3:** Migration: replace `profiles_self` with select + update policies and trigger `private.guard_profile_columns()` (raises `42501` when a non-admin changes anything except `full_name, last_active`); `handle_new_user()` reads `role` **and `org_id`** from `raw_app_meta_data` (service-role only), default `employee`, and update `supabase/functions/provision-employee/index.ts:89` (today it sends them in `user_metadata`) plus any org-admin creation path to use `app_metadata`; replace `module_progress_self, level1_results_self, badges_earned_self, points_ledger_self, events_self` with select-only; drop `level2_results_self_insert`, `level2_sessions_self_insert`. Add a test that `provision-employee` still creates an employee in the right org. Write `0005_down.sql`.
- [x] **Step 4:** `npm run test:db` → PASS; `npm test` → baseline unchanged. Note: Level 1 analytics and Level 2 storage writes will now fail until A5/D3 — keep Level 1 v1 working by routing its writes through A5's `legacy-result` endpoint (A5 Step 3).
- [x] **Step 5: Commit** `fix(db): employees cannot change role, points or results`

### Task A2: Shared scoring module

**Files:** Create `supabase/functions/_shared/scoring.ts`, `supabase/functions/_shared/scoring.test.ts`

**Interfaces:**
```ts
export type Difficulty = 'low' | 'medium' | 'high'
export type Grade = 'safe' | 'partial' | 'unsafe' | 'overcautious' | 'timeout'
export type Band = 'Beginner' | 'Developing' | 'Proficient' | 'Advanced'
export interface DecisionRecord { eventId: string; isAttack: boolean; difficulty: Difficulty; grade: Grade; openedAtMs: number; decidedAtMs: number; tellsInspected: number }
export interface EventScore { eventId: string; points: number; maxPoints: number; correct: boolean; reckless: boolean }
export function scoreEvent(d: DecisionRecord): EventScore
export function scoreSession(ds: DecisionRecord[]): { score: number; band: Band; events: EventScore[] }
export function bandFor(score: number): Band
```
- [x] **Step 1: Failing tests:**
```ts
it('high safe attack, 4 tells capped: 2.0*50+15', () => expect(scoreEvent(d({difficulty:'high',grade:'safe',tellsInspected:4})).points).toBe(115))
it('no tell bonus on legit', () => expect(scoreEvent(d({isAttack:false,grade:'safe',tellsInspected:3})).points).toBe(50))
it('reckless unsafe 4999 ms, 0 tells = -10', () => expect(scoreEvent(d({grade:'unsafe',openedAtMs:0,decidedAtMs:4999,tellsInspected:0})).points).toBe(-10))
it('unsafe at 5000 ms not reckless', () => expect(scoreEvent(d({grade:'unsafe',openedAtMs:0,decidedAtMs:5000})).reckless).toBe(false))
it('attack timeout = -5, wrong', () => expect(scoreEvent(d({grade:'timeout'}))).toMatchObject({points:-5,correct:false}))
it('legit timeout = 0, wrong', () => expect(scoreEvent(d({isAttack:false,grade:'timeout'}))).toMatchObject({points:0,correct:false}))
it('partial medium = 30, wrong', () => expect(scoreEvent(d({difficulty:'medium',grade:'partial'}))).toMatchObject({points:30,correct:false}))
it('overcautious legit = 15', () => expect(scoreEvent(d({isAttack:false,grade:'overcautious'})).points).toBe(15))
it('floor at 0', () => expect(scoreSession([d({grade:'unsafe',decidedAtMs:1})]).score).toBe(0))
it('perfect = 1000 Advanced', () => expect(scoreSession(perfect10)).toMatchObject({score:1000,band:'Advanced'}))
it('bands', () => { expect(bandFor(399)).toBe('Beginner'); expect(bandFor(400)).toBe('Developing'); expect(bandFor(600)).toBe('Proficient'); expect(bandFor(800)).toBe('Advanced') })
```
- [x] **Step 2–4:** `npx vitest run supabase/functions/_shared/scoring.test.ts` → FAIL → implement (pure, no imports) → PASS.
- [x] **Step 5: Commit** `feat(scoring): server scoring with verification and time factors`

### Task A3: Harden access-key login

**Files:** Modify `supabase/functions/key-login/index.ts`; Create `supabase/migrations/0007_login_attempts.sql` (`login_attempts(ip_hash, key_hash, key_prefix, attempted_at)`), `supabase/functions/key-login/limits.test.ts`

- [x] **Step 1: Failing tests** for an exported `isRateLimited(attempts, now)`: 5 failures for one submitted key within 10 min → that key limited for 15 min; 50 failures from one IP hash within 10 min → that IP limited for 15 min (offices share one IP); client shows "Too many attempts. Try again in 15 minutes." on 429; generic error text identical for unknown key and wrong key.
- [x] **Step 2–4:** implement the limiter in the function (service role writes `login_attempts`), deploy to the test project, `curl` 6 bad keys → 6th returns 429.
- [x] **Step 5: Commit** `fix(auth): server-side rate limit on access-key login`

### Task A4: World data model and admin form

**Files:** Create `supabase/migrations/0008_world_data.sql` (`organizations.domain text`, `organizations.time_zone text default 'Asia/Karachi'`, `organizations.locale text default 'en-GB'`, `profiles.manager_id uuid`, `profiles.department text`, `profiles.job_title text`, table `organization_people(org_id, slot, profile_id null, display_name, job_title, phone)` with `slot in ('ceo','cfo','hr_partner','it_service_desk','finance_approver','reception')`; RLS: org_admin manage own org, employees no direct access), `supabase/functions/_shared/world.ts`, `supabase/functions/_shared/world.test.ts`, `src/components/admin/WorldSettingsForm.tsx`
Modify: `src/pages/OrgAdminDashboard.tsx` (link to form), `src/store/dataStore.ts` (load/save)

**Interfaces:**
```ts
export interface WorldState { org: { name: string; domain: string; lookalikeDomain: string; officeCity: string; timeZone: string; emailSuite: 'microsoft'|'google'; chatApp: 'Teams'|'Slack'|'Google Chat' }; player: { firstName: string; displayName: string; role: Role; department: string }; people: Record<'manager'|'ceo'|'cfo'|'hr_partner'|'it_service_desk'|'finance_approver', { fullName: string; firstName: string; phone: string; emailLocal: string }>; now: { localTime: string; weekday: string; date: string; fiscalQuarter: string } }
export function buildWorld(input: WorldInput, simStart: Date): WorldState
export function resolveTokens<T>(value: T, world: WorldState): T   // deep, throws UnresolvedTokenError listing tokens
export function lookalikeOf(domain: string): string               // deterministic, result ends in .test when domain is real
export interface RosterPerson { slot: 'manager'|'ceo'|'cfo'|'hr_partner'|'it_service_desk'|'finance_approver'|'reception'|'colleague'; fullName: string; firstName: string; jobTitle: string }
export function buildRoster(input: WorldInput): RosterPerson[]   // real people only, see docs/contracts/level2-shift.md
```
Fallback people come only from `docs/contracts/fallback-people.json` (generated from WORLD_BIBLE.md); `world.ts` imports it. Check that the Supabase bundler includes a file outside `supabase/functions`; if not, `world:fallbacks` also writes `_shared/fallback-people.json` and `scripts/world/fallbackPeople.test.ts` checks both copies.
- [x] **Step 1: Failing tests:** missing manager → fallback `{ fullName: 'Sam Carter' … }` read from `fallback-people.json`; `buildRoster` leaves out empty slots, never contains a fallback name or the player, colleagues ≤ 9 sorted by full name then id; `buildWorld` `people.*` and `buildRoster` agree for every filled slot; missing domain → `<slug>.example`; `lookalikeOf('ggg.com')` never equals input and ends with `.test`; `resolveTokens` on every token in `06-WORLD-BIBLE.md` leaves no `{{`; unknown token throws with its name; `age`/`gender` never read (assert `buildWorld` input type lacks them).
- [x] **Step 2–4:** run → fail → implement → pass; apply migration to test project; form saves and reloads values (component test).
- [x] **Step 5: Commit** `feat(world): org domain, time zone, key people and token resolver`

### Task A5: Level 1 session Edge Function

**Files:** Create `supabase/migrations/0009_level1_sessions.sql` (`attack_answer_keys(attack_id, beat int, choice_key, grade, outcome)`, `level1_sessions(id, user_id, role_key, pack jsonb, key_map jsonb, started_at, finished_at, score, band)`, `level1_decisions(session_id, event_id, choice_key, grade, tells int, opened_at, decided_at, unique(session_id,event_id))`; RLS owner select only), `supabase/functions/_shared/roles.ts` (move `resolveTrainingRole` here; re-export from `src/pages/Level2/level2Contract.ts`), `supabase/functions/level1-session/{index,handlers}.ts`, `supabase/functions/level1-session/handlers.test.ts`

**Interfaces (HTTP, JWT required):**
- `POST level1-session/start` → `{ sessionId, pack: Level1Pack }` — tokens resolved via `buildWorld`; grades/outcomes stripped; choice and action keys re-mapped per session (`key_map` stored); resumes an unfinished session instead of creating a second.
- `POST level1-session/open` `{ sessionId, eventId }` → `{ ok: true }` — first call stamps `opened_at` (server time).
- `POST level1-session/decide` `{ sessionId, eventId, actionId, tells: string[] }` → `{ reaction: string, nextBeat?: BeatView }` — maps `actionId` → choice key → grade server-side; idempotent per event; no grade in the response.
- `POST level1-session/finish` `{ sessionId }` → `{ score, band, totalSeconds, events: { eventId, title, correct, debrief }[] }` — unresolved = `timeout`; writes `level1_results`, `points_ledger` (delta = new score − previous best, never negative), `module_progress` with service role.
- `POST level1-session/legacy-result` (temporary, removed in C5) → accepts the v1 client's final payload, re-scores what it can and writes with service role so v1 keeps working after A1.
- `handlers.ts` exports `start, open, decide, finish(store: SessionStore, userId: string, body: unknown)`; `SessionStore` injects `now()`.

- [x] **Step 1: Failing tests:** start output contains no `"grade"` and no `{{`; same role → same event ids and order; two users → different key maps; second start before finish returns the same session; decide twice → one row; decide without open → opened_at = decided_at; finish grades missing events `timeout`; client-sent `decidedAtMs`/`grade` fields are ignored; replay (second finished session) adds XP only for improvement.
- [x] **Step 2–4:** run → fail → implement → pass; deploy to test project; `curl` start → finish → 200 with score.
- [x] **Step 5: Commit** `feat(level1): server-run assessment sessions`

### Task A6: Dashboards read server results

**Files:** Modify `src/store/dataStore.ts:94-105` (drop `/ 940`; read `level1_sessions` score/band, fall back to legacy `level1_results` rows shown as "Level 1 (old version)"), `src/pages/Level1/stores/analytics.ts` (remove client inserts), `src/pages/EmployeeDashboard.tsx`, `src/pages/OrgAdminDashboard.tsx`; Test: `src/store/progressIntegration.test.ts`

> **Done (11 Dec):** per-event results come from `level1_results.details` (v2: `band` + `events[{attackId, correct}]`, written by `level1-session/finish`) instead of `level1_sessions`/`level1_decisions`: org admins can already read `level1_results` (A1 RLS) but not sessions or decisions, and `details` also holds events the player never opened (timeouts), which have no decision row. `families.json` shape: `docs/contracts/families.md` (placeholder until B4). `analytics.ts` keeps only the `last_active` update; the dead `updateEmployeeProgress` client write was removed. Client `level2_results`/`level2_sessions` writes stay until D3.

- [x] **Step 1: Failing tests:** session score 730 → "730 / 1000 · Proficient"; per-family accuracy from `level1_decisions` joined to `content/build/families.json`; legacy row (score 940) renders as legacy, not as a percentage of 1290; no client code path inserts into `points_ledger` (grep test over `src/`).
- [x] **Step 2–4:** run → fail → implement → pass.
- [x] **Step 5: Commit** `fix(dashboard): server score, band and per-family skill`

---

## Part B — The attack bank (WEB + Claude Project)

### Task B1: Schema and bank validator

> **Scope (10 Dec):** the validator runs over the finished bank in `content/attack-bank/records/` (200 approved records: 100 attacks + 100 twins). Drafts/import rules below apply only to fixtures.

**Files:** Update `content/attack-bank/attack.schema.json` (already committed and newer than pack file `05-attack-bank.schema.json`: adds `onWrongFallback`, `onRightFallback`, `spoofedCallerId`; B1 updates it, does not create it); Create `content/attack-bank/schema.ts` (zod mirror), `content/attack-bank/README.md`, `scripts/bank/validate.ts`, `scripts/bank/validate.test.ts`

**Interfaces:** `validateBank(dir: string, opts: { final: boolean }): { errors: string[]; stats: BankStats }`; CLI `npm run bank:validate [-- --final] [-- --report]`.
Rules (each with its own error string): schema; exactly one `safe` choice per beat; every choice key bound by ≥ 1 action or dialogue reply; safe path has ≥ 2 distinct controls; ≥ 2 references with ≥ 1 `primary:true`; forbidden in player-visible text: `URGENT` (all caps), `suspicious`, `phishing`, `scam`, `threat`, `Dear customer`; domains/phones only from the allowed sets; tokens only from the world bible list; `twinId/onWrong/onRight` resolve; dialogue lines ≤ 90 chars; choice texts within 20 % length; `--final` adds the Global Constraints counts and "safe key not `a` in > 40 % of beats".

> **Done (11 Dec):** two rules follow the agreed checker (`AUTHORING-CHECKLIST.md`, `tools/check.py`) instead of the wording above, because the wording fails approved records: "choice texts within 20 % length" (86 approved beats differ by more; choice text is debrief wording, not an answer card) is "the safe choice text and the safe action label are never the single longest"; "dialogue lines ≤ 90 chars" (53 approved NPC lines are longer; the schema allows 200) applies to the player's reply chips, measured after tokens are filled in. The forbidden-word list also has the checker's `fake`, `malicious`, `attacker`, `malware`; `URGENT` is matched in capitals only. The four-different-callbacks rule is a cross-reference rule (skipped under `examples/`: `gold.json` predates the fallback fields). `--final` checks every safe key, not only `a`, and that every record is approved. Result: `npm run bank:validate -- --final` → 200 records, 0 errors.

- [x] **Step 1: Failing tests:** one fixture per rule asserting its exact message; `content/attack-bank/examples/gold.json` passes every single-record rule (cross-reference rules `twinId/onWrong/onRight` are skipped for files under `examples/`); all 108 current Level 2 scenarios load against the schema with a stub `bank` block (verified 9 Dec: 0 schema errors) so drafts import cleanly; approved-only rules (debrief < 60 words, notification ≤ 160 chars, phone ranges) apply only when `bank.status` is `approved`.
- [x] **Step 2–4:** run → fail → implement → pass.
- [x] **Step 5: Commit** `feat(bank): attack schema and validator`

### Task B2: Import existing scenarios (73 unique attacks, 30 legitimate) as drafts

> **Done outside the repo (10 Dec):** superseded by the Claude Project authoring; result committed in `64d3c8c` (`content/attack-bank/records/`). Steps below are not run.

**Files:** Create `scripts/bank/import-existing.ts`, `scripts/bank/import-existing.test.ts`; outputs `content/attack-bank/{attacks,twins}/*.json`

- [ ] **Step 1: Failing tests:** 6 packs → 60 role attacks + 3 universal attacks (the `*-14/15/17` copies merged into `universal-desk-visit-password`, `universal-desk-help-offer`, `universal-lift-visitor-unbooked`, with the 18 original ids kept in `bank.importedFrom`) + 30 twins, other ids preserved, `bank.status:'draft'`, `bank.importedFrom` set; `it-14-desk-visit-password` keeps all 4 actions and its dialogue; Level 1 import → 10 attacks with `level1Slot` A1–F and actions synthesised from the current Level 1 buttons (e.g. Outlook "Report phishing" → `mail.report`).
- [ ] **Step 2–4:** run → fail → implement → pass; run for real; `npm run bank:validate -- --report` produces the coverage table.
- [ ] **Step 5: Commit** `chore(bank): import existing scenarios as drafts`

### Task B3: Author, polish and approve to 100 (Claude Project)

> **Done outside the repo (10 Dec):** 200 approved records, see `content/attack-bank/CHANGES.md`; committed in `64d3c8c`.

Process task, run in the Claude Project with `04-PROMPTS.md` (P1–P7); gated by the validator and the Unity checker.

- [ ] **Step 1:** Upload the coverage report; run P1 (kick-off) → batch plan of 10 batches.
- [ ] **Step 2:** Per batch: P3 (polish) or P2 (author) or P6 (Level 1 role variants) → save files → `npm run bank:validate` → P4 for errors → P5 red-team in a fresh chat → set `bank.status:'approved'` → commit `content(bank): batch NN approved`.
- [ ] **Step 3:** `npm run bank:validate -- --final` → 0 errors.

### Task B4: Build outputs and seed answer keys

> **Added (10 Dec):** the build turns conditional beats into machine-readable fields: beat N>0 gets a `condition` derived from the previous beat's choices with `endsChain: false`, and F-slot beats get theirs from `supportingData` `trigger.condition`. Any record whose condition exists only in `reviewNotes` is reported as an error (`Condition only in reviewNotes: <id>`).

> **Added (11 Dec, from A5):** `level1-session` reads `supabase/functions/_shared/level1-packs.json` in the shape of `docs/contracts/level1-pack.md` (placeholder `roles: {}` until B4). B4 writes that copy (with a test that it equals `content/build/level1/<role>.json`), emits `condition` as `{ after: "previous" | "<slot>", choiceKeys }`, gives slot F its twin as `otherwise`, and seeds `halfRight` choices as grade `partial`. Content gaps found in A5: (1) `it-admin-pc-alert` review note says beat 1 plays if A4 was `a`, but in `it-repro-admin-script` `a` is the safe choice and the described one ("ran the script on your PC") is `b`, the only fully unsafe choice; the other five roles' notes name their fully unsafe choice. (2) The blueprint's 4–6 legitimate Level 1 events (manager 1:1, newsletter, …) are not in the bank yet.

> **Added (11 Dec, user decision after A5):** (1) Fix the `it` slot F record: its consequence beat triggers on A4 = `b` (ran the script), not `a`; the build test asserts every role's F condition names that role's fully unsafe A4 choice. (2) Build the Level 1 legitimate events from the **approved twins** of the matching slot attacks, per `07-LEVEL1-BLUEPRINT.md` ("Legitimate events (all roles, 4–6)"); no separate legit records are authored for Level 1. Test: each role's Level 1 has 4–6 legit events, every one an approved twin of an attack in that role's Level 1 slots.

**Files:** Create `content/attack-bank/blueprints/level1.json` (from `07-LEVEL1-BLUEPRINT.md`), `scripts/bank/build.ts`, `scripts/bank/build.test.ts`, `scripts/bank/seed-answer-keys.ts`; outputs `content/build/level1/<role>.json`, `content/build/level2/<role>.json`, `content/build/families.json`

> **Done (11 Dec):** Level 2 packs go to `content/attack-bank/build/level2/<role>.json` (the S2 path in `docs/TWO-TRACK-PLAN.md`), not `content/build/level2/`. F conditions are machine-readable from the blueprint rule (A4 / D fully unsafe choices; no record has `supportingData` `trigger.condition`, the grammar `<previous|slot>:<keys>` is supported and stripped); every F reviewNote is cross-checked against them, which caught `it-admin-pc-alert` (+ twin): notes fixed to A4 = `b`. `Condition only in reviewNotes` is fatal unless listed in the blueprint's `acceptedConditionGaps`: two are, both in `general-inbox-flood-it-call` (+ twin), for the Claude Project. Legit events (changed on review, 11 Dec): approved twins of **other** attacks, never a twin of one of the role's slot attacks, so no item appears twice. They play on their own channel (a Level 1 place), 5 per role, are listed per role in the blueprint, and are moved to free times together with nearby hh:mm values. Records with a `pc.popup` beat (3 pairs) are left out of Level 2. `families.json` `family` = readable `familyLabel` (+ `familyId`). `level1-session` now also sends a beat's `page`. Seeding: `npm run bank:seed-keys` (local stack only, via `supabase status`), not `--db`. Report with Unity validator findings: `content/attack-bank/build/REPORT.md`.

- [x] **Step 1: Failing tests:** every role's Level 1 has A1–F; universal slots identical across roles; difficulty 4/4/2; Level 1 output has no `grade`/`outcome`; Level 2 output passes `validateRoleTemplate` (`level2Contract.ts`) and keeps tokens; **universal attacks are emitted into each role pack with id `<role>-u-<slug>`** (Unity `PackValidator.IsRoleScenario` requires the `<role>-` prefix, `CyberSimPack.cs:185`) and `families.json` maps every emitted id back to its bank id; Level-1-only host `pc.popup` never appears in a Level 2 pack; bank `difficulty` maps to Unity `tier` low→1, medium→2, high→4; a bank `partial` choice is emitted as `grade:'unsafe', halfRight:true`; a role without a blueprint throws `Missing Level 1 blueprint for role "<role>"`; only `approved` attacks are built.
- [x] **Step 2–4:** run → fail → implement → pass; `npm run bank:build`; `tsx scripts/bank/seed-answer-keys.ts --db $SUPABASE_TEST_DB_URL` → row count = Σ choices.
- [x] **Step 5: Commit** `feat(bank): build Level 1/2 packs and answer keys`

---

## Part C — Level 1 polish (WEB, behind `VITE_LEVEL1_V2` from C3 on)

### Task C1: Notifications and buzz fire once (works on v1 too)

**Files:** Modify `src/pages/Level1/components/windows/WindowsOS.tsx:186-210` (shown set → `pcStore.shownToastIds`), `src/pages/Level1/stores/pcStore.ts` (`markToastShown(id)`), `src/pages/Level1/stores/audioStore.ts` (one-shot per `(pointId, cue)` per play); Tests: `pcStore.test.ts`, `audioStore.test.ts`

> **Done (11 Dec):** root cause of the toast replay: `WindowsOS` reset the PC session on unmount and started a new one on mount (timeline replayed from 0), and the shown set was a component ref. Now `startSession` resumes an active session; it ends on exit-workstation or `resetGame`; `pcStore.shownToastIds` is marked when a toast is displayed (a queued one still shows after reopening). Audio: the context card and proceed each played the objective cue; `audioStore.playCue(pointId, cue)` is one-shot per play (`resetCues` in `resetGame`). The prop buzz was already latched (`gameStore.buzzedPointIds`). Repro: `scripts/visual/c1-repro.ts` (before: Teams toast 2×, SMS cue 2× per proceed and 2× on reopen; after: every toast 1×, SMS 1×, reopen 0×), videos in `tmp/level1-visual/C1/`.

- [x] **Step 1: Reproduce** (superpowers:systematic-debugging): Playwright opens the PC, closes, reopens → count toasts; activates phone hotspot → count `sms_notification`/ring plays and prop shakes; video to `tmp/level1-visual/C1/`.
- [x] **Step 2: Failing tests:** remounting `WindowsOS` does not re-show a fired toast; a cue for one point plays once per play even if briefing, context and scenario each request it.
- [x] **Step 3–4:** implement → tests pass → rerun the repro: one toast each, one buzz/sound each.
- [x] **Step 5: Commit** `fix(level1): notifications and buzz fire once`

### Task C2: One world, one clock, no spoilers

**Files:** Create `src/world/useWorld.ts` (world + sim clock from the session), `src/test/noSpoilers.test.tsx`; Modify `IntroSequence.tsx:81-89`, `hud/ScoreHUD.tsx`, `hud/ScoreToast.tsx` (remove from play), `AttackPanel.tsx` (no THREAT/INVESTIGATE tag, neutral titles), `game/ScenarioContextCard.tsx` (no red-flag summaries), `config/attacks.ts:39,69` (`isAttack: true`), Windows/Android apps that show time or company

> **Done (11 Dec):** world from the server: `level1-session/world` (no session created; `WorldView` in handlers.ts) and `_shared/world.ts` `level1SimStart` (09:00 Monday of the current week, org time zone; session `{{now.*}}` now use it too). `src/world/useWorld.ts`: world store (offline fallback: signed-in names, same 09:00 rule) and one sim clock (ticks in real time, jumps forward to an objective's `time`, never back; persisted; reset by `resetGame`). v1 objective times moved 15:52–16:34 → 09:05–09:47 and the intro now says "Good morning … Monday … 09:00 … colleagues are not in yet". Removed during play: score/PTS from the HUD and resume toast, ScoreToast (deleted), "+N pts"/"−10 PTS" in result panels, THREAT/INVESTIGATE tags, attack names and ATK_ tags in the briefing (title = place), red-flag briefings and context narratives, spoof/lookalike/unverified labels, Task Manager red rows, browser padlock "Warning". TechCorp → world org name/domain (inbox, intranet, external banner). Tests: `src/test/noSpoilers.test.tsx` (rendered screens + a source scan for the 3D-only screens), `src/world/useWorld.test.ts`, world/handlers tests, int test for `world`. Screenshots `tmp/visual/C2/`.

- [x] **Step 1: Failing tests:** every Level 1 screen rendered with a fixture world contains no `{{`, `TechCorp`, `THREAT`, `INVESTIGATE`, `pts`, `+` score toasts or device time; greeting matches sim hour; weekday matches sim date; taskbar, phone and logs show the same `hh:mm`.
- [x] **Step 2–4:** run → fail → implement → pass.
- [x] **Step 5: Commit** `fix(level1): one world, one clock, no pre-decision hints`

### Task C3: Windows 11 PC to the shared spec, with the action model

> **Added (11 Dec, user, after C2):** remove the intro's attack count ("Eight threat actors… 8 threats active"); show the "External sender" banner for every email whose sender domain is not the org domain (attacks and legit alike), never based on `isAttack`; backlog: a toast never covers "Report phishing", the PC frame fits at 1366×768 / 150 %, the scene HDR is served from `public/`.

**Files:** Create `src/pc/` (move `components/windows/*` here): `Desktop.tsx, Taskbar.tsx, StartMenu.tsx, NotificationCenter.tsx, WindowFrame.tsx, actions.ts, apps/{Mail,Browser,FileExplorer,Security,Chat}.tsx`, `docs/PC_SPEC.md` (created in P1 from spec §7a; C3 updates it), `tests/visual/pc.spec.ts`; Tests `src/pc/actions.test.ts`

**Interfaces:**
```ts
export type ControlId = string // vocabulary from docs/LEVEL2_ACTION_MODEL.md, e.g. 'mail.report', 'mail.link.click:<id>'
export interface PcDecision { eventId: string; actionId: string; tells: string[] }
export function matchAction(beat: BeatView, control: ControlId, arg?: string): { matched: boolean; actionId?: string } // same rules as Unity ActionMatcher: empty authored arg matches any; phone numbers match last 7 digits; neutral controls never match
<PcDesktop level={1|2} world={WorldState} beats={BeatView[]} onInspect={(eventId, field) => void} onDecision={(d: PcDecision) => void} />
```
- [x] **Step 1: Failing tests:** `matchAction` parity cases copied from UNITY `CyberSimActionTests.cs` (same inputs → same matched/actionId); neutral controls (`mail.headers`, `files.properties`, `browser.padlock`) call `onInspect` and never `onDecision`; visual suite at 3 sizes × 3 scales: desktop fits, no overlap with `[data-primary]`, toasts dock above the taskbar ≤ 3 stacked and never cover the active window's primary action, text ≥ 14 px, Alt-Tab works, Properties shows full file name with extension. In the 3D scene, the current objective's hotspot marker is inside the viewport (with 24 px margin) in all 9 viewport projects; the ARIA bubble never overlaps a `[data-primary]` button.
- [x] **Step 2–4:** run → fail → implement → pass; review screenshots against `docs/PC_SPEC.md`; update baselines.
- [x] **Step 5: Commit** `feat(pc): Windows 11 PC with the shared action model`

> **Done (11 Dec):** `src/pc/` is new and data-driven (BeatView in, `onInspect` / `onDecision` out); v1's `components/windows` stays as it is until E1 (v1 must keep working), with the backlog fixes applied to it too. `PcDesktop` takes `items` (event id + beat) rather than bare beats, because a decision needs its event id. No pixel baselines: the suite asserts geometry (fit, overlap, ≥ 14 px) and saves screenshots to tmp/visual/C3. The PC is mounted on DEV-only `/dev/pc` with real bank beats (`scripts/pc/make-fixture.ts`); C4 mounts it in Level 1 behind `VITE_LEVEL1_V2`.

### Task C4: Level 1 v2 runs from the server session

**Files:** Create `src/pages/Level1/session/{level1Api.ts,sessionStore.ts,sessionStore.test.ts}`; Modify `config/attacks.ts` (places, anchors, cameras only), `config/pcTimeline.ts` (built from pack beats), `stores/gameStore.ts` and `stores/pcStore.ts` (no local score; call `open/decide/finish`), Android apps (Messages, Dialer) and world props (USB, door) to emit controls; `Level1Route.tsx` (flag)

**Interfaces:** Consumes A5 endpoints and C3 `PcDecision`. Produces `useLevel1Session(): { pack, world, open(eventId), decide(eventId, actionId, tells), finish() }`.

> **Added (12 Dec, user, after C3):** buttons a beat doesn't use (e.g. Delete) behave like real Windows (Delete moves the mail to Deleted Items, etc.), never "That isn't available right now".

- [x] **Step 1: Failing tests:** with a `finance` fixture A2 is the CEO wire and with `hr` it is the payroll change, A1 identical; `gameStore` has no `score`; slot F shows the consequence beat only after an unsafe A4 or D, otherwise the legitimate alert; network failure on `decide` retries and never double-submits; flag off → v1 unchanged.
- [x] **Step 2–4:** run → fail → implement → pass.
- [x] **Step 5: Commit** `feat(level1): role slots from server session (flagged)`

### Task C5: Elapsed timer and end screen

> **Added (11 Dec, user, after C2):** no per-decision debrief during play: all feedback only on the end screen.

**Files:** Modify `hud/ScoreHUD.tsx` → `hud/GameHUD.tsx` (timer + clock + objectives count), `CompletionScreen.tsx`, remove `legacy-result` usage; Tests `GameHUD.test.tsx`, `CompletionScreen.test.tsx`

> **Added (11 Dec, from A5):** remove `level1-session/legacy-result` and v1's `completeLevel1` call to it once v2 is the only Level 1.

- [x] **Step 1: Failing tests:** timer `mm:ss` increases, pauses during intro and while the tab is hidden, resumes after refresh from server `started_at`; no score text during play; every result/feedback panel (phone, PC, door, USB) renders above its device overlay and its continue button is clickable (Playwright `elementFromPoint` check — fixes the SMS "RETURN TO OFFICE behind the phone" lock); completion renders `finish()`: `/1000`, band, total time, 10 attacks + legit rows with Correct/Wrong and debrief; "Continue to Level 2" shown for every band.
- [x] **Step 2–4:** run → fail → implement → pass.
- [x] **Step 5: Commit** `feat(level1): timer during play, score only at the end`

> **Done (12 Dec):** done before C4 (user's order), so on v1 with the v2 parts ready: `hud/GameHUD.tsx` (elapsed timer from `session/elapsed.ts`: counts while playing and visible, persisted, keyed by an anchor = server `started_at` in v2 / "v1", seeded from `started_at` when this browser has no record; the in-world clock; objectives done = answered, right or wrong). `CompletionScreen` renders a `Level1Outcome` = the server `finish()` shape (`level1-session` now adds `kind: attack|legit` per event, end screen only); v1 maps its local play into it (`session/v1Outcome.ts`: 10 attack rows, 4 legit mails, v1 score scaled to /1000 with the spec bands, reviews from `config/reviews.ts`). No per-decision debrief during play: every v1 decision (PC apps, phone, door, USB, admin PC) is recorded at once and followed by the same neutral "response recorded" step and sound; that step sits at z 300 above the PC/phone overlays (fixes the SMS lock). `legacy-result` stays until v2 is the only Level 1 (C5 note). Tests: `GameHUD.test.tsx`, `CompletionScreen.test.tsx`, `v1Outcome.test.ts`, `src/test/noDebrief.test.tsx`, handlers `finish` kind; Playwright `tests/visual/level1-end.spec.ts` (screenshots `tmp/visual/C5/`).

---

## Part D — Level 2 (UNITY + WEB)

### Task D1: Gameplay fixes (UNITY)

**Files:** Modify `Assets/CyberSim/Runtime/CyberSimGame.cs` (missed-delivery check `1421-1460`: pause an Approach/Phone delivery's missed timer while the player is in a verification flow — dialling, asking a colleague, or after a dialogue reply that leads to a `wait`/verify node), `CyberSimScenarioUI.cs` and `Desktop/Apps/ChatThreadView.cs` (reply-chip order shuffled per beat with a seed from `sessionId`), `CyberSimUI.cs` (HUD: elapsed `mm:ss` + in-world clock; debrief close button clamped inside the safe area; shift-end Correct/Wrong list, no numbers), `MobileInput.cs` (joystick only when `Input.touchSupported && !Input.mousePresent`); Tests `Assets/CyberSim/Editor/Tests/CyberSimVerifyFlowTests.cs`, `CyberSimHudTests.cs`

- [ ] **Step 1: Reproduce** `it-14-desk-visit-password` with the play harness (`role it`, `trigger it-14-desk-visit-password`, `reply opening 0`, `reply ticket 2`, `wait 70`, `state`) → expect the bug (scenario resolved unsafe without a decision). Save `cybersim_play.out` excerpt to `docs/refcams/D1/`.
- [ ] **Step 2: Failing EditMode tests:** after a reply that leads to `wait`, advancing the clock 120 s does not resolve the scenario; dialling the directory number then resolves `a` (safe); every chip of every `NPC_DIALOGUE` beat in all 6 packs resolves to its bound choice's grade; chip order differs between two session seeds but the mapping holds; HUD shows elapsed time and clock, never a score; debrief close rect inside canvas at 1366×768 / 125 %; joystick hidden with mouse present. An NPC's floating name label, dialogue speaker and result `hostObject` are the same person for every NPC_DIALOGUE beat (fixes "Jessica · HR" speaking as "Casey Rowe").
- [ ] **Step 3–4:** implement → EditMode tests + `CyberSim/Test` validators pass → Play mode run → screenshots `docs/refcams/D1/`.
- [ ] **Step 5: Commit** (one) `fix(level2): verification flow not auto-failed, chip shuffle, timer HUD, reachable debrief`

### Task D2: Restyle the Unity desktop to the PC spec (UNITY)

**Files:** Modify `Assets/CyberSim/Runtime/Desktop/{DesktopShell,WindowManager,DesktopWindow,NotificationCenter,StartMenu}.cs`, `Desktop/Apps/*.cs` (layout only), `CyberTheme.cs` (add PC tokens, do not change Level 1-shared tokens); copy `docs/PC_SPEC.md` from WEB

- [ ] **Step 1:** Render the same fixture beats as C3 (one mail with headers, one browser login page, one file with properties) at 1440×900 in both; list differences against `PC_SPEC.md` checklist.
- [ ] **Step 2: Failing EditMode tests** for spec rules that are checkable in layout: taskbar centred icons; toast stack ≤ 3 above taskbar; title-bar buttons present on every window; text ≥ 14 px equivalent at 1440×900.
- [ ] **Step 3–4:** implement → tests pass → side-by-side screenshots WEB vs UNITY into `docs/refcams/D2/` → review checklist all ✓.
- [ ] **Step 5: Commit** `style(level2): desktop matches the shared PC spec`

### Task D3: Daily shift on the server (WEB + small UNITY change)

**Files (WEB):** Create `supabase/migrations/0010_level2_shifts.sql` (`level2_shifts(user_id, shift_date date, day_index int, pack jsonb, key_map jsonb, unique(user_id, shift_date))`, `skill_state(user_id, family, difficulty, streak, primary key(user_id,family))`), `supabase/functions/_shared/composer.ts`, `supabase/functions/_shared/composer.test.ts`, `supabase/functions/level2-shift/{index,handlers,handlers.test}.ts`; Modify `src/pages/Level2/Level2Route.tsx` (pack from `level2-shift/start`; fall back to the static pack only when `VITE_LEVEL2_SERVER_SHIFTS=false`), `src/pages/Level2/level2Storage.ts` (send to `level2-shift/result` and `/session-end`)
**Files (UNITY):** Modify `CyberSimPack.cs:20` (`PackSettings`: append `int dayIndex, attackCount, legitCount`; 0 = not set), `CyberSimGame.cs:998` (when set, use them instead of `Data.day`, `attacksPerShift`, `legitimatePerShift`)

**Interfaces:**
```ts
export interface History { band: Band; level1: { attackId: string; correct: boolean }[]; level2: { attackId: string; correct: boolean; date: string }[]; seen: string[]; skill: Record<string, { difficulty: Difficulty; streak: number }> }
export function composeShift(bank: BankIndex, role: Role, history: History, rng: () => number): { attacks: string[]; legit: string[]; callbacks: string[] }
// Grade mapping everywhere on the server: Unity grade 'unsafe' + halfRight=true → scoring grade 'partial'.
export function nextSkill(s: { difficulty: Difficulty; streak: number }, correct: boolean): { difficulty: Difficulty; streak: number }
```
Endpoints: `POST level2-shift/start` → today's pack (built once per `shift_date` in org time zone, tokens resolved, keys re-mapped, `settings.dayIndex/attackCount=5/legitCount=3`, `org { name, domain, people: buildRoster(...) }` per `docs/contracts/level2-shift.md`; then remove the interim `level2-roster` function and `loadOrgRoster` from A4);
Domain (decided 2026-12-11): shift packs use the org's real `organizations.domain` (fallback `<slug>.example`) for realism, but no in-game link may ever open a real website: every link resolves to one of the game's own page templates, never a navigation to the real domain. Test: no URL in a composed pack or in Unity's link handling leaves the game (assert every link target is a template id / in-game route). `POST level2-shift/result` → re-grade by `choiceKey` through `key_map`, update `skill_state`, idempotent on `clientAttemptId`; `POST level2-shift/session-end` → shift summary (Correct/Wrong per scenario).

- [ ] **Step 1: Failing tests:** 5 attacks + 3 legit; ≤ 2 email attacks; callbacks from `onWrong` (wrong) and `onRight` (right), one step harder, capped at high; 2 weak-spot attacks from lowest-skill families; no repeats until the pool at that difficulty is empty, then oldest-seen first; `nextSkill` up after 2 correct, down after 1 wrong, floor low, cap high; second start same day → same pack; date boundary uses org time zone (23:59 vs 00:01 Asia/Karachi); forged `grade` ignored; safe key position not the same in > 40 % of beats; pack `org.people` equals `buildRoster` and every `{{people.<slot>}}` name in the pack's text is that roster person or the fallback for a missing slot. UNITY EditMode: a pack with `settings.attackCount=5, legitCount=3` and exactly 8 scenarios schedules all 8, `relaxed` empty.
- [ ] **Step 2–4:** run → fail → implement → pass; deploy to test project; one real shift end-to-end on the Vercel preview.
- [ ] **Step 5: Commit** WEB `feat(level2): daily shifts composed and graded on the server`; UNITY `feat(pack): honour server shift settings`
  - WEB part done 2026-12-14 (`feat(level2): daily shifts …`): all Step 1 web tests + pgTAP 0010 + `level2-shift.int.test.ts` on the local stack; `level2-roster` removed; S3 final. Open: UNITY EditMode test and commit, deploy to the test project + one shift on the Vercel preview (local stack only so far).

### Task D4: Switch Level 2 content to the bank (UNITY + WEB)

**Files (UNITY):** Create `tools/sync_bank_packs.py` (copies `$WEB/content/build/level2/*.json` → `Assets/StreamingAssets/Packs/`, then runs `tools/check_level2_content.py --strict`), `tools/test_sync_bank_packs.py`

- [ ] **Step 1: Failing test:** sync refuses to overwrite packs when the checker fails (packs restored from backup).
- [ ] **Step 2–3:** WEB `npm run bank:build` → UNITY `python tools/sync_bank_packs.py` → 0 blockers; play one shift per role with `tools/playscripts`; every beat reachable; chains continue.
- [ ] **Step 4:** `CyberSim > Build WebGL` → copy into WEB `public/level2/` → D3 tests + E1 pass.
- [ ] **Step 5: Commit** both repos `content(level2): packs from the approved bank`
  - WEB part done 2026-12-14 (`content(level2): packs from the approved bank`, web side): UNITY sync + gate landed in Unity `c670a32` (68 of 578 scenarios left out; its per-role playscript runs not checked from WEB); WEB `npm run bank:unity-gate` writes `content/attack-bank/unity-gate.json` from Unity's synced packs (refuses a stale sync) and `bank:build` drops those ids from `_shared/level2-packs.json`, so `level2-shift` never serves what Unity refused. Open: Step 4 (no Unity WebGL build after D4; Unity D3 part not done), so `public/level2/` and the static packs are unchanged.

---

## Part E — Release gate (WEB)

### Task E1: Role playthroughs, visual, performance, rollback rehearsal

**Files:** Create `tests/e2e/level1.<role>.spec.ts` ×6, `tests/e2e/level2.two-days.spec.ts`, `tests/perf/level1.fps.spec.ts`, `docs/RELEASE_CHECKLIST.md`; Modify `playwright.config.ts` (9 viewport projects)

- [ ] **Step 1: Tests:** each role: all-safe → 1000 Advanced; all-unsafe → 0 Beginner; mixed fixture → expected band; end screen lists 10 attacks Correct/Wrong; refresh mid-level resumes the same session; Level 2 day 1 then day 2 (clock override on the test project) shows a callback; no console errors; Level 1 median fps ≥ 55.
- [ ] **Step 2:** `npx playwright test` → all PASS on 9 projects.
- [x] **Step 3:** Rehearse rollback on the test project: apply `0006–0010` (0005 is the P1 baseline), run `*_down.sql` in reverse, re-apply → tests still pass.
  - Done 2026-12-14 on the local stack (= test project, ENVIRONMENTS.md option a): `scripts/local/rollback-rehearsal.sh` (new `0007/0008/0009_down.sql`): down → schema = 0005, up → schema = 0010; `test:db` 139/139; functions 7 + 5 + 4.
- [ ] **Step 4:** Production (step by step in `docs/RELEASE_RUNBOOK.md`, each PROD command approved on its own): `pg_dump` → `supabase db push` → deploy functions → seed answer keys → enable `VITE_LEVEL1_V2` and `VITE_LEVEL2_SERVER_SHIFTS` on a preview, click through as 2 roles → enable in production.
- [ ] **Step 5: Commit** `test(e2e): release gate`

---

## Later (not in this plan): Stage 2 PC

Unity hands computer beats to the React PC over the bridge (`cybersim:pc-open` / `cybersim:pc-result`). Start only after E1 passes and the React PC implements every control and page template in `docs/LEVEL2_ACTION_MODEL.md`; gate = all 6 role packs played end-to-end through the React PC with zero blockers.

## Dependency order

P1 → A1 → A2 → (A3, A4 in parallel) → A5 → A6 · B1 → B2 → B3 (long, parallel with A and C) → B4 · C1 (any time) → C2 → C3 → C4 (needs A5, B4) → C5 · D1 (any time) → D2 (needs C3 spec) → D3 (needs A2, A4, B4) → D4 (needs B3, B4, D3) → E1.
