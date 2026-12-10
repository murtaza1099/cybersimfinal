# Bank working notes (content rules as applied)

**Rule 4 (revised 9 Dec 2026, decision A: checks never decide).** Decisions are made through real controls and conversation, never answer cards. Every choice key is bound by at least one deciding action or dialogue reply. The safe path has at least 2 distinct *deciding* controls, for example `mail.report` + `mail.block`, `mfa.deny` + `chat.reply.send:thread:service-desk`, or, in a twin, `work.action:PO-2291.order` + `mail.reply.send`.

Checks never decide. `browser.bookmark.open`, `world.visitlog.check`, and `phone.dial` to a directory or official number (555-0100 to 0149) are neutral, like reading, hovering, headers and properties. They show evidence, play the `verify` line and count for `verifyBonus`.

**Twins.** A control that the attack teaches as the right check (hang up and call back, ask the desk, call reception) is never graded overcautious in the twin. It stays unbound and its verify line confirms the item is real. Overcautious is kept for report, block, or turning real work away. The evidence that makes a twin real never rests on caller ID or sender number.

**Spoofed caller ID.** Set `bank.spoofedCallerId: true` and add the reviewNote "spoofed caller ID" when an attack displays a real official number.

**Checker (`bank/tools/batch-01/check.py`).**
- The schema must validate.
- Each beat has exactly one safe choice, and every key is bound.
- No neutral control is bound.
- The safe path has at least 2 deciding (control, arg) pairs. A warning is raised if they share one control.
- The safe label, dialogue reply and choice text are never the single longest.
- Tokens, domains and phone numbers are allowed values, including the spoofed caller ID exception.
- There are no spoiler words in pre-decision text.
- Debriefs are under 60 words.
- The checker also prints an evidence-blind bot table and the safe-reply positions.

**Accepted pattern (re-check 3).** In a twin, "doing the work" in one app may use one control with two arguments. Examples: `work.action:enrolment.confirm` + `enrolment.save`; `browser.page.action:relaunch` + `restore-tabs`; `keep-removed` + `dismiss`. Every page action needs a matching button in the artifact.

## Checker update (batch 2)
- A 555-0100–0149 number is allowed when it is an official line or is listed in that record's beat contacts (e.g. a card issuer, a vendor-master line, a new hire's number on record).
- "App Catalog" is the in-world software store (no real product names).
- (P5 batch 2) Work-app buttons: every work.action:<id>.<verb> needs a record <id> in that beat with actions[].key == verb; attack and twin carry the same button set on shared records. Holding while you verify is never graded overcautious in a twin. check.py now enforces both, flags literal fallback-person phones, and warns on artifact.from that is only a product token.

