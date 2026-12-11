# Level 1 role pack (server content) — contract

Status: consumed by `supabase/functions/level1-session` since Task A5; **produced by Task B4**.
Types: `supabase/functions/level1-session/handlers.ts` (`Level1RolePack`, `ContentEvent`, `ContentRecord`, `ContentBeat`).
Example: `supabase/functions/level1-session/handlers.fixture.ts`.

## Where it lives

`supabase/functions/_shared/level1-packs.json` = `{ "version": <n>, "roles": { "<role>": Level1RolePack } }`.
Edge Functions can only bundle files inside `supabase/functions`, so B4 writes it there (a generated copy, with a
test that it equals `content/build/level1/<role>.json`). Until then it holds `"roles": {}` and `start` answers
`503 content_unavailable`.

## Shape

- `Level1RolePack { role, events: ContentEvent[] }`: events in play order. Everyone in a role gets the same list.
- `ContentEvent { eventId, slot: "A1".."F" | null, record, otherwise? }`: `slot` is null for legitimate events.
  `otherwise` (slot F only) is the legitimate twin that plays when no conditional beat applies.
- `ContentRecord { id, isAttack, difficulty, title, debrief, setting, message, beats }`: tokens unresolved
  (`{{...}}`); the server resolves them. No `grade` / `outcome` (those go into `attack_answer_keys`).
- `ContentBeat`: the bank beat (`when, host, medium, trigger, notification, artifact, npc, supportingData, inspect,
  records, contacts, files, dialogue, verify, actions, choices`) plus an optional `condition`:
  - `{ "after": "previous", "choiceKeys": [...] }` on beat N>0 of a chain: it plays when beat N−1 was decided with
    one of these keys (the bank's `endsChain: false` choices).
  - `{ "after": "<slot>", "choiceKeys": [...] }` on slot F beats: it plays when the decision at that slot used one
    of these keys. The first matching beat wins (A4 before D); none matches → `otherwise` plays.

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
