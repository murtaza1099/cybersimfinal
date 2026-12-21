// L1-UX: help for the office view. A "? Help" button next to EXIT opens a small overlay (how to look around, open
// items, go back, and what the timer and "2 / 6" mean). A one-time hint with 3 tips shows at the start of the first
// run; once dismissed (or once the player has opened something), it does not come back. No attack names here.
import { useEffect, useRef, useState } from 'react'
import { body, cyan, display, mono } from './kit'

export const HINT_KEY = 'cybersim.l1.startHint.v1'
const seen = () => { try { return localStorage.getItem(HINT_KEY) === '1' } catch { return false } }
const markSeen = () => { try { localStorage.setItem(HINT_KEY, '1') } catch { /* storage blocked: hide for this page only */ } }

const chip: React.CSSProperties = {
  position: 'fixed', top: 20, left: 102, zIndex: 300, background: 'rgba(8,12,20,0.88)', backdropFilter: 'blur(8px)',
  border: '1px solid #3a3f4a', borderRadius: 20, padding: '8px 16px', cursor: 'pointer', fontFamily: mono, fontSize: 13, color: '#9ca3af',
}
const key: React.CSSProperties = { fontFamily: mono, fontSize: 13, color: cyan, border: '1px solid rgba(0,240,255,.3)', borderRadius: 4, padding: '1px 6px', marginRight: 8, whiteSpace: 'nowrap' }

export function HelpButton() {
  const [open, setOpen] = useState(false)
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    // Esc closes help first; capture on window, so the EXIT confirm (a document listener) never sees it.
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); setOpen(false) } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open])
  return (
    <>
      <button className="l1-chip" data-testid="help-button" aria-label="Help" aria-expanded={open} onClick={() => setOpen(true)} style={chip}>? HELP</button>
      {open && (
        <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 450, background: 'rgba(3,5,10,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
          <section data-testid="help-overlay" role="dialog" aria-modal="true" aria-label="Help" onClick={(e) => e.stopPropagation()}
            style={{ width: 'min(440px, calc(100vw - 24px))', maxHeight: 'calc(100vh - 24px)', overflowY: 'auto', boxSizing: 'border-box', background: 'linear-gradient(135deg, rgba(8,14,26,.98), rgba(6,10,18,.98))', border: '1px solid rgba(0,240,255,0.25)', borderRadius: 14, color: '#e5e7eb', fontFamily: body, fontSize: 14, boxShadow: '0 32px 80px rgba(0,0,0,.7)' }}>
            <header style={{ display: 'flex', alignItems: 'center', padding: '12px 16px', borderBottom: '1px solid #1a1f2a' }}>
              <span style={{ flex: 1, fontFamily: display, fontSize: 13, letterSpacing: '.12em', color: cyan }}>HOW TO PLAY</span>
              <button ref={closeRef} className="l1-chip" aria-label="Close help" onClick={() => setOpen(false)} style={{ background: 'none', border: '1px solid rgba(0,240,255,0.28)', borderRadius: 6, color: '#cbd5e1', cursor: 'pointer', padding: '5px 10px', fontFamily: mono, fontSize: 13 }}>Close</button>
            </header>
            <ul style={{ listStyle: 'none', margin: 0, padding: '12px 16px 16px', display: 'grid', gap: 10, lineHeight: 1.5 }}>
              <li><span style={key}>Drag</span>Look around the office. Scroll to zoom in a little.</li>
              <li><span style={key}>"?"</span>Click a glowing "?" to open what is happening there: your workstation, your phone, the desk phone, the lift or the door.</li>
              <li><span style={key}>Esc</span>Go back one step (out of a device, back to the office).</li>
              <li><span style={key}>00:00</span>The first time is how long you have been playing. The second is the time in the office.</li>
              <li><span style={key}>2 / 6</span>How many of today's items you have handled, out of today's total. Handled items are struck through on the right.</li>
            </ul>
          </section>
        </div>
      )}
    </>
  )
}

/** The 3-tip hint at the start of the first run (bottom left, does not block the office). */
export function StartHint({ show }: { show: boolean }) {
  const [hidden, setHidden] = useState(seen)
  const wasShown = useRef(false)
  useEffect(() => {
    if (hidden) return
    if (show) wasShown.current = true
    else if (wasShown.current) { markSeen(); setHidden(true) } // seen, then the player opened something
  }, [show, hidden])
  if (hidden || !show) return null
  const dismiss = () => { markSeen(); setHidden(true) }
  return (
    <aside data-testid="start-hint" aria-label="Tips" style={{ position: 'fixed', left: 20, bottom: 24, zIndex: 260, width: 'min(340px, calc(100vw - 40px))', boxSizing: 'border-box', padding: '12px 14px', borderRadius: 12, background: 'rgba(6,10,18,.94)', border: '1px solid rgba(0,240,255,0.3)', color: '#e5e7eb', fontFamily: body, fontSize: 14, boxShadow: '0 16px 40px rgba(0,0,0,.55)', display: 'grid', gap: 8, animation: 'l1CardIn 320ms ease-out both' }}>
      <div style={{ fontFamily: mono, fontSize: 13, color: cyan, letterSpacing: '.1em' }}>TIPS</div>
      <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 4, lineHeight: 1.45 }}>
        <li>Drag to look around. Scroll to zoom.</li>
        <li>Click a glowing "?" to open it.</li>
        <li>Esc goes back. "? Help" (top left) explains the rest.</li>
      </ol>
      <button className="l1-chip" onClick={dismiss} style={{ justifySelf: 'end', background: 'rgba(0,240,255,0.12)', border: `1px solid ${cyan}`, borderRadius: 6, color: '#e5e7eb', cursor: 'pointer', padding: '6px 14px', fontFamily: mono, fontSize: 13 }}>Got it</button>
    </aside>
  )
}
