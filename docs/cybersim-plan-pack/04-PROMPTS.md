# Prompts

Copy a prompt, replace the `{{…}}` parts, send. One batch or one task per chat message. Start a **new chat** inside the
Project for each batch (keeps context clean); keep the red-team review (P5) in a **separate** chat from the author.

---

## A. Claude Project "CyberSim Content Studio"

### P1 — Kick-off (once)

```text
Read every file in Project knowledge, then answer in this order. No JSON yet.
1. Existing content: confirm the inventory (73 unique attacks, 30 legitimate; the 3 scenarios copied across all roles are universal candidates). Group by family, difficulty and lever. Flag any you would drop (unrealistic, duplicate, spoiler-heavy) with one reason each.
2. Target: exactly 100 attacks = 40 universal + 10 per role; 35 low / 40 medium / 25 high; 20 chains; every lever ≥ 8; Level 1 slots per 07-LEVEL1-BLUEPRINT.md. Show the gap table (have vs need) for each of those numbers.
3. Allocation: list all 100 planned attack ids (prefix universal- or <role>-), each with: source id or "new", difficulty, lever, family, Level 1 slot (if any), onWrong/onRight target ids. Make the chain links form sensible stories.
4. Batch plan: 10 batches of 10. Order: batch 1–3 Level 1 (universal slots, then role slots), batch 4–7 Level 2 polish of existing scenarios, batch 8–10 new attacks and remaining twins.
5. Research gaps: which attacks still lack a primary source (see 09-REFERENCES-LIBRARY.md "Gaps").
End with the coverage line.
```

### P2 — Author a new batch

```text
Batch {{NN}}. Write these as bank records: {{ids from the P1 allocation}}.
For each attack: research it (≥ 2 sources, ≥ 1 primary — prefer 09-REFERENCES-LIBRARY.md; tell me if you add a new source), write the artifact exactly as the player's app shows it, add inspect entries and supportingData with verify.1/verify.2, 3 balanced choices (vary which key is safe), actions binding every choice (safe path ≥ 2 controls), dialogue for calls/visitors (2–3 turns, ≤ 3 replies per node), onWrong/onRight, recovery, debrief.
Then write each attack's legitimate twin as a separate record (same channel and look; differs only in the evidence; correct handling = safe, reporting real work = overcautious).
Before the JSON: 3 lines per attack (real case · why this role · how a careful employee catches it).
After the JSON: run the self-check from the instructions and fix anything that fails before answering. End with the coverage line.
```

### P3 — Polish existing scenarios (Level 2 first)

```text
Batch {{NN}} polish. Here are {{n}} imported drafts: {{paste the JSON files}}.
Upgrade each to the gold example's quality:
- the artifact must look like the real app (full From/Reply-To, link targets, file properties, ticket fields, contact entries);
- add a human moment and one small twist; cut lecture text in-world;
- remove every pre-decision hint (titles, notification wording, labels); rebalance replies (length, tone, which key is safe);
- keep the original grades unless one is wrong — say why;
- fix difficulty, lever, family, references (≥ 2, ≥ 1 primary), tokens (world bible names), onWrong/onRight, recovery, debrief < 60 words;
- write or fix the legitimate twin.
Return: (a) a defects table per scenario (quote the text), (b) the polished records. End with the coverage line.
```

### P4 — Fix validator errors

```text
The validator returned for batch {{NN}}:
{{paste npm run bank:validate output}}
Fix only what the errors name. Keep everything else identical. Return the corrected records only.
```

### P5 — Red-team review (new chat, same Project)

```text
You did not write these records. Review batch {{NN}}: {{paste JSON}}.
For each record, play it twice — as a busy {{role}} employee, then as a security analyst — and answer:
1. Can I guess the answer without the evidence (wording, length, order, tone, an over-obvious tell, notification style)? Quote it.
2. Anything unrealistic for this role in a real company today? Quote it.
3. Is the safe action truly the best real-world action, and is the half-right one genuinely tempting?
4. Do the references actually support the scenario? Open each link; flag dead or unrelated ones.
5. Would a player get stuck (no control bound, verification path missing, dialogue dead end)?
Return PASS/FAIL per record with exact edits for every FAIL.
```

### P6 — Level 1 role set

```text
Write the Level 1 records for role {{role}}: slots A2, A4, B, C, F exactly as 07-LEVEL1-BLUEPRINT.md lists them (adapt the named source scenario to the Level 1 place and device).
Difficulty: A2 medium, A4 medium, B low, C high, F high. Set bank.level1Slot. F has one beat per path: consequence of A4 (if A4 was unsafe), consequence of the USB (if D was unsafe), and a legitimate security notice otherwise — describe the trigger condition in supportingData key "trigger.condition".
Also write this role's legitimate Level 1 item (see blueprint) as a twin. Same rules as P2.
```

### P7 — Twins catch-up

