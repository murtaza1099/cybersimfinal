# CyberSim attack bank v1

100 attacks + 100 legitimate twins, all `status: approved` (batches 1–10, each red-team reviewed and re-checked).

## Contents
- `bank/records/*.json`: the 200 records (PackScenario v2 + bank block), flattened from batch-01…batch-10.
- `bank-allocation.csv`: the final allocation (100 attacks): scope, difficulty, lever, family, Level 1 slot, chain, onWrong, onRight and both fallbacks. Checked against the records' bank blocks on 10 Dec 2026, and every field matches. Role-scoped rows show the role name, and the records show `scope: role` with `roles: [<role>]`.
- `bank/AUTHORING-CHECKLIST.md`, `bank/NOTES.md`: the authoring rules and the checker rule log.
- `CHANGES.md`: one line per design decision made during authoring.
- Project files changed during authoring: `02-DESIGN-SPEC.md`, `05-attack-bank.schema.json`, `06-WORLD-BIBLE.md`, `LEVEL2_ACTION_MODEL.md`, `10-gold-example.attack.json`.
- `tools/check.py` + `tools/common.py`: the standard checker (common.py loads the allocation CSV). `tools/check-output.txt` is its final run on all 200 records.
- `tools/batch-NN/build.py` and generators, and `tools/carry-b*/`: the scripts that produced each batch and the carry-over fixes. `tools/batch-01/check.py` is the superseded first version of the checker, kept for history.

## Running the checker
check.py has hard-coded paths from the authoring environment. It imports `common` from `/tmp/b1`, reads the schema from `/mnt/project-files/05-attack-bank.schema.json`, and common.py reads `/mnt/project-files/plans/bank-allocation.csv`. Edit those paths, or recreate them, and then run:

    pip install jsonschema
    python3 tools/check.py bank/records

## Final check result
200 records, 0 errors. The 25 warnings are all accepted exceptions:
- 21 twins use "one control with two args" (doing the work in one app).
- 3 attacks have an unreachable `bye` node (it is reached only in the twin).
- The lift-visitor twin node v3 is "safe reply longest" (both replies bind the safe key).

The safe keys are a 40, b 40, c 40. Only the courier pair, an accepted trade-off, shares its safe acts with its twin.
