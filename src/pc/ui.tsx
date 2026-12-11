// Task C3: small building blocks shared by the PC apps. Text is ≥ 14 px everywhere.
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { button, win } from './theme'
import { usePc } from './pcContext'

/** A button. `primary` marks an action control: toasts never cover it ([data-primary]). */
export function Btn({ primary, accent, children, style, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean; accent?: boolean }) {
  return <button {...rest} data-primary={primary ? '' : undefined} style={{ ...button(accent), ...style }}>{children}</button>
}

export const StatusBar = ({ text }: { text: string }) => (
  <div role="status" aria-label="status bar" style={{ height: 28, flexShrink: 0, display: 'flex', alignItems: 'center', padding: '0 12px', borderTop: `1px solid ${win.border}`, background: win.surface2, color: win.textDim, fontSize: win.fs, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
    {text}
  </div>
)

export const Empty = ({ children }: { children: ReactNode }) => (
  <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: win.textDim, fontSize: win.fs, padding: 24, textAlign: 'center' }}>{children}</div>
)

/** Rows (label: value) shown after a neutral look; reports their keys once shown. */
export function DetailRows({ eventId, rows }: { eventId: string; rows: { key: string; label?: string; value?: string }[] }) {
  if (!rows.length) return null
  return (
    <dl style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '4px 14px', margin: 0, fontSize: win.fs }} data-details={eventId}>
      {rows.map((r) => (
        <div key={r.key} style={{ display: 'contents' }}>
          <dt style={{ color: win.textDim }}>{r.label ?? r.key}</dt>
          <dd style={{ margin: 0, wordBreak: 'break-word', fontFamily: /url|address|target|clipboard|script|join|link/i.test(r.key) ? win.mono : win.font }}>{r.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** The in-world reply lines of a decided action ("Speaker: text"), shown after the decision only. */
export function ActionLines({ eventId }: { eventId: string }) {
  const { items, decisionOf } = usePc()
  const id = decisionOf(eventId)
  const lines = items.find((i) => i.eventId === eventId)?.beat.actions.find((a) => a.id === id)?.lines ?? []
  if (!lines.length) return null
  return (
    <div style={{ marginTop: 12, padding: '10px 12px', borderRadius: 6, background: win.surface3, fontSize: win.fs, display: 'grid', gap: 4 }}>
      {lines.map((l, i) => <div key={i}>{l}</div>)}
    </div>
  )
}
