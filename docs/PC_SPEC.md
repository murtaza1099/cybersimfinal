# Shared PC specification (Stage 1)

Source: design spec §7a (`docs/superpowers/specs/2026-12-09-cybersim-levels-1-2-attack-bank-design.md`).
Both PCs (Level 1 React, Level 2 Unity) follow this checklist. Parity is checked by screenshot review at
1440×900, not pixel-identical.

## Checklist

### Shell (Windows 11 look and behaviour)
- [ ] Centred taskbar: Start, search, pinned apps.
- [ ] Tray: Wi-Fi, volume, battery, clock. The clock shows the **simulated** clock, never device time.
- [ ] Toasts bottom-right above the taskbar, max 3 stacked, stored in a notification centre.
- [ ] Title bars with minimise / maximise / close.
- [ ] Snap, drag, z-order, Alt-Tab.
- [ ] Right-click menus.
- [ ] File Properties dialog.

### Apps
- [ ] Browser: address bar with padlock and site-info panel.
- [ ] Mail: full header details (From, Reply-To, To, Date, authentication results).
- [ ] Level 1 apps: Mail, Browser, File Explorer, Windows Security, Chat.
- [ ] Level 2 adds: Calendar, role Work app, Authenticator (on phone), Settings; more simultaneous windows and
      background noise.

### Behaviour
- [ ] Same action vocabulary in both PCs (`LEVEL2_ACTION_MODEL.md` in UNITY); neutral controls never resolve a beat.
- [ ] No score, points, `+N pts`, THREAT, INVESTIGATE or attack names before a decision.

### Parity review
- [ ] Same fixture beat rendered in both PCs at 1440×900 matches this checklist: layout regions, fonts, header
      fields, buttons.

### Polish (spec §10)
- [ ] Nothing clipped, overlapping a primary button or off-screen at 1366×768, 1440×900, 1920×1080 × 100/125/150 %.
- [ ] Panel animations ≤ 250 ms, never hiding a primary button; `prefers-reduced-motion` respected.
- [ ] Keyboard and screen-reader access for 2D UI; text ≥ 14 px.
