// Task C3: Windows 11 taskbar. Centred Start, Search and pinned apps; tray with Wi-Fi, volume, battery, the sim clock
// (never device time) and the notification bell.
import { useSimClock } from '@/world/useWorld'
import { AppIcon, Glyph, StartIcon } from './icons'
import { G } from './theme'
import { APP_TITLES, PINNED, type AppId } from './pcContext'
import { win } from './theme'

interface Props {
  running: AppId[]
  active?: string | null
  unread: Partial<Record<AppId, number>>
  notes: number
  onStart: () => void
  onSearch: () => void
  onApp: (app: AppId) => void
  onBell: () => void
}

const tb: React.CSSProperties = { width: 44, height: 40, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', position: 'relative', background: 'transparent', border: 'none', borderRadius: 6, color: win.text, cursor: 'pointer' }

export function Taskbar({ running, active, unread, notes, onStart, onSearch, onApp, onBell }: Props) {
  const clock = useSimClock()
  return (
    <div role="toolbar" aria-label="Taskbar" style={{ height: win.taskbarH, flexShrink: 0, display: 'flex', alignItems: 'center', padding: '0 8px', background: 'rgba(28,28,28,0.96)', borderTop: `1px solid ${win.border}`, fontFamily: win.font, fontSize: win.fs, color: win.text }}>
      <div style={{ flex: 1 }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <button aria-label="Start" onClick={onStart} style={tb}><StartIcon /></button>
        <button aria-label="Search" onClick={onSearch} style={tb}><Glyph d={G.search} /></button>
        {PINNED.map((app) => (
          <button key={app} aria-label={APP_TITLES[app]} title={APP_TITLES[app]} onClick={() => onApp(app)} style={{ ...tb, background: active === app ? 'rgba(255,255,255,0.08)' : 'transparent' }}>
            <AppIcon app={app} size={22} />
            {!!unread[app] && <span aria-label={`${unread[app]} new`} style={{ position: 'absolute', top: -4, right: -2, minWidth: 20, height: 20, padding: '0 4px', boxSizing: 'border-box', borderRadius: 10, background: win.accent, color: win.accentText, fontSize: 14, lineHeight: '20px', textAlign: 'center' }}>{unread[app]}</span>}
            {running.includes(app) && <span aria-hidden style={{ position: 'absolute', bottom: 2, width: active === app ? 16 : 6, height: 3, borderRadius: 2, background: active === app ? win.accent : win.textDim }} />}
          </button>
        ))}
      </div>
      <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 4 }}>
        <button aria-label="Windows Security (tray)" onClick={() => onApp('security')} style={{ ...tb, width: 32 }}><AppIcon app="security" size={16} /></button>
        <span aria-label="Wi-Fi" role="img" style={{ display: 'inline-flex' }}><Glyph d={G.wifi} size={16} /></span>
        <span aria-label="Volume" role="img" style={{ display: 'inline-flex' }}><Glyph d={G.volume} size={16} /></span>
        <span aria-label="Battery" style={{ fontSize: win.fs, color: win.textDim }}>87%</span>
        <div data-testid="tray-clock" style={{ textAlign: 'right', lineHeight: 1.2, padding: '0 6px', fontSize: win.fs }}>
          <div>{clock.time}</div><div>{clock.dateShort}</div>
        </div>
        <button aria-label="Notifications" onClick={onBell} style={{ ...tb, width: 36 }}>
          <Glyph d={G.bell} size={16} />
          {notes > 0 && <span aria-hidden style={{ position: 'absolute', top: 6, right: 6, width: 8, height: 8, borderRadius: 4, background: win.accent }} />}
        </button>
      </div>
    </div>
  )
}
