# `content/build/families.json` (written by Task B4, read by the dashboards since Task A6)

```json
{ "version": 1, "ids": { "<emitted attack id>": { "bankId": "<bank id>", "family": "<bank family>" } } }
```

- One entry for **every id that appears in a built pack** (Level 1 and Level 2), including the `<role>-u-<slug>`
  copies of universal attacks and legitimate twins, so any `attackId` recorded by a session resolves.
- `family` is the bank record's `bank.family`, shown to players and org admins as written (keep it readable,
  e.g. "Payment fraud").
- Until B4 the file is the placeholder `{ "version": 0, "ids": {} }`; the dashboards then show the Level 1
  score and band without the per-family list.

The dashboards read per-event results from `level1_results.details` (`version: 2`, written by
`level1-session/finish`): `{ band, events: [{ eventId, attackId, grade, points, correct }] }`, where `correct`
is the server's Correct (value ≥ 1.0) and unanswered events are present as `timeout`.