```text
These approved attacks have no legitimate twin yet: {{ids}}. Write one twin per attack: same channel, sender style, layout and length; the evidence checks out (real domain, ticket exists, number in directory). Correct handling = safe; reporting/blocking = overcautious; one plausible oddity with a route to confirm it.
```

### Hand-back to the reviewer (this chat)

```text
Final polish for batch {{NN}}. Attached: the records, the validator output (0 errors), the P5 review result, and the coverage line.
```

---

## B. Claude Code — web repo (`cybersimfinal`)

Open Claude Code in `D:\cybersimfinal-1`. First copy into the repo: `CLAUDE.md` (root), `docs/superpowers/specs/2026-12-09-cybersim-levels-1-2-attack-bank-design.md` (= 02), `docs/superpowers/plans/2026-12-09-cybersim-levels-1-2.md` (= 03), `docs/backlog.md`, `docs/PC_SPEC.md` (from 02 §7a), `content/attack-bank/attack.schema.json` (= 05), `content/attack-bank/examples/gold.json` (= 10), `docs/WORLD_BIBLE.md` (= 06), `docs/LEVEL1_BLUEPRINT.md` (= 07). Commit them: `docs: CyberSim plan pack`.

### K0 — Session start (every session)

```text
Read CLAUDE.md, the spec and the plan. Run `git status` and `git log -5`. Then tell me in ≤ 8 lines: the next unchecked task, its files, its tests, anything in the repo that contradicts the plan (file moved, name changed, test already exists), and what you need from me (keys, project refs, Docker). Wait for my OK.
```

### K1 — Execute one task

```text
Execute Task {{ID}} from the plan exactly. Use superpowers:test-driven-development and, for bugs, superpowers:systematic-debugging. Follow the loop in CLAUDE.md. Do not start the next task. Finish with the report format from CLAUDE.md, including every command you ran and its last lines of output. Tick the task's checkboxes in the plan file in the same commit.
```

### K2 — Evidence check (send when a report looks too good)

```text
Show me the raw output of: npm test, npm run lint, npx tsc --noEmit -p tsconfig.app.json, npm run build, and (if this task touched DB) npm run test:db, (if UI) npx playwright test {{spec}}. Then list each checkbox of Task {{ID}} with the evidence that proves it. Anything without evidence: say "not verified" and do it now.
```

### K3 — Stuck after 2 failed fixes

```text
Stop changing code. Use superpowers:systematic-debugging: write down the exact failing assertion, your three most likely root causes with the evidence for and against each, and the smallest experiment that tells them apart. Run only that experiment and report.
```

### K4 — PC realism pass (after C3 passes)

```text
Compare our PC with real Windows 11 using docs/PC_SPEC.md: taskbar, Start, tray clock, toasts and notification centre, title bars, snap, right-click menus, File Explorer and Properties, browser address bar with padlock/site info, mail header details. Screenshot ours at 1440x900 at 100 % and 125 %. List every difference an office worker would notice, most noticeable first. Fix the top 10 without changing Level 1 colours outside the PC. Re-run tests/visual/pc.spec.ts; attach before/after screenshots.
```

### K5 — Backlog sweep (after Part C)

```text
Go through docs/backlog.md P0 then P1 items not covered by a finished plan task. One item at a time: reproduce (test or Playwright), fix, verify, commit. If an item is already fixed, show the evidence and tick it. Skip nothing silently.
```

### K6 — Release (Task E1 Step 4 only, with me watching)

```text
Run the production release steps of Task E1 one by one. Before each command, print it and wait for my "go". Start with pg_dump to a dated file and show its size.
```

---

## C. Claude Code — Unity (`MRBLACKCYBERSIM`)

Open Claude Code in `C:\Users\Adil\.gemini\antigravity\scratch\MRBLACKCYBERSIM`. Append `repo-files/AGENTS-addendum.md` to `AGENTS.md` and copy `docs/PC_SPEC.md` from the web repo.

### U0 — Session start

```text
Read AGENTS.md and only the plan section for Task {{D1|D2|D3-unity|D4}} (plan file is in the web repo; I pasted it below). List the files you will open (only those), the EditMode tests you will add, the play-harness script you will run, and how you will verify in Play mode. Wait for my OK.
{{paste the task section}}
```

### U1 — Execute one task

```text
Execute Task {{ID}} following AGENTS.md "Verify (every prompt)". Reproduce bugs first with the play harness and a failing EditMode test. One commit. Report in ≤ 15 lines: files, each verify step's result, screenshots saved to docs/refcams/{{ID}}/, and what you could not verify.
```

### U2 — Evidence check

```text
Paste: the compile log tail, the EditMode test summary, `python tools/check_level2_content.py --strict` output, and the cybersim_play.out lines for this task. Mark each checkbox of Task {{ID}} with its evidence or "not verified".
```
