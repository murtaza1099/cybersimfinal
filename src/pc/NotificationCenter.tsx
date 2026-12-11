// Task C3: toasts (bottom-right above the taskbar, at most 3, never over a [data-primary] button: placeToasts) and the
// notification centre that keeps them.
import type { RefObject } from 'react'
import { MAX_TOASTS } from './placeToast'
import { useToastPlacement } from './useToastPlacement'
import { AppIcon } from './icons'
import type { AppId } from './pcContext'
import { win } from './theme'

export interface Note { id: string; eventId: string; app: AppId; title: string; body: string; time: string }

const TOAST = { width: 360, height: 92 }

export function Toasts({ notes, areaRef, onOpen, onDismiss }: { notes: Note[]; areaRef: RefObject<HTMLDivElement>; onOpen: (n: Note) => void; onDismiss: (id: string) => void }) {
  const shown = notes.slice(0, MAX_TOASTS)
  const spots = useToastPlacement(areaRef, shown.map(() => TOAST), 0)
  return (
    <>
      {shown.map((n, i) => {
        const spot = spots?.[i]
        return (
          <div key={n.id} role="status" aria-label={`notification: ${n.title}`} data-toast
            style={{
              position: 'absolute', zIndex: 800, width: `min(${TOAST.width}px, calc(100% - 24px))`, height: TOAST.height, boxSizing: 'border-box',
              ...(spot ? { left: spot.left, top: spot.top } : { right: 12, bottom: 12 + i * (TOAST.height + 8) }),
              display: 'flex', gap: 10, padding: '12px 12px 12px 14px', borderRadius: 8, background: 'rgba(40,40,40,0.98)', border: `1px solid ${win.border}`,
              boxShadow: '0 8px 28px rgba(0,0,0,.55)', fontFamily: win.font, fontSize: win.fs, color: win.text, cursor: 'pointer', transition: 'top 200ms ease, left 200ms ease',
            }}
            onClick={() => onOpen(n)}>
            <AppIcon app={n.app} size={20} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.title}</div>
              <div style={{ color: win.textDim, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', lineHeight: 1.35 }}>{n.body}</div>
            </div>
            <button aria-label="Dismiss" onClick={(e) => { e.stopPropagation(); onDismiss(n.id) }} style={{ alignSelf: 'flex-start', background: 'none', border: 'none', color: win.textDim, cursor: 'pointer', fontSize: win.fs }}>✕</button>
          </div>
        )
      })}
    </>
  )
}

export function NotificationCenter({ notes, onOpen, onClear, onClose }: { notes: Note[]; onOpen: (n: Note) => void; onClear: () => void; onClose: () => void }) {
  return (
    <>
      <div aria-hidden onClick={onClose} style={{ position: 'absolute', inset: 0, zIndex: 900 }} />
      <div role="dialog" aria-label="Notification centre" style={{ position: 'absolute', right: 8, bottom: 8, top: 8, zIndex: 901, width: 'min(380px, calc(100% - 16px))', display: 'flex', flexDirection: 'column', borderRadius: 8, background: 'rgba(36,36,36,0.98)', border: `1px solid ${win.border}`, fontFamily: win.font, fontSize: win.fs, color: win.text }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px' }}>
          <strong>Notifications</strong>
          <button onClick={onClear} style={{ background: 'none', border: 'none', color: win.accent, cursor: 'pointer', fontSize: win.fs }}>Clear all</button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '0 10px 10px', display: 'grid', gap: 8, alignContent: 'start' }}>
          {notes.length === 0 && <div style={{ color: win.textDim, padding: 12 }}>No new notifications</div>}
          {notes.map((n) => (
            <button key={n.id} onClick={() => onOpen(n)} style={{ display: 'flex', gap: 10, textAlign: 'left', padding: 12, borderRadius: 6, border: 'none', background: win.surface2, color: win.text, cursor: 'pointer', fontSize: win.fs, fontFamily: win.font }}>
              <AppIcon app={n.app} />
              <span style={{ flex: 1, minWidth: 0 }}><strong style={{ display: 'block' }}>{n.title}</strong><span style={{ color: win.textDim }}>{n.body}</span></span>
              <span style={{ color: win.textDim }}>{n.time}</span>
            </button>
          ))}
        </div>
      </div>
    </>
  )
}
