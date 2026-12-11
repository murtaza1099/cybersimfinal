// Task C3: a Windows 11 window. Title bar with minimise / maximise / close, drag, snap (left / right edge → half,
// top edge or double-click → maximised), focus on press. Never larger than the desktop.
import { useRef, useState, type ReactNode } from 'react'
import { win } from './theme'

export type Snap = 'left' | 'right' | 'max' | null
export interface WindowState { id: string; title: string; z: number; minimized: boolean; snap: Snap; x: number; y: number; w: number; h: number }

interface Props {
  state: WindowState
  focused: boolean
  icon: ReactNode
  onFocus: () => void
  onClose: () => void
  onChange: (patch: Partial<WindowState>) => void
  children: ReactNode
}

const ctl: React.CSSProperties = {
  width: 46, height: win.titleH, border: 'none', background: 'transparent', color: win.text, cursor: 'pointer',
  fontFamily: win.font, fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center',
}

export function WindowFrame({ state, focused, icon, onFocus, onClose, onChange, children }: Props) {
  const drag = useRef<{ sx: number; sy: number; x: number; y: number; area: DOMRect } | null>(null)
  const [hoverClose, setHoverClose] = useState(false)
  if (state.minimized) return null

  const place: React.CSSProperties =
    state.snap === 'max' ? { left: 0, top: 0, width: '100%', height: '100%' }
      : state.snap === 'left' ? { left: 0, top: 0, width: '50%', height: '100%' }
        : state.snap === 'right' ? { left: '50%', top: 0, width: '50%', height: '100%' }
          : {
              left: `min(${state.x}px, max(0px, calc(100% - ${state.w}px)))`, top: `min(${state.y}px, max(0px, calc(100% - ${state.h}px)))`,
              width: `min(${state.w}px, 100%)`, height: `min(${state.h}px, 100%)`,
            }

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return
    const area = (e.currentTarget.closest('[data-desktop-area]') as HTMLElement | null)?.getBoundingClientRect()
    if (!area) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    const el = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect()
    drag.current = { sx: e.clientX, sy: e.clientY, x: el.left - area.left, y: el.top - area.top, area }
  }
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy
    if (Math.abs(dx) + Math.abs(dy) < 3) return
    onChange({ snap: null, x: Math.max(0, d.x + dx), y: Math.max(0, d.y + dy) })
  }
  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (e.clientX <= d.area.left + 6) onChange({ snap: 'left' })
    else if (e.clientX >= d.area.right - 6) onChange({ snap: 'right' })
    else if (e.clientY <= d.area.top + 4) onChange({ snap: 'max' })
  }

  return (
    <div role="dialog" aria-label={state.title} data-window={state.id} data-focused={focused ? 'true' : 'false'}
      onPointerDown={onFocus}
      style={{
        position: 'absolute', ...place, zIndex: state.z, display: 'flex', flexDirection: 'column', overflow: 'hidden',
        background: win.surface, color: win.text, fontFamily: win.font, fontSize: win.fs,
        border: `1px solid ${focused ? '#4a4a4a' : win.border}`, borderRadius: state.snap ? 0 : 8,
        boxShadow: focused ? '0 12px 40px rgba(0,0,0,0.55)' : '0 6px 20px rgba(0,0,0,0.35)',
      }}>
      <div onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}
        onDoubleClick={() => onChange({ snap: state.snap === 'max' ? null : 'max' })}
        style={{ height: win.titleH, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, paddingLeft: 12, background: focused ? '#2a2a2a' : win.surface, userSelect: 'none', cursor: 'default' }}>
        <span aria-hidden style={{ display: 'inline-flex' }}>{icon}</span>
        <span style={{ flex: 1, fontSize: win.fs, color: focused ? win.text : win.textDim, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{state.title}</span>
        <button aria-label="Minimise" onClick={() => onChange({ minimized: true })} style={ctl}>&#x2013;</button>
        <button aria-label={state.snap === 'max' ? 'Restore' : 'Maximise'} onClick={() => onChange({ snap: state.snap === 'max' ? null : 'max' })} style={ctl}>{state.snap === 'max' ? '❐' : '☐'}</button>
        <button aria-label="Close" onClick={onClose} onMouseEnter={() => setHoverClose(true)} onMouseLeave={() => setHoverClose(false)}
          style={{ ...ctl, background: hoverClose ? '#c42b1c' : 'transparent' }}>✕</button>
      </div>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>{children}</div>
    </div>
  )
}
