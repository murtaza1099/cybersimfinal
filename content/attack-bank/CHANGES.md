# CyberSim attack bank v1: design decisions made during authoring

One line per decision, with its source in brackets. Dates are December 2026.

## Decisions (who acts, what decides)

- **Checks never decide (decision A, 9 Dec).** `browser.bookmark.open`, `world.visitlog.check` and `phone.dial` to a directory or official number (555-0100 to 0149) are neutral, like reading, hovering, headers and properties. They show evidence, play the `verify` line and count for `verifyBonus`. Only acts decide. [02-DESIGN-SPEC §13 item 5; LEVEL2_ACTION_MODEL.md; NOTES.md rule 4]
- **Code impact of decision A.** The Unity action matcher and the Level 1 matchAction must treat those checks as neutral (tasks C3 and D1). [02-DESIGN-SPEC §13 item 5]
- **A dial to a number the caller gave still decides.** Only official or directory numbers are neutral. [LEVEL2_ACTION_MODEL.md]
- **The safe path needs at least 2 distinct deciding acts.** In attacks: report + block, hang up + chat the desk, eject + report, and so on. In twins: doing the work + replying. [NOTES.md rule 4; AUTHORING-CHECKLIST 1]
- **Accepted pattern: one control with two arguments in a twin.** "Doing the work" in one app, such as `work.action` approve + log, or `browser.page.action` relaunch + restore tabs, may count as the 2 acts. check.py warns about it, and the warning is accepted. [NOTES.md re-check 3; batch 2–8 READMEs]
- **Every page or work-app button needs a matching button.** Every `work.action:<id>.<verb>` needs a record `<id>` with that verb, every `browser.page.action` needs a page button, and an attack and its twin carry the same button set. [NOTES.md batch 2; batch-03 README]

## Caller ID and phone numbers

- **spoofedCallerId.** An attack call or text may show a real official number when `bank.spoofedCallerId: true` is set and the reviewNote "spoofed caller ID" is added. The schema has the field. [02-DESIGN-SPEC §13 item 6; 05 schema; batch-01 README round 2]
- **The validator exception for spoofedCallerId.** The displayed sender is exempt from the 555-0150 to 0199 rule. Any number the attacker gives in dialogue must still be 555-0150 to 0199. [02-DESIGN-SPEC §13 item 6; check.py]
- **Caller ID or sender number is never proof that something is real.** A twin is real because a ticket, record or booking matches, or because a call-back confirms it. [AUTHORING-CHECKLIST 3; batch-01 X3]
- **Reception is 555-0110.** It is kept as an official line and added to 06-WORLD-BIBLE.md. [batch-01 README round 1]
- **Legitimate-range numbers.** A 555-0100 to 0149 number is allowed when it is an official line or is listed in that beat's contacts. Any other one needs the reviewNote "legitimate-range number by decision: 555-01NN". [NOTES.md batch 2 and batch 8]
- **No literal fallback-person phones and no name clashes with fallback people.** For example, Kai moved to 555-0143 because 0141 is the fallback manager, and the candidate became Jordan Ellis to avoid clashing with the CEO fallback. Use tokens such as `{{people.cfo.phone}}`. [batch-02 review; NOTES.md batch 2]
- **An attacker number is reused across attacks only by decision.** The reviewNote "attacker number shared by decision: 555-01NN" allows it. [NOTES.md rule 24]

## Callbacks between attacks (Level 1 to Level 2)

- **onWrongFallback and onRightFallback.** Every attack names onWrong, onRight and both fallbacks, and all 4 are different. The schema has both fallback fields. [05 schema; batch-01 README]
- **Seen-callback fallback rule.** A callback never targets an attack the player has already seen. The composer uses the fallback. If the player has seen that too, it picks an unseen attack from the player's role pack or the universal pack at the same or higher difficulty, same family first, then same lever. If none exists, the callback is skipped. [02-DESIGN-SPEC §13 item 4]
- **Callbacks override the staircase.** An onWrong or onRight callback overrides the difficulty staircase for that one event only. The family's staircase position does not change afterwards. [02-DESIGN-SPEC §13 item 4]
- **No 2-cycles.** No two records point at each other in the same field. Longer cycles (six in onWrong, one in onRight) are accepted, because the seen rule prevents replays. [02-DESIGN-SPEC §13 item 4]
- **Maximum in-degree is 8.** No attack is the onWrong or onRight target of more than 8 records. [02-DESIGN-SPEC §13 item 4]

## Twins

