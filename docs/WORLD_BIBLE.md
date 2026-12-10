# World bible

Every scenario is written once with tokens and rendered for the player's real company on the server. A token that
cannot be resolved stops the build; the player never sees `{{`.

## Tokens (the only ones allowed)

| Token | Source | Fallback when empty |
|---|---|---|
| `{{org.name}}` | `organizations.name` | — (required) |
| `{{org.domain}}` | `organizations.domain` | `<name-slug>.example` |
| `{{org.lookalike_domain}}` | generated from domain (one character swapped, or extra hyphen) and forced to end in `.test` | — |
| `{{org.office_city}}` | org settings | "Head office" |
| `{{org.email_suite}}` | org settings (`microsoft` / `google`) | `microsoft` |
| `{{org.chat_app}}` | org settings (`Teams` / `Slack` / `Google Chat`) | `Teams` |
| `{{player.first_name}}` / `{{player.display_name}}` | `profiles.full_name` | "there" / "Employee" |
| `{{player.department}}` | `profiles.department` | role label |
| `{{player.role}}` | training role from `profiles.job_role` | `general` |
| `{{people.<slot>.full_name}}`, `.first_name`, `.email_local`, `.phone` | `organization_people` / `profiles.manager_id` | fixed fictional names per slot (below) |
| `{{now.local_time}}`, `{{now.weekday}}`, `{{now.date}}`, `{{now.fiscal_quarter}}` | simulated clock in `organizations.time_zone` | — |
| `{{vendor.primary.name}}`, `{{vendor.primary.contact}}` | org vendor list (future) | "Northbridge Supplies" / "Megan Patel" |

`<slot>` is one of `manager, ceo, cfo, hr_partner, it_service_desk, finance_approver`.
Legacy tokens `{{org_name}}` and `{{org_domain}}` in imported drafts are accepted and rewritten to the new names by
the importer.

## Fallback people (used only when the org has not filled the slot)

| Slot | Full name | First name | Job title | Phone |
|---|---|---|---|---|
| manager | Sam Carter | Sam | Manager | 555-0141 |
| ceo | Daniel Reyes | Daniel | Chief Executive | 555-0101 |
| cfo | Amira Haddad | Amira | Chief Financial Officer | 555-0102 |
| hr_partner | Nadia Brooks | Nadia | HR Partner | 555-0131 |
| it_service_desk | Service Desk | Service Desk | IT Support | 555-0100 |
| finance_approver | Emily Chen | Emily | Finance | 555-0122 |
| reception | Reception (ground floor) | Reception | Reception & Security | 555-0110 |

This table is the source. `docs/contracts/fallback-people.json` is generated from it (`npm run world:fallbacks`); a test
fails when the two differ. The server's `{{people.*}}` resolver and Unity (copy synced in D4) both read the JSON.

For approved records: attackers use 555-0150–555-0199; real colleagues and official lines 555-0100–555-0149. That split lets the
validator check that "the number the visitor gave" is never a real colleague's number.

## Allowed senders and links

- Domains: `{{org.domain}}`, `{{org.lookalike_domain}}`, `example.com`, `example.org`, `example.net`, `*.test`, `*.invalid`.
- Never a real company as sender. Real products may be *mentioned* only as generic apps ("your authenticator app").
- Brand-like vendors are fictional (Esterfield Bank, Northbridge Supplies, Birchstone Logistics, Harborstone Advisory).

## Time rules

- One simulated clock per session: Level 1 starts 09:00 Monday of the current week in the org's time zone; Level 2 day
  N starts 09:00 on the real current weekday.
- Greetings follow the sim hour (05–11 morning, 12–16 afternoon, 17+ evening).
- Messages never refer to a meeting time already past; "before 3" only before 15:00.
- Taskbar, phone, email timestamps and logs all read the same clock. Device time is never shown.

## Office

Level 1 and Level 2 share one office: open-plan floor, glass door to the lift landing, reception downstairs, server
closet badge-locked, washrooms by the lift, printer bay. Scenarios refer only to these places.

## Privacy

Use only the fields above. Never `age`, `gender`, salary, health, home address or personal contacts. Admins can exclude a
person from being impersonated; the fallback is then used.
