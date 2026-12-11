// Task C3: Windows Security. Protection history: the protection-app checks (verify.N rows whose label names the
// protection app) and alert rows. Opening an entry is neutral and reports what it showed.
import { useState } from 'react'
import { checkSurface } from '../checks'
import { rowsOf, usePc } from '../pcContext'
import { Empty } from '../ui'
import { win } from '../theme'

export function SecurityApp() {
  const pc = usePc()
  const [open, setOpen] = useState<string | null>(null)
  const entries = pc.items.flatMap((i) => rowsOf(i)
    .filter((r) => (r.key.startsWith('verify.') && checkSurface(r.label ?? '') === 'security') || r.key.startsWith('alert.'))
    .map((r) => ({ id: `${i.eventId}:${r.key}`, eventId: i.eventId, key: r.key, label: r.label ?? r.key, value: r.value ?? '' })))
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
      <nav aria-label="Security areas" style={{ width: 210, flexShrink: 0, borderRight: `1px solid ${win.border}`, padding: 8, display: 'grid', alignContent: 'start', gap: 2 }}>
        {['Home', 'Virus & threat protection', 'Account protection', 'Firewall & network protection', 'App & browser control', 'Device security'].map((a, n) => (
          <div key={a} style={{ padding: '6px 10px', borderRadius: 4, background: n === 1 ? win.surface3 : undefined }}>{a}</div>
        ))}
      </nav>
      <div style={{ flex: 1, minWidth: 0, overflowY: 'auto', padding: 20, display: 'grid', gap: 12, alignContent: 'start' }}>
        <h2 style={{ fontSize: 20, margin: 0 }}>Protection history</h2>
        <div style={{ color: win.textDim }}>Managed by {pc.world.org.name} IT.</div>
        {entries.length === 0 && <Empty>No recent activity.</Empty>}
        {entries.map((e) => (
          <div key={e.id} style={{ border: `1px solid ${win.border}`, borderRadius: 6 }}>
            <button aria-expanded={open === e.id} onClick={() => { setOpen(open === e.id ? null : e.id); if (open !== e.id) pc.inspect(e.eventId, e.key) }}
              style={{ width: '100%', textAlign: 'left', padding: '10px 12px', background: 'none', border: 'none', color: win.text, cursor: 'pointer', fontSize: win.fs, fontFamily: win.font }}>{e.label}</button>
            {open === e.id && <div style={{ padding: '0 12px 12px', lineHeight: 1.6 }}>{e.value}</div>}
          </div>
        ))}
      </div>
    </div>
  )
}
