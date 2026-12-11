// Task C3: Windows 11 (dark) look for the PC. Every text ≥ 14 px (spec §10).
import type { CSSProperties } from 'react'

export const win = {
  font: "'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif",
  mono: "'Cascadia Mono', 'JetBrains Mono', monospace",
  desktop: 'linear-gradient(160deg, #0b2a4a 0%, #0a1b33 45%, #101827 100%)',
  surface: '#202020',
  surface2: '#2b2b2b',
  surface3: '#323232',
  border: '#3a3a3a',
  text: '#f3f3f3',
  textDim: '#c5c5c5',
  accent: '#4cc2ff',
  accentText: '#04121c',
  warnBg: '#433519',
  warnText: '#fce100',
  taskbarH: 48,
  titleH: 40,
  fs: 14,
  fsTitle: 16,
} as const

export const button = (primary = false): CSSProperties => ({
  minHeight: 32, padding: '6px 14px', borderRadius: 4, cursor: 'pointer', fontFamily: win.font, fontSize: win.fs,
  border: `1px solid ${primary ? win.accent : win.border}`,
  background: primary ? win.accent : win.surface3, color: primary ? win.accentText : win.text,
})

export const text = (extra: CSSProperties = {}): CSSProperties => ({ fontFamily: win.font, fontSize: win.fs, color: win.text, ...extra })

/** Glyph paths (20×20) for `Glyph` in icons.tsx. */
export const G = {
  search: 'M8.5 3.5a5 5 0 1 1 0 10 5 5 0 0 1 0-10z M12.2 12.2L16.5 16.5',
  wifi: 'M3 8c4-4 10-4 14 0 M5.5 10.5c2.6-2.6 6.4-2.6 9 0 M8 13c1.1-1.1 2.9-1.1 4 0 M10 15.5h0',
  volume: 'M4 8h3l4-3v10l-4-3H4z M14 7.5c1.3 1.4 1.3 3.6 0 5',
  bell: 'M10 3c-3 0-4.5 2.2-4.5 5v3L4 13.5h12L14.5 11V8C14.5 5.2 13 3 10 3z M8.5 15.5c.4 1 2.6 1 3 0',
  lock: 'M6 9V7a4 4 0 0 1 8 0v2 M5 9h10v8H5z',
  info: 'M10 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14z M10 9v4.5 M10 6.5h0',
  more: 'M5 10h0 M10 10h0 M15 10h0',
  back: 'M12.5 4.5L7 10l5.5 5.5',
  reload: 'M15 6.5A6 6 0 1 0 16 11 M15 3v3.5h-3.5',
  bin: 'M5 6h10 M8 6V4h4v2 M6 6l1 10h6l1-10',
  pc: 'M3 4h14v9H3z M7 16h6 M10 13v3',
  drive: 'M3 7h14v6H3z M13.5 10h0',
  folder: 'M3 6h5l1.5 1.5H17V15H3z',
  download: 'M10 3v9 M6 8.5L10 12.5 14 8.5 M4 15.5h12',
}
