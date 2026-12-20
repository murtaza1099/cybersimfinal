# Contract S3: Level 2 shift payload

Status: **final** (web Task D3, 2026-12-14). The `org` block was agreed on 2026-12-11 (Unity hand-off D1 G) and is
unchanged. Server code: `supabase/functions/level2-shift/` (logic in `handlers.ts`), composer
`supabase/functions/_shared/composer.ts`, tables in `supabase/migrations/0010_level2_shifts.sql`.

## Transport

Edge Function `level2-shift`, `POST`, JWT required (the signed-in player). The web host calls it; Unity never calls the
server. The host posts the `pack` from `/start` to Unity with `cybersim:pack` **unchanged**, and forwards every
`cybersim:result` / `cybersim:session-end` payload to `/result` / `/session-end`. It acknowledges (`result-ack`,
`session-end-ack`) only after the server answered 200.

Errors: `{ "error": "<code>" }` with 400 `bad_request | unknown_scenario | unknown_choice`, 401 `unauthorized`,
403 `no_profile | level2_locked | no_org`, 404 `shift_not_found`, 500 `content_error | answer_key_missing |
server_error`, 503 `content_unavailable | busy`.

Flag: the host uses this endpoint only with `VITE_LEVEL2_SERVER_SHIFTS=true` (off until D4 + E1, spec §10a). Otherwise
it sends the static role pack (`public/level2/StreamingAssets/Packs/<role>.json`) as before, with no `org.people`, and
results are not stored (the browser may not write them since Task A1). DB rollback: `supabase/rollback/0010_down.sql`.

## `POST level2-shift/start`

Request body: `{}`. Response:

```json
{ "shiftId": "<uuid>", "shiftDate": "2026-12-14", "dayIndex": 3, "pack": { /* SessionPack below */ } }
```

- **One shift per player and calendar date in `organizations.time_zone`** (default `Asia/Karachi`). A second start the
  same date (refresh, second tab, Unity Retry) returns the same `shiftId` and the identical pack. At 00:00 org time a
  new shift starts; `dayIndex` counts the player's shifts from 1.
- `403 level2_locked` until Level 1 unlocked Level 2 (`profiles.level >= 2`).

### Pack (Unity `SessionPack`, contract v1)

| Field | Value |
|---|---|
| `contractVersion`, `level` | `1`, `2` |
| `sessionId` | the `shiftId` (stable for the whole day) |
| `saveKey` | `l2.<user id>` (unchanged rule) |
| `packVersion` | `bank-<role>-v1+shift-<dayIndex>` |
| `player` | `roleKey`, `roleLabel`, `displayName`, `firstName`, `email` |
| `org` | `name`, `domain`, `emailSuite`, `chatApp`, `externalTagging`, `currency`, `people` (below) |
| `settings` | the role pack's settings **plus** `dayIndex`, `attackCount: 7`, `legitCount: 3` (was 5 + 3 until 2026-12-18) |
| `scenarios` | exactly **10**: 7 attacks (channel of the first beat: 2 email, 2 in person, 1 phone call, 1 SMS, 1 web; no chat or USB attack) + 3 legitimate, in a random order, ids as in the B4 role packs (`<role>-…`) |

