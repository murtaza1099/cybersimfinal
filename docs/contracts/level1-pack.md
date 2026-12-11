# Level 1 role pack (server content) — contract

Status: consumed by `supabase/functions/level1-session` since Task A5; **produced by Task B4** (`npm run bank:build`,
`scripts/bank/build.ts`, blueprint `content/attack-bank/blueprints/level1.json`).
Types: `supabase/functions/level1-session/handlers.ts` (`Level1RolePack`, `ContentEvent`, `ContentRecord`, `ContentBeat`).
Example: `supabase/functions/level1-session/handlers.fixture.ts`.

## Where it lives

`supabase/functions/_shared/level1-packs.json` = `{ "version": <n>, "roles": { "<role>": Level1RolePack } }`.
Edge Functions can only bundle files inside `supabase/functions`, so B4 writes it there (a generated copy, with a
test that it equals `content/build/level1/<role>.json`). `"version": 1` since B4 (all six roles).

## Shape

- `Level1RolePack { role, events: ContentEvent[] }`: events in play order. Everyone in a role gets the same list.
- `ContentEvent { eventId, slot: "A1".."F" | null, record, otherwise? }`: `slot` is null for legitimate events.
  `otherwise` (slot F only) is the legitimate twin that plays when no conditional beat applies.
- `ContentRecord { id, isAttack, difficulty, title, debrief, setting, message, beats }`: tokens unresolved
  (`{{...}}`); the server resolves them. No `grade` / `outcome` (those go into `attack_answer_keys`).
- `ContentBeat`: the bank beat (`when, host, medium, trigger, notification, artifact, npc, supportingData, inspect,
  records, contacts, files, page, dialogue, verify, actions, choices`) plus an optional `condition`. `choices` keep
  only `key, text, reaction`. `page` (browser beats) was added in B4 and is sent like the other play fields.
  - `{ "after": "previous", "choiceKeys": [...] }` on beat N>0 of a chain: it plays when beat N−1 was decided with
    one of these keys (the bank's `endsChain: false` choices).
  - `{ "after": "<slot>", "choiceKeys": [...] }` on slot F beats: it plays when the decision at that slot used one
    of these keys. The first matching beat wins (A4 before D); none matches → `otherwise` plays.
  - Sources, in order: a bank `supportingData` row `{ "key": "trigger.condition", "value": "<previous|A1..F>:<key>[,<key>]" }`
    (e.g. `A4:b`; stripped from every output, so the player never sees it); for slot F, the blueprint rule
    (beat 0 after A4, beat 1 after D, on that slot's fully unsafe choices = `grade: unsafe` without `halfRight`); else
    the previous beat's `endsChain: false` choices. No bank record uses `trigger.condition` yet.
  - The build fails on `Condition only in reviewNotes: <id>` (a review note describes a condition no field carries)
    unless `acceptedConditionGaps` in the blueprint names the record; accepted gaps are listed in
    `content/attack-bank/build/REPORT.md`.

## Events per role (B4)

15 events in time order: the 10 slots A1–F plus 5 legitimate events. These are approved twins of **other** attacks
(universal or the same role, never a twin of one of the role's slot attacks, so no item appears twice; user decision,
11 Dec), each playing on its own channel, which must be a Level 1 place. They are listed per role in the blueprint and
moved to a free time (09:30, 10:03, 10:40, 10:50, 11:30). hh:mm values in a moved twin's text from 2 h before to 1 h
after its original time move by the same amount. Event id = bank id.

## Answer keys

`attack_answer_keys(attack_id, beat, choice_key, grade, outcome)`, one row per choice of every beat of every
record (twins included). `grade` ∈ `safe | partial | unsafe | overcautious`; a bank choice with `grade: unsafe,
halfRight: true` is seeded as `partial`.

## What the browser receives

`start` → `{ sessionId, pack: { version: 1, role, startedAt, events: [{ eventId, slot, setting, message, beat }] } }`.
`beat` keeps only the play fields above; actions become `{ id, control, arg, label, lines }` with `id` re-mapped
per session (dialogue `replies[].action` too). Never sent: choices, grades, outcomes, `inspect`, `condition`,
`isAttack`, `difficulty`, `title`, `debrief`. Slot F has `beat: null` until `open` returns it.

Real tells for the verify bonus: `inspect[].field` and `supportingData` keys starting with `verify.`.
