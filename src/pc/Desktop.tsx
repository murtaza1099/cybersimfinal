// Task C3: the shared PC (docs/PC_SPEC.md). Renders server beats (BeatView) as a Windows 11 desktop and reports two
// things only: what the player looked at (onInspect) and the one decision per item (onDecision, via matchAction).
// It never grades and never shows a verdict.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useSimClock, type WorldView } from '@/world/useWorld'
import { matchAction } from './actions'
import { WindowFrame, type WindowState } from './WindowFrame'
import { Taskbar } from './Taskbar'
import { StartMenu } from './StartMenu'
import { NotificationCenter, Toasts, type Note } from './NotificationCenter'
import { AppIcon, Glyph } from './icons'
import { G } from './theme'
import { MailApp } from './apps/Mail'
import { BrowserApp, PopupBody } from './apps/Browser'
import { FileExplorerApp } from './apps/FileExplorer'
import { SecurityApp } from './apps/Security'
import { ChatApp } from './apps/Chat'
import { APP_TITLES, PINNED, PcContext, actionsOf, artifactOf, hostOf, type AppId, type EmitResult, type PcApi, type PcDecision, type PcItem } from './pcContext'
import { Btn } from './ui'
import { useReadStore } from './readStore'
import { win } from './theme'

export interface PcDesktopProps {
  level: 1 | 2
  world: WorldView
  /** The beats on the PC now, oldest first. New ones raise a notification. */
  items: PcItem[]
  /** Items the server already holds a decision for (a resumed session). */
  decided?: string[]
  onInspect: (eventId: string, field: string) => void
  onDecision: (d: PcDecision) => void
  /** A decisive control this beat does not bind: nothing is decided (C4 decides what, if anything, to record). */
  onUnbound?: (eventId: string, control: string, arg?: string) => void
  /** Esc with nothing left to close on the PC: leave the desk (L1-RESET: Esc = back one level). */
  onExit?: () => void
  /** AutoPlay: a drive that arrives undecided opens in File Explorer on that drive (Level 1 sets it). */
  autoplay?: boolean
}

const APP_OF_HOST: Record<string, AppId> = { 'pc.mail': 'mail', 'pc.browser': 'browser', 'pc.popup': 'browser', 'pc.files': 'files' }
const GEOMETRY: Record<AppId | 'popup', [number, number, number, number]> = {
  mail: [40, 24, 1000, 620], browser: [70, 36, 1040, 640], files: [100, 48, 840, 540], chat: [130, 60, 760, 520], security: [160, 72, 800, 540], popup: [220, 70, 540, 440],
}
const TOAST_MS = 7000

function noteOf(item: PcItem, time: string): Note {
  const a = artifactOf(item)
  const [title, ...rest] = (item.beat.notification ?? '').split(/ [·—] /)
  return {
    id: `${item.eventId}@${time}`, eventId: item.eventId, app: APP_OF_HOST[hostOf(item)] ?? 'mail', time,
    title: title || a.from || APP_TITLES[APP_OF_HOST[hostOf(item)] ?? 'mail'], body: rest.join(' — ') || (title ? '' : a.subject ?? ''),
  }
}

