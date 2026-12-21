// L1-UX: what is happening, on the right under the HUD. Up to 3 done items (struck through, ✓, dimmed), then the
// item that was just finished (done style; it slides up and out), then the current item's card (it slides in from the
// right). Positions are fixed so the cards never overlap the HUD. No score, grade or verdict: done means answered.
import { HUD_COMPACT } from '../components/hud/hudLayout'
import { body, cyan, mono } from './kit'

export interface StackItem { id: string; place: string; title?: string; detail?: string }

/** Top of the stack: below the compact HUD box. */
export const STACK_TOP = HUD_COMPACT.top + HUD_COMPACT.height + 8
/** How long a finished item shows in place (struck through) before it moves into the done list. */
export const LEAVE_MS = 1100
const MAX_DONE = 3

if (typeof document !== 'undefined' && !document.getElementById('l1-stack-kf')) {
  const s = document.createElement('style')
  s.id = 'l1-stack-kf'
  s.textContent = `
    @keyframes l1CardIn { from { opacity: 0; transform: translateX(28px) } to { opacity: 1; transform: none } }
    @keyframes l1CardOut { 0%, 55% { opacity: .62; transform: none } 100% { opacity: 0; transform: translateY(-14px) } }
    @keyframes l1DoneIn { from { opacity: 0; transform: translateY(6px) } to { opacity: .8; transform: none } }
    @media (prefers-reduced-motion: reduce) { [data-stack-anim] { animation: none !important } }
  `
  document.head.appendChild(s)
}

const card: React.CSSProperties = {
  boxSizing: 'border-box', width: '100%', padding: '8px 12px', borderRadius: 10, background: 'rgba(6,10,18,.92)',
  border: '1px solid rgba(0,240,255,0.3)', color: '#e5e7eb', fontFamily: body, display: 'grid', gap: 3,
  boxShadow: '0 10px 30px rgba(0,0,0,.45)',
}
const clamp2: React.CSSProperties = { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }

function Card({ it, done }: { it: StackItem; done?: boolean }) {
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: mono, fontSize: 13, color: done ? '#6ee7b7' : cyan, letterSpacing: '.08em' }}>
        {done && <span aria-hidden style={{ fontSize: 13 }}>✓</span>}
        <span>{it.place.toUpperCase()}</span>
      </div>
      <div data-struck={done ? '' : undefined} style={{ display: 'grid', gap: 3, textDecoration: done ? 'line-through' : 'none', textDecorationColor: 'rgba(209,213,219,.7)' }}>
        {it.title && <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.35, ...clamp2 }}>{it.title}</div>}
        {it.detail && <div style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.4, ...clamp2 }}>{it.detail}</div>}
      </div>
    </>
  )
}

export default function ObjectiveStack({ current, leaving, done }: { current: StackItem | null; leaving: StackItem | null; done: StackItem[] }) {
  const shown = done.slice(-MAX_DONE)
  if (!current && !leaving && shown.length === 0) return null
  return (
    <div data-testid="objective-stack" aria-label="Today's items" style={{ position: 'fixed', top: STACK_TOP, right: 12, width: 360, maxWidth: 'calc(100vw - 24px)', zIndex: 150, display: 'grid', gap: 6, pointerEvents: 'none' }}>
      {shown.length > 0 && (
        <ul style={{ listStyle: 'none', margin: 0, padding: '5px 10px', display: 'grid', gap: 2, borderRadius: 8, background: 'rgba(6,10,18,.8)', border: '1px solid rgba(255,255,255,.06)' }}>
          {shown.map((d) => (
            <li key={d.id} data-testid="objective-done" data-stack-anim style={{ fontFamily: body, fontSize: 13, color: '#9ca3af', opacity: 0.8, textDecoration: 'line-through', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', animation: 'l1DoneIn 300ms ease-out both' }}>
              ✓ {d.place}{d.title ? ` · ${d.title}` : ''}
            </li>
          ))}
        </ul>
      )}
      {leaving && (
        <div key={`leave-${leaving.id}`} data-testid="objective-leaving" data-state="done" data-stack-anim role="status" style={{ ...card, opacity: 0.62, borderColor: 'rgba(110,231,183,0.35)', animation: `l1CardOut ${LEAVE_MS}ms ease-in both` }}>
          <Card it={leaving} done />
        </div>
      )}
      {current && (
        <div key={`cur-${current.id}`} data-testid="v2-notice" data-state="current" data-stack-anim role="status" style={{ ...card, animation: 'l1CardIn 320ms ease-out both' }}>
          <Card it={current} />
        </div>
      )}
    </div>
  )
}