Scenarios are the B4 Level 2 records (`content/attack-bank/build/level2/<role>.json`, `PackScenario` v2) **that Unity
ships** (Task D4: `content/attack-bank/unity-gate.json` lists what Unity's content gate left out at a given Unity commit;
`npm run bank:unity-gate` then `npm run bank:build` keep `_shared/level2-packs.json` to the shipped set, so a server shift
never contains a scenario Unity's sync refused). A callback whose target is left out takes the fallback rule. Three
changes:

1. **Every `{{token}}` is resolved** for this player (`docs/WORLD_BIBLE.md`); no `{{` reaches Unity.
2. **Choice keys are re-mapped per beat and per shift** (the safe choice moves). Each beat's `choices` are sorted by the
   new key; `actions[].choiceKey`, `beats[n].condition` and `supportingData[].condition` atoms `beat<N> == <key>` use the
   new keys (`l1.*` atoms keep Level 1 keys and stay ignored in Level 2). The flat `choices` / `supportingData` still
   copy beat 1. `grade`, `halfRight`, `endsChain`, `outcome`, `reaction` stay, so Unity plays consequences locally —
   but the server **re-grades** every result against its own copy; client grades are ignored.
3. The `bank` block keeps `status, scope, difficulty, lever, family, channels, level1Slot, twinId, twinOf, roles, bankId,
   spoofedCallerId`. Dropped: `references` and `mitre` (research links to real websites), `whyThisRole`, `importedFrom`,
   `onWrong`, `onRight`, `onWrongFallback`, `onRightFallback` (the server picks callbacks).

Composition (spec §9, §13.4): 1–2 callbacks (`onWrong` after a wrong answer, `onRight` after a right one, from the
latest shift, or from Level 1 before the first shift; a seen target uses its fallback, then an unseen attack one step
harder, same family first, else same lever), 2 weak spots (lowest-skill families), breadth for the rest, 3 legitimate
from distinct families. At most **2 email attacks** (`medium: PC_EMAIL`). No record is repeated while the pool at that
difficulty has an unseen one; then the oldest-seen comes first. Staircase per family: start from the Level 1 band
(Beginner/Developing → low, Proficient → medium, Advanced → high), up after 2 correct in a row, down after 1 wrong.
A callback's result does not move its family's staircase.

### `org` (on every Level 2 shift pack)

```json
"org": {
  "name": "Acme Ltd",
  "domain": "acme.com",
  "people": [
    { "slot": "manager",   "fullName": "Hannah Ortiz", "firstName": "Hannah", "jobTitle": "Operations Manager" },
    { "slot": "ceo",       "fullName": "Omar Siddiqui", "firstName": "Omar",  "jobTitle": "Chief Executive" },
    { "slot": "colleague", "fullName": "Tom Reid",     "firstName": "Tom",    "jobTitle": "Analyst" },
    { "slot": "colleague", "fullName": "Priya Shah",   "firstName": "Priya",  "jobTitle": "" }
  ]
}
```

Rules:

- `slot` is one of `manager`, `ceo`, `cfo`, `hr_partner`, `it_service_desk`, `finance_approver`, `reception`,
  `colleague`. Each non-colleague slot appears at most once.
- **Only real people from the org.** Sources: `profiles.manager_id` (manager), `organization_people` (named slots),
  other profiles in the player's org (colleagues). A slot with nobody is **left out**; the server never sends fallbacks.
- `colleague` entries: at most 9, never the player, never a person already in a named slot, ordered by
  `full_name`, then `id` (stable across shifts; Unity fills its colleague desks in this order). Empty `colleague` list =
  the desks keep their scene names.
- `firstName` is always set; `jobTitle` may be `""`.
- People an admin excluded from impersonation (WORLD_BIBLE.md, Privacy) are left out. Only the fields above are sent:
  no email, phone, age, gender or other personal data.
- **Same people as the text.** The server renders `{{people.<slot>.*}}` in that pack's scenarios from the same roster.
  For a missing slot both the server resolver and Unity use `docs/contracts/fallback-people.json` (generated from
  WORLD_BIBLE.md, `npm run world:fallbacks`). Unity copies that file in the D4 sync, so names always match.

### Domain and links (decided 2026-12-11)

- `org.domain` is the org's real `organizations.domain`; without one, `<org name letters and digits>.example`.
- **No in-game link may open a real website.** Every link in a pack is display text for an in-game page: a beat's
  `page` always has a `template` from `docs/LEVEL2_ACTION_MODEL.md` (`article, login, mfa-code, oauth-consent,
  device-code, verify-human, download, linkedin-message, windows-update, portal, qr`), and every URL in the pack is on
  the org domain, a look-alike `*.test`, or a reserved name (`example.com|org|net`, `*.test`, `*.invalid`, `*.example`).
  The server refuses to build a pack that breaks this (`500 content_error`). Unity must render `page.url` and URLs in
  text as labels and never call `Application.OpenURL` or navigate for them; as a second guard the web host replaces the
  Level 2 iframe's `window.open` so only same-origin pages can open.

## `POST level2-shift/result`

Request: the `cybersim:result` payload (`ScenarioResult`). The server reads only:

| Field | Use |
|---|---|
| `clientAttemptId` | idempotency key (a replay answers 200 and changes nothing) |
| `sessionId` | the `shiftId`; must be the caller's shift |
| `scenarioId` | a scenario of that shift |
| `choiceKey` | the key **as shown in the pack** |
| `beat` (optional, new) | 0-based index of the beat the decision was made in. Without it the server takes the first beat where that key ends the chain (`endsChain != false`, or the last beat). Send it for chains. |

Everything else (`grade`, `correct`, `isAttack`, timestamps, `state`) is stored as the raw payload (≤ 8 KB) and
ignored. Response: `{ "ok": true }` — no grade goes back to the browser. The server writes `level2_results` with its
own `grade` (`safe | partial | unsafe | overcautious`; `unsafe` + `halfRight` → `partial`) and `correct` (`grade ==
safe`), and moves `skill_state` for non-callback attacks.

## `POST level2-shift/session-end`

Request: the `cybersim:session-end` payload. Read: `sessionEndId` (idempotency key), `sessionId` (the `shiftId`),
`reason` (≤ 32 chars), `durationSeconds` (clamped 0–86 400). `played`/`safe` are recomputed from the server's results.
Response — the shift summary, Correct/Wrong per scenario, no numbers:

```json
{ "shiftId": "<uuid>", "dayIndex": 3,
  "scenarios": [ { "scenarioId": "finance-…", "kind": "attack", "title": "…", "correct": false, "debrief": "…" } ] }
```

`correct` is `null` for a scenario without a result. Recorded once in `level2_sessions` (with `shift_id`).
