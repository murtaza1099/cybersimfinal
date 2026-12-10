# Authoring checklist (every batch, before review)

Agreed by adil on 10 Dec 2026, after batch 1. The list is verbatim.

1. Checks never decide: bookmark, visitor log, directory/official dial are neutral; only acts decide; safe path ≥ 2 deciding acts.
2. Twins mirror the attack exactly (same display name, wording, request, attachment/QR, setting); only the evidence differs. Never grade the attack's own lesson (hang up, call the desk, call reception, use the bookmark) as overcautious in a twin, and never make the twin's safe act something the attack teaches to avoid.
3. Caller ID / sender number is never proof of real; real rests on ticket/record/booking match and call-back.
4. No tells by tone, NPC appearance, setting text, request wording or option length; safe reply position varies; each dialogue node has a check-sounding decoy.
5. Difficulty as played must match the label: medium = tell needs one inspection (address only in sender details, not in From); high = nothing in-band, only out-of-band reveals.
6. Half-right = right instinct, wrong channel only; vary it (not always "reply and ask").
7. Every tell must be reachable through a neutral control; no dead ends after a verifying hang-up.
8. Conditional beats fire only on the exact choice that causes them; verify lines respect earlier choices.
9. Mechanics must match the real attack (e.g. Quick Assist: victim enters the caller's code).
10. References: ≥ 2, ≥ 1 primary, only confirmed URLs; drop any you cannot confirm.
11. Hard-coded names/days → tokens ({{now.weekday}}, {{people.*}}).

## Standard checker

`bank/tools/check.py` is the standard checker for every batch. Run `python3 check.py <batch folder>` and get 0 errors before P5. It checks:

- schema validation
- exactly one safe choice per beat
- every choice key is bound
- no neutral control is bound
- the safe path has ≥ 2 deciding acts
- balance: the safe label, dialogue reply and choice text are never the single longest
- allowed tokens, domains and phone numbers, with the `spoofedCallerId` exception
- spoiler words
- debriefs under 60 words
- the safe-key spread
- evidence-blind bots: single-control bots, plus the attack's safe acts replayed on its twin (target: only accepted exceptions)
- safe-reply positions

## Pipeline from batch 2

1. Write the batch, applying this checklist.
2. Run check.py and get 0 errors.
3. P5 runs in a separate thread.
4. Apply all its fixes.
5. One targeted re-check.
6. If it passes, set the batch to "approved" and start the next batch.

Stop and ask adil only when:
- a fix needs a design decision
- a rule conflicts
- a batch fails the re-check twice

After each approved batch, send adil only the verdict table and the coverage line.
