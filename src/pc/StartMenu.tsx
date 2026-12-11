// Task C3: Start menu. Search box, pinned apps, Run; the signed-in player at the foot.
import { useState } from 'react'
import { AppIcon } from './icons'
import { APP_TITLES, PINNED, type AppId } from './pcContext'
import { win } from './theme'

export function StartMenu({ player, onApp, onRun, onClose }: { player: string; onApp: (app: AppId) => void; onRun: () => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const apps = PINNED.filter((a) => APP_TITLES[a].toLowerCase().includes(q.toLowerCase()))
  const showRun = 'run'.includes(q.toLowerCase()) || q === ''
  return (
    <>
      <div aria-hidden onClick={onClose} style={{ position: 'absolute', inset: 0, zIndex: 900 }} />
      <div role="dialog" aria-label="Start" style={{ position: 'absolute', left: '50%', bottom: 8, transform: 'translateX(-50%)', zIndex: 901, width: 'min(560px, calc(100% - 16px))', maxHeight: 'calc(100% - 16px)', overflowY: 'auto', padding: 20, borderRadius: 8, background: 'rgba(36,36,36,0.98)', border: `1px solid ${win.border}`, boxShadow: '0 16px 48px rgba(0,0,0,.6)', display: 'grid', gap: 14, fontSize: win.fs }}>
        <input autoFocus aria-label="Search apps" placeholder="Search for apps, settings and documents" value={q} onChange={(e) => setQ(e.target.value)}
          style={{ padding: '8px 12px', borderRadius: 16, border: `1px solid ${win.border}`, background: win.surface, color: win.text, fontSize: win.fs, fontFamily: win.font }} />
        <div style={{ fontWeight: 600 }}>Pinned</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 6 }}>
          {apps.map((a) => (
            <button key={a} onClick={() => onApp(a)} style={{ display: 'grid', justifyItems: 'center', gap: 6, padding: '10px 4px', borderRadius: 6, border: 'none', background: 'transparent', color: win.text, cursor: 'pointer', fontSize: win.fs, fontFamily: win.font }}>
              <AppIcon app={a} size={28} />{APP_TITLES[a]}
            </button>
          ))}
          {showRun && <button onClick={onRun} style={{ display: 'grid', justifyItems: 'center', gap: 6, padding: '10px 4px', borderRadius: 6, border: 'none', background: 'transparent', color: win.text, cursor: 'pointer', fontSize: win.fs, fontFamily: win.font }}><span aria-hidden style={{ fontSize: 22 }}>▭</span>Run</button>}
        </div>
        <div style={{ borderTop: `1px solid ${win.border}`, paddingTop: 10, color: win.textDim }}>{player}</div>
      </div>
    </>
  )
}
