
## 2026-12 plan (CyberSim Levels 1–2)
Spec and plan live in the web repo (docs/superpowers/…). Unity tasks: D1, D2, D3 (Unity part), D4. Copy docs/PC_SPEC.md from the web repo.
- D1: a player who goes to verify (dials, asks a colleague, replies into a wait/verify dialogue node) must never be auto-failed by the missed-delivery timer. Reproduce it-14-desk-visit-password with the play harness first.
- Reply-chip order is shuffled per beat (seed = sessionId); tests prove every chip still resolves to its bound choice's grade.
- HUD shows elapsed time (mm:ss) and the in-world clock; never a score. Shift end shows Correct/Wrong per scenario, no numbers.
- Joystick only when the device is touch-only (Input.touchSupported && !Input.mousePresent).
- The desktop follows docs/PC_SPEC.md (Windows 11 look); layout changes only, do not change ResolveScenario maths.
- Packs: from D4 on, Assets/StreamingAssets/Packs comes from the web bank via tools/sync_bank_packs.py; never hand-edit them. Server shift packs may carry settings.dayIndex / attackCount / legitCount — honour them when present.
- Never mark a verify step done without its output. If a step cannot run (Editor closed, no WebGL module), say which and why.