- **Twins mirror the attack exactly.** The display name, wording, request, attachment or QR code, and setting are the same. Only the evidence differs. [AUTHORING-CHECKLIST 2]
- **The attack's lesson is never overcautious in the twin.** Hanging up and calling back, asking the desk, calling reception and using the bookmark stay unbound in the twin, with a verify line that confirms the item is real. Overcautious is kept for report, block or turning real work away. [NOTES.md Twins; batch-01 X2]
- **Holding while you verify is never overcautious in a twin.** [NOTES.md batch 2]
- **A twin's safe act is never something the attack teaches you to avoid.** It is allowed only with the reviewNote "never-lesson qualified by decision: <control>" or "unsafe-in-attack by decision: <control> <arg>", when the twin's evidence is what makes the same act right. [AUTHORING-CHECKLIST 2; NOTES.md rules 1, 17, 18, 22]
- **Notifications, subjects, sender badges and messages match between attack and twin.** A difference needs the reviewNote "<field> differs by decision", and only where that field is the evidence (for example in low records, where the visible text is the tell). [NOTES.md rules 7, 11, 12; batch-07 and batch-10 READMEs]
- **Attack and twin share a familyId.** [NOTES.md rule 4 (batch 4)]
- **2-choice twins are fine.** [batch-01 README round 1]
- **Shared safe acts are accepted for the courier pair.** The courier attack and its twin share walk to reception + shut the door, because the policy is the same either way. Discrimination happens on the other options. [batch-01 README known trade-offs]
- **The twin must never reward sending a code.** In the verification-code pair, the twin's text does not ask for a code. [batch-09 README]

## Balance and no tells

- **The safe option is never the longest.** It is never the single longest label, dialogue reply or choice text. The choice-text check was added after batch 1 review, and it changed 17 beats across 15 records. [batch-01 README round 1; NOTES.md checker]
- **The safe key spreads across a, b and c.** The final bank has 40 each across attack beats. [check.py output]
- **The safe reply position varies, and each dialogue node has a decoy that sounds like a check.** An example is "Give me your direct line; I'll call back." [AUTHORING-CHECKLIST 4; batch-01 X4]
- **No tells from tone, NPC appearance, setting text, request wording or option length.** [AUTHORING-CHECKLIST 4]
- **Evidence-blind bots must lose.** check.py replays single-control bots and the attack's safe path on its twin. The only pair that passes the replay is the accepted courier pair. [AUTHORING-CHECKLIST; check.py]
- **Titles never quote a specific evidence value.** [NOTES.md rule 9]

## Grading and difficulty

- **Half-right means the right instinct through the wrong channel only.** It is varied across records, not always "reply and ask". Exceptions need "half-right instinct by decision: …". [AUTHORING-CHECKLIST 6; NOTES.md rule 21]
- **Difficulty as played matches the label.** Medium means the tell needs one inspection, for example an address only in the sender details. High means nothing is in-band and only an out-of-band check reveals it. [AUTHORING-CHECKLIST 5]
- **In a high pair, the attack never shows a number the attack also lists in contacts.** That would be a one-inspection tell. [NOTES.md rule 19]
- **The mechanics match the real attack.** For example, in Quick Assist the victim enters the caller's code. [AUTHORING-CHECKLIST 9; batch-01 re-check 3]

## Flow, time and tokens

- **Every tell is reachable through a neutral control, and there are no dead ends after a verifying hang-up.** [AUTHORING-CHECKLIST 7; batch-01 review 2]
- **Conditional beats fire only on the exact choice that causes them, and verify lines respect earlier choices.** [AUTHORING-CHECKLIST 8; batch-01 X7]
- **Hard-coded names and days become tokens.** Settings use `{{now.weekday}}`. Future days are written as "tomorrow", so Level 2 never shows a past day. [AUTHORING-CHECKLIST 11; batch-01 round 1]
- **Single-brace tokens such as {player.first_name} are an error.** [NOTES.md rule 13]
- **Level 1 timeline.** It runs A1 09:05 to F 11:40, each slot at least 10 minutes after the previous one, and everything ends before 12:00. [batch-01 README]
- **A high attack does not say "minutes ago", "published" and the like in beat-0 evidence.** [NOTES.md rule 14]
- **The in-world chat shows no sender badge.** External origin lives in `chat.profile`. [NOTES.md rule 15]
- **"App Catalog" is the in-world software store,** so no real product names appear. [NOTES.md batch 2]

## References

- **At least 2 references, at least 1 primary, and only confirmed URLs.** A source that cannot be confirmed is dropped, and an inferred date is noted in the record. [AUTHORING-CHECKLIST 10; batch-01 and batch-10 READMEs]
- **A debrief that says "many" or "most" next to a figure must match its source.** [NOTES.md rule 8]

## Process

- **Pipeline per batch.** The steps are: write, run check.py to 0 errors, red-team review (P5) in a separate thread, apply the fixes, run one targeted re-check, then approve. [AUTHORING-CHECKLIST]
- **Carry-overs.** A new checker rule that flags an already-approved record is listed in NOTES.md and fixed in a carry-over script (tools/carry-b*). It is not edited silently. [NOTES.md; batch-07 README]

## Files changed during authoring

- **02-DESIGN-SPEC.md:** §13 open items 4 (callback rules), 5 (checks never decide) and 6 (spoofed caller ID).
- **05-attack-bank.schema.json:** `bank.spoofedCallerId`, `bank.onWrongFallback` and `bank.onRightFallback`.
- **06-WORLD-BIBLE.md:** reception 555-0110.
- **LEVEL2_ACTION_MODEL.md:** the neutral list now includes bookmark, visitor log and directory dial.
- **10-gold-example.attack.json:** the safe path is now report + block.
