# Contract: beat and evidence conditions

Status: in force from 11 Dec 2026 (web, after the "content: bank condition fixes" commit).
Parser: `supabase/functions/_shared/conditions.ts`. It is the only parser: the bank build (`scripts/bank/build.ts`)
and the Level 1 server (`level1-session`) both import it. Tests: `conditions.test.ts` (grammar) and
`scripts/bank/build.test.ts` (every condition in the bank parses and refers to real slots, beats, keys and controls).

## Where conditions appear

| Field | Meaning |
|---|---|
| `beats[n].condition` | When beat n plays. |
| `beats[n].supportingData[].condition` | Whether this evidence row is shown in beat n. A row without one is always shown. |

A beat with no `condition`: beat 1 plays when the event starts. Beat n > 1 plays after a beat n−1 choice with
`endsChain: false`; the build writes this out as `beat<n-1> == k || …`. A record's own `condition` wins.

## Grammar

```
condition := and ( "||" and )*
and       := atom ( "&&" atom )*
atom      := "l1." SLOT op KEY                 the player's Level 1 decision at a slot
           | "beat" N op KEY                   the player's decision at beat N of this record (N counts from 1)
           | "beat" N ".open"                  beat N is on screen and not decided
           | "beat" N ".done(" CONTROL ")"     the player used CONTROL during beat N (neutral or deciding)
op        := "==" | "!="
SLOT      := A1 | A2 | A3 | A4 | A5 | B | C | D | E | F
KEY       := a single lower-case letter (a choice key)
CONTROL   := a control from handoff/LEVEL2_ACTION_MODEL.md, e.g. phone.hangup
```

- `&&` binds tighter than `||`. No parentheses and no `!`. Spaces are free.
- `x != k` means exactly `not (x == k)`. It is **true when x is undecided**.
- `l1.<slot>` is the final decision of the event at that slot (for a chain, the key of its last beat).

## Examples (all from the bank)

| Where | Condition | Reads |
|---|---|---|
| `*-admin-pc-alert` beat 1 | `l1.A4 == b` | the A4 consequence, if the player chose b at A4 |
| `*-admin-pc-alert` beat 2 | `l1.D == a && l1.A4 != b` | the D consequence, if D was a and beat 1 did not play |
| `general-inbox-flood-it-call` beat 2, row `verify.1` | `beat1 == c` | the IT ticket exists only if beat 1 was c (report) |
| same, row `verify.1.noTicket` | `beat1 != c` | otherwise the ticket page says there is none |
| `general-inbox-flood-it-call-twin` beat 2 | `beat1.open && beat1.done(phone.hangup)` | the player hung up on beat 1 without deciding it |

## Rules the build enforces

- Every condition parses.
- `beat<N>`: N comes before the beat that holds the condition, and `beat<N> == k` names a choice of beat N.
- `.done(CONTROL)`: CONTROL is in the action vocabulary (deciding or neutral).
- `l1.<slot>`: only in a beat condition (never on an evidence row), only in a record that plays in a Level 1 slot
  after that slot, and for each role the key must be a choice of that role's slot record.
- Slot F attacks carry their own beat conditions. The blueprint F rule ("beat 1 on A4's fully unsafe choices,
  beat 2 on D's") is a cross-check, and the build fails if they differ.
- The old `supportingData` row `trigger.condition` is an error.

## How each side evaluates them

**Level 1 (web server).**
- Starting beat: if beat 1's condition uses only `l1.*` atoms, the event is deferred (`beat: null` in the pack). When
  it opens, the first beat whose `l1.*`-only condition holds plays. If none holds, `otherwise` (the twin) plays.
- Chain: after a decision at beat n, beat n+1 plays when its condition (with `beat*` atoms) holds.
- Evidence rows whose condition is false are removed, and `condition` is never sent to the browser.
- `.open` / `.done` are not supported yet (the browser does not report neutral controls), so the build refuses a
  Level 1 pack that uses them. Today only `general-inbox-flood-it-call-twin` does, and it is not in Level 1.
- While a chain is open, `level1_decisions.choice_key` holds the keys chosen at its earlier beats (`"c"`,
  `"c,a"`). The final decision overwrites it with the key that graded.

**Level 2 (Unity).** Unity evaluates the same grammar. See `docs/HANDOFF-TO-UNITY.md` (11 Dec, conditions) for
what `l1.*` means there.
