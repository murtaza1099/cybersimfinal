# CyberSim plan pack — start here

Everything needed to finish Levels 1 and 2: the design, the verified plan, the Claude Project set-up, all prompts, and
the files to copy into both code projects.

## What's in the pack

| File | What it is | Goes where |
|---|---|---|
| 00-START-HERE.md | This guide | — |
| 01-CLAUDE-PROJECT-INSTRUCTIONS.md | Text to paste as the Project's custom instructions | Claude Project → instructions |
| 02-DESIGN-SPEC.md | What we are building and every decision (rev 2) | Project knowledge + web repo `docs/superpowers/specs/2026-12-09-cybersim-levels-1-2-attack-bank-design.md` |
| 03-IMPLEMENTATION-PLAN.md | Step-by-step tasks with tests, for Claude Code | Web repo `docs/superpowers/plans/2026-12-09-cybersim-levels-1-2.md` |
| 04-PROMPTS.md | Every prompt: Project (P1–P7), Claude Code web (K0–K6), Unity (U0–U2) | Keep open while working |
| 05-attack-bank.schema.json | Exact attack record format (tested on all 108 current scenarios) | Project knowledge + web repo `content/attack-bank/attack.schema.json` |
| 06-WORLD-BIBLE.md | Allowed tokens, fallback people, domains, phones, time rules | Project knowledge + web repo `docs/WORLD_BIBLE.md` |
| 07-LEVEL1-BLUEPRINT.md | Level 1's 10 slots per role and their sources | Project knowledge + web repo `docs/LEVEL1_BLUEPRINT.md` |
| 08-EXISTING-CONTENT-INVENTORY.md | Every existing attack and legitimate scenario | Project knowledge |
| 09-REFERENCES-LIBRARY.md | Vetted sources by attack family | Project knowledge |
| 10-gold-example.attack.json | One perfect record to copy | Project knowledge + web repo `content/attack-bank/examples/gold.json` |
| 11-VERIFICATION-REPORT.md | What I checked in your code and what changed | Read once |
| repo-files/CLAUDE.md | Rules for Claude Code in the web repo | Web repo root |
| repo-files/AGENTS-addendum.md | Extra rules for Claude Code in Unity | Append to Unity `AGENTS.md` |
| repo-files/docs-backlog.md | Every bug from the playtest, mapped to tasks | Web repo `docs/backlog.md` |

## Set up the Claude Project (10 minutes)

1. claude.ai → Projects → New project → name it **CyberSim Content Studio**.
2. Paste the box from `01-CLAUDE-PROJECT-INSTRUCTIONS.md` into the custom instructions.
3. Upload to Project knowledge: files 02, 05, 06, 07, 08, 09, 10, plus from the Unity folder
   `docs/LEVEL2_ACTION_MODEL.md`, `docs/LEVEL2_CONTENT_BAR.md` and the six research files in `docs/research/`
   (`genral employee.txt`, `financemanager.txt`, `hr_research.json`, `it_support.txt`, `softwareengineer.txt`,
   `clevel executive.txt`).
4. New chat → send **P1** from `04-PROMPTS.md`. Review its allocation of the 100 before writing anything.
5. Then one chat per batch: P6 for Level 1 sets, P3 for polishing Level 2, P2 for new attacks, P7 for missing twins.
   Every batch: save the JSON → (once Task B1 exists) run the validator → P4 for errors → P5 review in a new chat →
   bring it here for the final polish.

Until Claude Code has built the validator (Task B1), check batches with P5 and keep them as `status: "review"`.

## Set up Claude Code

**Web (`D:\cybersimfinal-1`):** copy the files as listed above, commit them, then send **K0**, then **K1** for Task P1.
Do tasks in the order at the end of the plan. Send **K2** whenever a report has no command output.

**Unity (`MRBLACKCYBERSIM`):** append the addendum to `AGENTS.md`, then **U0** → **U1** for Task D1 (can start any time).

## Order of work

1. Today, in parallel: Project **P1** (content) · Claude Code **P1 → A1 → A2** (security and scoring) · Unity **D1**.
2. Then: A3–A6 · Project batches · C1–C3 · D2.
3. Then: B4 · C4–C5 · D3 · D4.
4. Last: E1 (release gate) with you watching the production steps.

## Decisions still yours

1. Stage 2 of the PC (one React PC inside Level 2) — after Stage 1 ships.
2. 40 universal / 60 role split (default in all files).
3. Test database: Docker on your PC, or a separate free Supabase project.
