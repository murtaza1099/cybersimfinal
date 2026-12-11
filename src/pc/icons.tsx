// Task C3: simple Windows 11-style glyphs (inline SVG, no third-party artwork).
import type { AppId } from './pcContext'

const box = (bg: string, glyph: JSX.Element, size = 20) => (
  <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden>
    <rect x="1" y="1" width="18" height="18" rx="4" fill={bg} />
    {glyph}
  </svg>
)

export const AppIcon = ({ app, size = 20 }: { app: AppId; size?: number }) => {
  switch (app) {
    case 'mail': return box('#0f6cbd', <path d="M5 7h10v7H5z M5 7l5 4 5-4" fill="none" stroke="#fff" strokeWidth="1.3" />, size)
    case 'browser': return box('#1b8a5a', <><circle cx="10" cy="10" r="5" fill="none" stroke="#fff" strokeWidth="1.3" /><path d="M5 10h10 M10 5c2 2 2 8 0 10 M10 5c-2 2-2 8 0 10" fill="none" stroke="#fff" strokeWidth="1" /></>, size)
    case 'files': return box('#c19c00', <path d="M5 7h4l1 1h5v6H5z" fill="#fff" />, size)
    case 'security': return box('#2b5797', <path d="M10 4l5 2v4c0 3-2 5-5 6-3-1-5-3-5-6V6z" fill="none" stroke="#fff" strokeWidth="1.3" />, size)
    case 'chat': return box('#5b5fc7', <path d="M5 6h10v6H9l-3 2v-2H5z" fill="#fff" />, size)
  }
}

export const StartIcon = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
    {[[1, 1], [11, 1], [1, 11], [11, 11]].map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width="8" height="8" rx="1" fill="#4cc2ff" />)}
  </svg>
)

export const Glyph = ({ d, size = 18 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden><path d={d} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
)
