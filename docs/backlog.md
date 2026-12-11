# Backlog from the 9 Dec 2026 playtest and code review

Work top-down. Items marked (plan Xn) are covered by a plan task; do them there.

## P0 — wrong grades, stuck players, security
- [ ] Employees can set their own role / org / XP; sign-up metadata sets role; clients write points/results (plan A1)
- [ ] Access-key login has no server-side rate limit; key-login source not in repo (plan P1, A3)
- [ ] Level 2 it-14: going to verify ends COMPROMISED (plan D1)
- [ ] Level 2 debrief close button unreachable at 125 % scaling (plan D1)
- [x] Level 1 SMS: RETURN TO OFFICE renders behind the phone overlay; player stuck (C5: one neutral step at z 300 above every device; Playwright elementFromPoint test)
- [ ] Level 1 PC debrief: inspection bonus lost to the 550 cap (plan A2/A5 replace client scoring; C5 removed the in-play debrief, v1's local score remains until E1)
- [ ] Level 2 safe choice is key "a" in 152/161 beats (plan D1 shuffle, B1 validator, D3 key remap)
- [ ] Level 2 completes on "pack-exhausted"; replays re-grant full XP (plan A5, D3)

## P1 — world consistency and layout
- [ ] One sim clock: no device time on taskbar/phone/logs; greeting/weekday from sim clock (plan C2)
- [ ] TechCorp vs org name; "Ggg" casing; "Murtaza'S PC"; caller says "Am I speaking with you" (plan C2, A4)
- [ ] Counts: intro says 8 threats, dashboard 7, HUD 6 (plan C2/C5)
- [ ] One USB label; malware scenario respects whether the USB was plugged in (plan C4 slot F)
- [ ] NPC identity: label "Jessica · HR" vs speaker "Casey Rowe" vs host "Priya · IT" (Unity, add to D1)
- [ ] Overlaps: ~~ARIA bubble over BEGIN~~ (C3: ARIA moves up past any `[data-primary]`, scene suite); ~~toasts over REPORT PHISHING~~ (C3); Level 2 dialogue over objective panel; page DASHBOARD button over Unity HUD (plan C3, D2)
- [ ] Fake desktop clipped below ~900 px and at 125/150 %; hotspots D and F off-screen in narrow windows (plan C3; add camera framing test)
- [ ] Unity joystick on touch laptops (plan D1)
- [ ] Dashboard: "Mission active Level 1" after Level 2; Level 3 state; "Data Handling ✓" but badge locked; blank panel; right panel clipped (plan A6)
- [ ] Locked desktop icons (Chrome) give no feedback (plan C3)
- [x] Notifications replay on PC reopen; phone buzz 3–4 times (plan C1, 11 Dec: PC session survives close/reopen, toast latch in pcStore, objective cues one-shot per play; prop buzz already latched in gameStore)
- [x] PC toast covers the primary button of the open app ("REPORT PHISHING" in Outlook) at every size (seen in C1 screenshots, tmp/visual/C1) — fix in plan C3 (user decision, 11 Dec). *Done C3: toasts move clear of every `[data-primary]` (src/pc/placeToast.ts), v1 and the new PC; tests/visual/pc.spec.ts at 9 viewports.*
- [x] PC frame is a fixed 580 px tall: at 1366×768 / 150 % its title bar and taskbar are off-screen (seen in C1 screenshots) — fix in plan C3 (user decision, 11 Dec). *Done C3: frame and app windows are clamped to the viewport.*
- [ ] Level 1 scene needs drei's "apartment" HDR from raw.githack.com at run time; when that host fails the scene shows "Simulation failed to load" (C1 repro on this machine). Ship the HDR in public/. *Done C3: public/hdri/lebombo_1k.hdr (Poly Haven, CC0), `<Environment files=…>`.*

## P2 — realism and learning
- [x] Remove spoilers: THREAT/INVESTIGATE tags, attack-named titles, "spoofable"/"Caller ID may be spoofed" labels, fake sites explaining their tells (C2, 11 Dec; also Task Manager red rows, look-alike verdict on link hover, red-flag briefings)
- [x] External-sender banner appears only on attacks, because v1 has no legitimate external mail. *Done C3 (user, 11 Dec): banner = sender domain ≠ org domain, never `isAttack`; v1 gains an ordinary supplier remittance mail; the new PC uses the same rule (`isExternalSender`).*
- [x] Intro still frames the day as "Eight threat actors… 8 threats active": tells the player how many attacks there are. *Done C3 (user, 11 Dec): no count in the intro (test in src/test/noSpoilers.test.tsx).*
- [ ] Binary choices in USB/vishing/delivery → action model with partial + overcautious (bank + C4)
- [ ] Legitimate items graded (overcautious costs) (plan A2)
- [x] Remove "decision time vs industry median" (C5: the in-play PC debrief is gone)
- [ ] One taxonomy across dashboard, Level 1, Level 2 (bank families; plan A6)
- [ ] Technical accuracy: mstsc shows no 9-digit code (bank polish)
- [ ] Real brands (DHL, Docusign, Microsoft-styled popup) → fictional (bank polish)
- [ ] Accessibility: keyboard/screen reader for emails, icons, hotspots; text ≥ 14 px (plan C3)
- [ ] Level 2 waypoint to "your desk"; tutorial pauses scenario timers; name labels scale with distance (Unity, after D2)
- [ ] v1 pre-decision hints still in source data (OutlookApp `domainTip`/`domainOk` fields, now not rendered); C5 neutralised the rendered ones it touched (Outlook details, Defender "why pay", Browser "however" line, .xlsm details). v1 is removed after E1.
- [ ] v1 Dialer: declining the call at the ringing screen records nothing and leaves the objective open (pre-existing)