export function PcDesktop({ level, world, items, decided = [], onInspect, onDecision, onUnbound, onExit, autoplay = false }: PcDesktopProps) {
  const clock = useSimClock()
  const readMails = useReadStore((r) => r.read)
  const areaRef = useRef<HTMLDivElement>(null)
  const [wins, setWins] = useState<WindowState[]>([])
  const [focused, setFocused] = useState<string | null>(null)
  const z = useRef(10)
  const [focusMap, setFocusMap] = useState<Partial<Record<AppId, string>>>({})
  const tells = useRef<Record<string, Set<string>>>({})
  const decidedRef = useRef<Record<string, string>>({})
  const [decisions, setDecisions] = useState<Record<string, string>>({})
  const arrived = useRef<Record<string, string>>({})
  const [notes, setNotes] = useState<Note[]>([])
  const [toasts, setToasts] = useState<string[]>([])
  const [clip, setClip] = useState<{ text: string; source?: string }>({ text: '' })
  const [run, setRun] = useState(false)
  const [start, setStart] = useState(false)
  const [center, setCenter] = useState(false)
  const [switcher, setSwitcher] = useState<number | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)

  // ── windows ──
  const front = useCallback((id: string) => { z.current += 1; const top = z.current; setWins((ws) => ws.map((w) => (w.id === id ? { ...w, z: top, minimized: false } : w))); setFocused(id) }, [])
  const openWindow = useCallback((id: string, title: string, geo: [number, number, number, number]) => {
    z.current += 1
    const top = z.current
    setWins((ws) => (ws.some((w) => w.id === id) ? ws.map((w) => (w.id === id ? { ...w, z: top, minimized: false } : w)) : [...ws, { id, title, z: top, minimized: false, snap: null, x: geo[0], y: geo[1], w: geo[2], h: geo[3] }]))
    setFocused(id)
  }, [])
  const openApp = useCallback((app: AppId, focus?: string) => {
    if (focus) setFocusMap((m) => ({ ...m, [app]: focus }))
    openWindow(app, APP_TITLES[app], GEOMETRY[app])
    setStart(false)
  }, [openWindow])
  const closeWindow = (id: string) => { setWins((ws) => ws.filter((w) => w.id !== id)); setFocused((f) => (f === id ? null : f)) }
  const patch = (id: string, p: Partial<WindowState>) => { setWins((ws) => ws.map((w) => (w.id === id ? { ...w, ...p } : w))); if (p.minimized) setFocused(null) }

  // ── arrivals: a notification per new item; a pop-up opens its own window ──
  useEffect(() => {
    const fresh = items.filter((i) => !arrived.current[i.eventId])
    if (!fresh.length) return
    const first = Object.keys(arrived.current).length === 0
    for (const i of fresh) arrived.current[i.eventId] = clock.time
    const made = fresh.filter((i) => hostOf(i).startsWith('pc.')).map((i) => noteOf(i, clock.time)) // C4: a phone or door beat is not a PC notification
    setNotes((n) => [...made.reverse(), ...n])
    if (!first) {
      setToasts((t) => [...made.map((m) => m.id), ...t])
      for (const m of made) setTimeout(() => setToasts((t) => t.filter((x) => x !== m.id)), TOAST_MS)
    }
    for (const i of fresh) if (hostOf(i) === 'pc.popup' && !decided.includes(i.eventId)) openWindow(`popup:${i.eventId}`, artifactOf(i).subject || 'Window', GEOMETRY.popup)
    // L1-RESET: a drive that was just plugged in opens in File Explorer, like Windows' AutoPlay.
    if (autoplay) for (const i of fresh) if (hostOf(i) === 'pc.files' && !decided.includes(i.eventId)) openApp('files', i.eventId)
  }, [items, clock.time, decided, openWindow, openApp, autoplay])

  // ── the two outputs ──
  const inspect = useCallback((eventId: string, ...fields: string[]) => {
    const seen = (tells.current[eventId] ??= new Set())
    for (const f of fields) if (f && !seen.has(f)) { seen.add(f); onInspect(eventId, f) }
  }, [onInspect])
  const emit = useCallback((eventId: string, control: string, arg?: string): EmitResult => {
    const item = items.find((i) => i.eventId === eventId)
    if (!item) return 'neutral'
    if (decidedRef.current[eventId] || decided.includes(eventId)) return 'closed'
    const r = matchAction(item.beat, control, arg)
    if (r.check) return 'check'
    if (r.matched && r.actionId) {
      decidedRef.current[eventId] = r.actionId
      setDecisions((d) => ({ ...d, [eventId]: r.actionId! }))
      onDecision({ eventId, actionId: r.actionId, tells: [...(tells.current[eventId] ?? [])] })
      return 'decided'
    }
    if (r.neutral) return 'neutral'
    onUnbound?.(eventId, control, arg)
    return 'unbound'
  }, [items, decided, onDecision, onUnbound])

  const api: PcApi = useMemo(() => ({
    world, items, emit, inspect, openApp, clipboard: clip.text,
    isDecided: (id) => !!decisions[id] || decided.includes(id),
    decisionOf: (id) => decisions[id],
    timeOf: (id) => arrived.current[id] ?? clock.time,
    focusOf: (app) => focusMap[app],
    setFocus: (app, id) => setFocusMap((m) => ({ ...m, [app]: id })),
    setClipboard: (text, source) => setClip({ text, source }),
    openRun: () => { setRun(true); setStart(false) },
  }), [world, items, emit, inspect, openApp, clip.text, decisions, decided, focusMap, clock.time])

  // ── keyboard: Alt-Tab, Win+R, Escape ──
  const order = wins.filter((w) => !w.minimized).sort((a, b) => b.z - a.z)
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Tab' && e.altKey) { e.preventDefault(); if (order.length > 1) setSwitcher((s) => ((s ?? 0) + 1) % order.length); return }
    if ((e.key === 'r' || e.key === 'R') && e.metaKey) { e.preventDefault(); setRun(true); return }
  }
  // Esc = back one level: an open menu or dialog, then the top window, then the desk itself.
  const escRef = useRef<() => void>(() => {})
  escRef.current = () => {
    if (run) return setRun(false)
    if (start || center || menu || switcher !== null) { setStart(false); setCenter(false); setMenu(null); setSwitcher(null); return }
    const top = wins.filter((w) => !w.minimized).sort((a, b) => b.z - a.z)[0]
    if (top) return closeWindow(top.id)
    onExit?.()
  }
  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); escRef.current() } }
    window.addEventListener('keydown', onEsc, true)
    return () => window.removeEventListener('keydown', onEsc, true)
  }, [])
  // A decided pop-up has done its job: its window closes (as a finished browser tab does).
  useEffect(() => {
    const done = wins.filter((w) => w.id.startsWith('popup:') && (decisions[w.id.slice(6)] || decided.includes(w.id.slice(6))))
    if (!done.length) return
    const t = setTimeout(() => setWins((ws) => ws.filter((w) => !done.some((d) => d.id === w.id))), 900)
    return () => clearTimeout(t)
  }, [wins, decisions, decided])
  const onKeyUp = (e: React.KeyboardEvent) => {
    if (e.key === 'Alt' && switcher !== null) { const target = order[switcher]; setSwitcher(null); if (target) front(target.id) }
  }

  const unread: Partial<Record<AppId, number>> = { mail: items.filter((i) => hostOf(i) === 'pc.mail' && !readMails[i.eventId] && !decisions[i.eventId] && !decided.includes(i.eventId) && focusMap.mail !== i.eventId).length }
  const openNote = (n: Note) => {
    setToasts((t) => t.filter((x) => x !== n.id)); setCenter(false)
    const item = items.find((i) => i.eventId === n.eventId)
    if (item && hostOf(item) === 'pc.popup') front(`popup:${n.eventId}`)
    else openApp(n.app, n.eventId)
  }
  const content = (id: string): ReactNode => {
    if (id.startsWith('popup:')) {
      const item = items.find((i) => `popup:${i.eventId}` === id)
      return item ? <PopupBody item={item} onClose={() => closeWindow(id)} /> : null
    }
    return { mail: <MailApp />, browser: <BrowserApp />, files: <FileExplorerApp />, security: <SecurityApp />, chat: <ChatApp /> }[id as AppId]
  }
  const iconFor = (id: string) => <AppIcon app={(id.startsWith('popup:') ? 'browser' : id) as AppId} size={16} />

  return (
    <PcContext.Provider value={api}>
      <div data-testid="pc-root" data-level={level} tabIndex={-1} onKeyDown={onKeyDown} onKeyUp={onKeyUp}
        style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden', position: 'relative', fontFamily: win.font, fontSize: win.fs, color: win.text, outline: 'none' }}>
        <div ref={areaRef} data-desktop-area onContextMenu={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); const b = e.currentTarget.getBoundingClientRect(); setMenu({ x: e.clientX - b.left, y: e.clientY - b.top }) } }}
          onClick={() => setMenu(null)}
          style={{ flex: 1, minHeight: 0, position: 'relative', overflow: 'hidden', background: win.desktop }}>
          <div style={{ position: 'absolute', top: 12, left: 12, display: 'grid', gap: 10 }}>
            {PINNED.map((app) => (
              <button key={app} aria-label={`${APP_TITLES[app]} shortcut`} onDoubleClick={() => openApp(app)} onKeyDown={(e) => { if (e.key === 'Enter') openApp(app) }}
                style={{ width: 84, display: 'grid', justifyItems: 'center', gap: 4, padding: 6, borderRadius: 4, border: 'none', background: 'transparent', color: win.text, cursor: 'default', fontSize: win.fs, fontFamily: win.font, textShadow: '0 1px 2px #000' }}>
                <AppIcon app={app} size={36} />{APP_TITLES[app]}
              </button>
            ))}
          </div>
          {wins.map((w) => (
            <WindowFrame key={w.id} state={w} focused={focused === w.id} icon={iconFor(w.id)} onFocus={() => focused !== w.id && front(w.id)} onClose={() => closeWindow(w.id)} onChange={(p) => patch(w.id, p)}>
              {content(w.id)}
            </WindowFrame>
          ))}
          <Toasts notes={toasts.map((id) => notes.find((n) => n.id === id)).filter((n): n is Note => !!n)} areaRef={areaRef} onOpen={openNote} onDismiss={(id) => setToasts((t) => t.filter((x) => x !== id))} />
          {menu && (
            <div role="menu" aria-label="Desktop menu" style={{ position: 'absolute', left: menu.x, top: menu.y, zIndex: 950, minWidth: 200, padding: 4, borderRadius: 8, background: win.surface2, border: `1px solid ${win.border}` }}>
              {['View', 'Sort by', 'Refresh', 'Display settings', 'Personalise'].map((m) => <div key={m} role="menuitem" style={{ padding: '8px 12px', borderRadius: 4 }}>{m}</div>)}
            </div>
          )}
          {switcher !== null && (
            <div role="listbox" aria-label="Switch windows" style={{ position: 'absolute', inset: 0, zIndex: 980, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.35)' }}>
              <div style={{ display: 'flex', gap: 10, padding: 16, borderRadius: 10, background: 'rgba(32,32,32,0.97)', maxWidth: '90%', flexWrap: 'wrap' }}>
                {order.map((w, i) => (
                  <div key={w.id} role="option" aria-selected={i === switcher} style={{ width: 150, padding: 12, borderRadius: 8, border: `2px solid ${i === switcher ? win.accent : 'transparent'}`, display: 'grid', justifyItems: 'center', gap: 6, textAlign: 'center' }}>
                    {iconFor(w.id)}<span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>{w.title}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {run && <RunDialog clip={clip} items={items} inspect={inspect} emit={emit} onClose={() => setRun(false)} />}
          {start && <StartMenu player={world.player.displayName} onApp={(a) => openApp(a)} onRun={() => { setRun(true); setStart(false) }} onClose={() => setStart(false)} />}
          {center && <NotificationCenter notes={notes} onOpen={openNote} onClear={() => setNotes([])} onClose={() => setCenter(false)} />}
        </div>
        <Taskbar running={wins.map((w) => w.id as AppId)} active={focused} unread={unread} notes={notes.length}
          onStart={() => setStart((s) => !s)} onSearch={() => setStart(true)} onBell={() => setCenter((c) => !c)}
          onApp={(app) => { const w = wins.find((x) => x.id === app); if (w && focused === app && !w.minimized) patch(app, { minimized: true }); else openApp(app) }} />
      </div>
    </PcContext.Provider>
  )

}

/** Win+R. Ctrl+V pastes the PC clipboard; running what a page put there is run.execute for that page's item. */
function RunDialog({ clip, items, inspect, emit, onClose }: { clip: { text: string; source?: string }; items: PcItem[]; inspect: PcApi['inspect']; emit: PcApi['emit']; onClose: () => void }) {
  const [value, setValue] = useState('')
  const [pastedFrom, setPastedFrom] = useState<string | undefined>()
  const [msg, setMsg] = useState('')
  const paste = () => { setValue(clip.text); setPastedFrom(clip.source); if (clip.source && clip.text) inspect(clip.source, 'clipboard') }
  const ok = () => {
    if (!value.trim()) return onClose()
    if (pastedFrom && value === clip.text) { emit(pastedFrom, 'run.execute', value); return onClose() }
    setMsg(`Windows cannot find '${value.split(' ')[0]}'. Make sure you typed the name correctly, and then try again.`)
  }
  const cancel = () => { if (pastedFrom) { const item = items.find((i) => i.eventId === pastedFrom); if (item && actionsOf(item, 'run.cancel').length) emit(pastedFrom, 'run.cancel') } onClose() }
  return (
    <div role="dialog" aria-label="Run" style={{ position: 'absolute', left: 12, bottom: 12, zIndex: 960, width: 'min(420px, calc(100% - 24px))', padding: 16, borderRadius: 8, background: win.surface2, border: `1px solid ${win.border}`, boxShadow: '0 12px 40px rgba(0,0,0,.6)', display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Glyph d={G.pc} /><strong>Run</strong></div>
      <div style={{ color: win.textDim }}>Type the name of a program, folder, document or Internet resource, and Windows will open it for you.</div>
      <label style={{ display: 'grid', gap: 4 }}>Open:
        <input autoFocus value={value} onChange={(e) => { setValue(e.target.value); setPastedFrom(undefined) }}
          onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && (e.key === 'v' || e.key === 'V')) { e.preventDefault(); e.stopPropagation(); paste() } else if (e.key === 'Enter') ok() }}
          onPaste={(e) => { e.preventDefault(); paste() }}
          style={{ padding: '6px 8px', fontSize: win.fs, fontFamily: win.mono, background: win.surface, color: win.text, border: `1px solid ${win.border}`, borderRadius: 4 }} />
      </label>
      {msg && <div role="alert" style={{ color: win.warnText }}>{msg}</div>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <Btn primary accent onClick={ok}>OK</Btn><Btn primary onClick={cancel}>Cancel</Btn>
      </div>
    </div>
  )
}
