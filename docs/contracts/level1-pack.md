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
  - `condition` is a string in the grammar of `docs/contracts/conditions.md` (one parser, `_shared/conditions.ts`):
    `l1.A4 == b`, `beat1 == c`, `l1.D == a && l1.A4 != b`. With only `l1.*` atoms it picks the starting beat of a
    deferred event (slot F; first match wins, none → `otherwise`). With `beat*` atoms it continues a chain.
  - Sources: the bank beat's own `condition`; else, on beat N>1, the previous beat's `endsChain: false` choices
    (`beat<N-1> == k || …`). Slot F attacks must carry their own; the blueprint F rule is a cross-check.
  - `supportingData[].condition` (same grammar, `beat*` atoms only): the server sends the row only when it holds.
  - The build fails on `Condition only in reviewNotes: <id>` (a review note describes a condition no field carries)
    unless `acceptedConditionGaps` in the blueprint names the record. Since 11 Dec none is accepted.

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

Real tells for the verify bonus: `inspect[].field` and the keys of the shown `supportingData` rows starting with `verify.`.
While a chain is open, the decision row's `choice_key` holds the keys chosen at its earlier beats (`"c"`, `"c,a"`).

## World and clock (Task C2)

`world` → `{ org: { name, domain, officeCity, timeZone, emailSuite, chatApp }, player: { firstName, displayName,
department }, clock: { simStart, timeZone, localTime, weekday, date } }`. Read-only, creates no session; for the UI
chrome (intro, inbox, intranet, taskbar). No people, look-alike domain or phone numbers.

`simStart` follows WORLD_BIBLE: 09:00 on Monday of the current week, org time zone (of the open session's start,
else now); `_shared/world.ts` `level1SimStart`. Since C2 the `{{now.*}}` tokens of a session pack resolve to the
same instant, not the server's real time. The browser's one clock (`src/world/useWorld.ts`) starts there, ticks in
real time and only jumps forward to an objective's time; taskbar, phone, HUD and logs all read it.

