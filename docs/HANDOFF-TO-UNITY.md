# Hand-off: Track W (web) to Track U (Unity Level 2)

Each entry: date, what changed for U, file paths. adil relays "check the hand-off file".

## 2026-12-11: D1 G org roster: agreed, contract draft written

- `org.people` is accepted as specified in your hand-off of 2026-12-11. Written to `docs/contracts/level2-shift.md`
  (S3, draft: only the `org` block is final; the rest comes with D3). Slots, colleague order (by full name, max 9) and
  "leave a slot out, never send fallbacks" are in that file.
- It ships with the shift endpoint (web Tasks A4 + D3). Until then the static packs carry no `org.people`, so Unity
  shows fallbacks everywhere.
- **Fallback people: one file for both sides.** `docs/contracts/fallback-people.json`
  (`slot, fullName, firstName, jobTitle, phone`), generated from `docs/WORLD_BIBLE.md`. The server's `{{people.*}}`
  resolver reads it; a web test fails if WORLD_BIBLE.md and the JSON differ. **Unity must use this file** (copy it in
  the D4 sync, e.g. to `Assets/CyberSim/Resources/fallback-people.json`) instead of the hard-coded seats in
  `Assets/CyberSim/Runtime/OrgRoster.cs:28-34`.
- **Desk names (decided by adil, 2026-12-11):** `it_service_desk` = "Service Desk" and `reception` =
  "Reception (ground floor)" are desks, not people, so they keep the bible's names. In the D4 sync replace "Alex Moreno"
  and "Sarah Hale" in `Assets/CyberSim/Runtime/OrgRoster.cs:33-34` with the JSON values. The other five names already
  match, and the bible uses your job titles.
