# CyberSim: two tracks working in parallel

Two Claude sessions work at the same time. Each one **owns one repo**, writes only there, and may only **read** the other repo.

| Track | Where it runs | Owns (writes) | Reads only |
|---|---|---|---|
| **W: web + server + Level 1** | Claude Code in VS Code, `D:\cybersimfinal-1`, branch `feat/cybersim-v2` | `cybersimfinal` (React Level 1, Supabase, attack bank build, dashboards) | `MRBLACKCYBERSIM` |
| **U: Unity Level 2** | Claude desktop app, project "CyberSim Level 2 (Unity)", local folder `MRBLACKCYBERSIM` | `MRBLACKCYBERSIM`, branch `feat/level2-v2` from `feature/level2-polish` | `D:\cybersimfinal-1` |

Plan: `docs/superpowers/plans/2026-12-09-cybersim-levels-1-2.md`. Spec: `docs/superpowers/specs/2026-12-09-cybersim-levels-1-2-attack-bank-design.md` (updated during authoring; read `content/attack-bank/CHANGES.md` first).

## Status at start (10 Dec 2026)
- Attack bank **done**: 200 records (100 attacks + 100 twins), all approved, in `content/attack-bank/records/`. Independently re-checked: schema 0 errors, 40 universal + 10 × 6 roles, 35/40/25, 20 multi-beat chains, levers 8–14, max callback in-degree 8, no 2-cycles, 35 Level 1 slots, safe key a/b/c 40/40/40.
- So **B2 and B3 are done outside the repo**. B1 runs its validator on the finished bank; B4 builds outputs.
- P1 is two-thirds done (waiting for Docker + `supabase login`).

## Track W order
P1 → A1 → A2 → A3 → A4 → A5 → A6 → B1 → B4 → C1 → C2 → C3 → C5 → C4 → D3-web → D4-web → E1 (with U).

## Track U order
D1 → D2 → D3-unity → D4-unity → E1 (with W).
D1 now also includes the authoring decisions in `content/attack-bank/CHANGES.md`:
- the action matcher treats checks as neutral (`browser.bookmark.open`, `world.visitlog.check`, `phone.dial` to 555-0100..0149);
- spoofed caller ID display (`bank.spoofedCallerId`);
- every `work.action` / `browser.page.action` button in a record renders;
- conditional beats (beat 2 plays only after a beat-1 choice with `endsChain: false`; F beats use `supportingData` `trigger.condition`).
Vocabulary source: `content/attack-bank/handoff/LEVEL2_ACTION_MODEL.md` (newer than the Unity copy; U copies it into its own docs in D1).

## Sync points (the only moments the tracks depend on each other)
| # | When | W produces (in its repo) | U uses it for |
|---|---|---|---|
| S1 | now | `docs/PC_SPEC.md`, `content/attack-bank/CHANGES.md`, `handoff/LEVEL2_ACTION_MODEL.md` | D1, D2 |
| S2 | after B4 | `content/attack-bank/build/level2/<role>.json` packs (Unity PackScenario v2, ids `<role>-…`) | D4-unity (`tools/sync_bank_packs.py`) |
| S3 | after D3-web | `docs/contracts/level2-shift.md`: request/response of the shift endpoint, with an example JSON | D3-unity |
| S4 | end | both branches green | E1 together |

Until S2, U tests against the existing packs. Until S3, U keeps the client ShiftComposer behind a flag.

## Hand-off notes
- W writes to `docs/HANDOFF-TO-UNITY.md` (in cybersimfinal) whenever it finishes S2 or S3, or changes anything U reads.
- U writes to `docs/HANDOFF-TO-WEB.md` (in MRBLACKCYBERSIM) when it needs something from W.
- Each entry: date, what changed, file paths, what the other side must do. adil relays: "check the hand-off file".

## Rules for both
- Never write to the other repo. Never push or merge to `main` (W) or the release branch (U) before E1.
- Never touch production Supabase except the read-only key-login download in P1.
- One plan task per prompt, tests first, report with the commands run and their last output lines, tick the plan checkboxes in the same commit.
- Contract changes (pack format, shift API, action vocabulary) go through a hand-off note before code depends on them.
