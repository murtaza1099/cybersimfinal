# `content/build/families.json` (written by Task B4, read by the dashboards since Task A6)

```json
{ "version": 1, "ids": { "<emitted attack id>": { "bankId": "<bank id>", "family": "<familyLabel>", "familyId": "<bank.family>" } } }
```

- One entry for **every id that appears in a built pack** (Level 1 and Level 2), including the `<role>-u-<slug>`
  copies of universal attacks and legitimate twins, so any `attackId` recorded by a session resolves.
- `family` is the record's readable `familyLabel` (e.g. "Malware follow-up"), shown to players and org admins as
  written; `familyId` is the bank's `bank.family` slug (e.g. `malware_incident`). (B4: `bank.family` is a slug, so the
  readable label is used for `family`, as this contract asks.)
- Written by `npm run bank:build` (version 1). Level 1 ids are bank ids; Level 2 ids are `<role>-u-<slug>` for
  universal records and the bank id for role records.

The dashboards read per-event results from `level1_results.details` (`version: 2`, written by
`level1-session/finish`): `{ band, events: [{ eventId, attackId, grade, points, correct }] }`, where `correct`
is the server's Correct (value ≥ 1.0) and unanswered events are present as `timeout`.
