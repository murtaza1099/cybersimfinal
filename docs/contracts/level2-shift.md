# Contract S3: Level 2 shift payload (draft)

Status: **draft**. Only the `org` block below is agreed (2026-12-11, Unity hand-off D1 G). The full request/response of
`level2-shift/start`, `/result` and `/session-end` is written in Task D3.

Until D3: the web host adds `org.people` to the static pack from the Edge Function `level2-roster`
(`POST`, JWT required, response `{ "org": { "name", "domain", "people" } }`); `org.domain` stays `<name>.example`.
If that call fails, `org.people` is left out.

## `org` (on every Level 2 session/shift pack)

```json
"org": {
  "name": "Acme Ltd",
  "domain": "acme.example",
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
- `firstName` may be omitted (Unity takes the first word of `fullName`); `jobTitle` may be `""`.
- People an admin excluded from impersonation (WORLD_BIBLE.md, Privacy) are left out. Only the fields above are sent:
  no email, phone, age, gender or other personal data.
- **Same people as the text.** The server renders `{{people.<slot>.*}}` in that pack's scenarios from the same roster.
  For a missing slot both the server resolver and Unity use `docs/contracts/fallback-people.json` (generated from
  WORLD_BIBLE.md, `npm run world:fallbacks`). Unity copies that file in the D4 sync, so names always match.
