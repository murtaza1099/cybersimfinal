# Shared PC specification (Stage 1)

Source: design spec §7a (`docs/superpowers/specs/2026-12-09-cybersim-levels-1-2-attack-bank-design.md`).
Both PCs (Level 1 React, Level 2 Unity) follow this checklist. Parity is checked by screenshot review at
1440×900, not pixel-identical.

## Checklist

### Shell (Windows 11 look and behaviour)
- [x] Centred taskbar: Start, search, pinned apps. *(React: `src/pc/Taskbar.tsx`, C3)*
- [x] Tray: Wi-Fi, volume, battery, clock. The clock shows the **simulated** clock, never device time. *(React: `useSimClock`)*
- [x] Toasts bottom-right above the taskbar, max 3 stacked, stored in a notification centre. A toast never covers a
      `[data-primary]` control: it moves up past it, else left of it (`src/pc/placeToast.ts`, C3).
- [x] Title bars with minimise / maximise / close.
- [x] Snap (drag to the left/right edge = half, top edge or double-click = maximised), drag, z-order, Alt-Tab.
- [x] Right-click menus (desktop; files: Open, Delete, Report to IT, Properties).
- [x] File Properties dialog: full name with extension (the list hides known extensions, as Windows does).

### Apps
- [x] Browser: address bar with padlock and site-info panel; bookmarks bar; downloads; "Report unsafe site" menu.
- [x] Mail: header details (From, Reply-To, To, Date, plus the beat's sender rows). Authentication results: only when
      content supplies them (no bank record does yet).
- [x] Level 1 apps: Mail, Browser, File Explorer, Windows Security, Chat. Work records (`records`, app `work`) show on
      the company intranet page in the Browser; pop-ups (`pc.popup`) are their own windows; Run (Win+R) for `run.execute`.
- [ ] Level 2 adds: Calendar, role Work app, Authenticator (on phone), Settings; more simultaneous windows and
      background noise.

### Behaviour
- [x] Same action vocabulary in both PCs (`LEVEL2_ACTION_MODEL.md` in UNITY); neutral controls never resolve a beat.
      React: `src/pc/actions.ts` (`matchAction`), parity cases from `CyberSimActionTests.cs`; the decisive list is
      Unity's `PackControls.Decisive`; decision A checks (bookmark, visitor log, dial to 555-0100..0149) never decide.
- [x] No score, points, `+N pts`, THREAT, INVESTIGATE or attack names before a decision (`src/pc/PcDesktop.test.tsx`).

### Parity review
- [ ] Same fixture beat rendered in both PCs at 1440×900 matches this checklist: layout regions, fonts, header
      fields, buttons.

### Polish (spec §10)
- [x] Nothing clipped, overlapping a primary button or off-screen at 1366×768, 1440×900, 1920×1080 × 100/125/150 %
      (`tests/visual/pc.spec.ts`).
- [ ] Panel animations ≤ 250 ms, never hiding a primary button; `prefers-reduced-motion` respected.
- [ ] Keyboard and screen-reader access for 2D UI; text ≥ 14 px. *(React PC: text ≥ 14 px checked by the visual suite;
      windows, tabs, menus and toasts carry roles and names; full keyboard pass not done.)*

## Where checks show (React PC, C3)

A `verify.N` row is a check, never a decision. Its label says where the player finds it (`src/pc/checks.ts`):
"(bookmark)" → Browser bookmarks bar; "protection" → Windows Security, Protection history; "Chat with …" / "internal
chat" → Chat (ask the colleague); a phone number or "(you dial)" → the desk phone (not on the PC); anything else → a
tile on the company intranet page. Opening one reports `verify.N` through `onInspect`; the server counts only real tells.

## Open for parity (Unity)

- Same fixture beat at 1440×900 in both PCs: not reviewed yet (needs a Unity capture; no Unity work in C3).