## check.py additions (batch 4 review)
1. Warning when a twin's safe act (control + arg) equals any unsafe act in its attack. Allow it with a reviewNote "unsafe-in-attack by decision: <control> <arg>" when the twin's evidence is what makes the same act right (approving your own prompt, letting a badged visitor in, IT plugging in a stick listed on your request).
2. Warning when a twin's dialogue reaches a node with no replies and the safe path is dialogue or world only (no work/mail/browser/mfa/files/sms control).
3. Warning when an inspect field matches no supportingData key and no artifact field.
4. Warning when attack and twin familyId differ.
Accepted exception: universal-desk-help-offer-twin world.plug.in (IT-labelled stick listed on the player's own REQ-7204).

## check.py additions (batch 5 review)
5. Warning: a record status of Held, Due today, Listed or Active while a verify.N line that names the record says no, not or nothing.
6. Warning: two acts in one beat with the same control, bound to different choices, whose labels differ by one word or less.
7. Warning: attack and twin notifications differ for the same beat.
8. Warning: a debrief pairs "many", "most" or "much of it" with a figure (check the source says so).
Accepted evidence-based twin exceptions (rule 2): scheduling consent.accept, calendar join, board PR submit, vendor PAY release, law-firm payee change (signed amendment), device-code entry (code from the tablet the player woke), duplicate-invoice pay (ledger shows unpaid).

## check.py additions (batch 6 review)
9. Warning: an attack title quotes a specific evidence value (a time, ID, address or domain from supportingData or inspect).
10. Warning: a dialogue reply dials a number that no node on that path, the artifact or non-verify supportingData has given yet.
11. Warning: artifact.senderBadge or artifact.subject differs between attack and twin. Allow it with a reviewNote "<field> differs by decision".
12. Warning: message differs between attack and twin. Allow it with a reviewNote "message differs by decision".

New-rule warnings on approved batches (left as is; carry-over candidates):
- message differs: the general, finance, hr, it, software-engineer and exec admin-pc twins; the inbox-flood, sso-reenrolment, fake-browser-update and scan-popup twins; the exec late-night-mfa twin.
- artifact.subject differs: the general admin-pc, inbox-flood, fake-browser-update and scan-popup twins.

Accepted evidence-based twin exceptions (rule 2, batch 6):
- procurement payee create (internal profile, approved PR, CB-1311);
- deposit approve (own device, office city, no new rules);
- voicemail request payment (due under contract, office line);
- screening bank update (same address, CB-1290);
- ISP send-up (booked CHG-4410, contract line);
- auditor door hold (player is the host, visit logged);
- USB plug-in at the lab station (open PO-5512, vendor master number);
- contractor device-code entry (code on the player's own console).

Accepted field exception: CEO-reset twin senderBadge (the contact label is the evidence).

## check.py additions (batch 7 review)
13. Error: a single-brace token like {player.first_name} in player-visible text. Watch str.format(), which turns {{…}} into {…}.
14. Warning (heuristic): a high attack whose beat-0 non-verify supportingData says "minutes ago", "hours ago", "published" or "released".
15. Warning: a senderBadge on a pc.chat artifact. The in-world chat shows no badge; external origin lives in chat.profile.
16. Warning: a phone.dial number that appears nowhere in the beat (artifact, supportingData, dialogue, contacts or page).
17. Warning (heuristic): a twin's safe control matches a "never …" or "don't …" lesson in the attack's debrief or teachingPoint. Allow it with the reviewNote "never-lesson qualified by decision: <control>".

New-rule warnings on approved batches (left as is; carry-over candidates):
- software-engineer-take-home-repo-twin (run.execute npm install);
- it-ceo-password-reset-twin (sms.reply.send link-sent);
- it-vendor-swag-usb-twin (world.plug.in lab-station).

Accepted (batch 7): the build-error-clickfix twin (run.execute of the team runbook) and the investor-QR twin (qr.open from IR) are qualified never-lessons.

## check.py additions (batch 8 review)
18. Warning (heuristic): a twin's safe control matches a prohibition in the attack's teachingPoint or debrief ("badge no one", "never sign in", "install only from"). Allow with "never-lesson qualified by decision: <control>".
19. Warning: in a high pair, the attack shows an attacker-range number, while the twin shows a number that the attack also lists in contacts (a one-inspection tell inside the attack).
20. Warning: an email body has [link] text but no supportingData key starting with `link.` (or containing `url`). Allow with "link evidence not needed by decision: beat<N>".
Also: a legitimate-range number outside OFFICIAL and contacts is allowed with "legitimate-range number by decision: 555-01NN" (used for Arden dispatch 555-0140).
Verified: on the pre-fix batch 8, rules 18–20 flag the closet badge-in, the closet 0135 tell and both payroll records.

New-rule warnings on approved batches (left as is; carry-over candidates for the re-check to judge):
- rule 20: finance-admin-pc-alert and software-engineer-admin-pc-alert (+twins): the brackets are alert buttons ([View rule], [Review token]); software-engineer-oauth-security-alert (+twin): [Review activity] has no link target.

## check.py additions (batch 9 review)
21. Warning (heuristic): a half-right choice that forwards to the team, or whose text has no checking or protective word. Allow it with "half-right instinct by decision: …".
22. Warning: lesson text against the twin. It fires when the attack says "hand … to security" but the twin grades `world.hand.over security` as overcautious, or when the attack says "approved list" or "to IT" but the twin's safe path uses `browser.download.run` or a self-service `share`. Allow it with "never-lesson qualified by decision: <control>".
23. Warning: a dialogue on a non-call beat (sms, mail, chat, browser) where a choice-binding `phone.dial` is the only way in, so its replies can't decide the beat.
24. Warning: an attacker-range number used in more than one attack. Allow it with "attacker number shared by decision: 555-01NN".

New-rule warnings on approved batches (left as is; carry-over candidates for the re-check to judge):
- Rule 21:
  - hr-overnight-deposit ("Email the contact address in the request.");
  - it-mfa-push-it-text ("Silence the phone and get on with the queue.");
  - universal-calendar-invite-lure ("Accept it and read the pack later.");
  - universal-courier-server-room beat 2 ("Sign for it and keep it at my desk for IT.").
- Rule 24:
  - 0158: exec-investor-qr-envelope, general-sso-reenrolment-text;
  - 0163: universal-ai-voice-manager-call, universal-scan-popup-payment;
  - 0164: finance-card-fraud-text, it-isp-network-closet;
  - 0169: hr-renewal-callback-text, it-vendor-swag-usb;
  - 0174: it-ceo-password-reset, software-engineer-recruiter-test-text.
