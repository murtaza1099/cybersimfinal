// Task C3: Browser. A tab per pc.browser item plus the company intranet (portal checks, work records); bookmarks bar
// (checks: browser.bookmark.open never decides); padlock → site information (neutral: browser.padlock); downloads;
// "Report unsafe site" (browser.report); closing a tab is browser.tab.close. Popups (pc.popup) are PopupWindow.
import { useEffect, useMemo, useState } from 'react'
import { bookmarkTitleOf, checkSurface } from '../checks'
import { actionsOf, artifactOf, bodyButtons, bodyText, hostOf, pageOf, recordsOf, row, rows, rowsOf, usePc, type EmitResult, type PcItem, type RecordRow } from '../pcContext'
import { Glyph } from '../icons'
import { G } from '../theme'
import { ActionLines, Btn, DetailRows, Empty, StatusBar } from '../ui'
import { useStatus } from '../useStatus'
import { win } from '../theme'

const HOME = 'home'
const urlOf = (item: PcItem) => row(item, 'page.url')?.value ?? pageOf(item)?.url ?? ''
const titleOf = (item: PcItem) => pageOf(item)?.title || artifactOf(item).subject || urlOf(item)
const hostName = (url: string) => url.replace(/^\w+:\/\//, '').split('/')[0]

type View = { kind: 'tab'; id: string } | { kind: 'bookmark'; id: string; title: string; url: string } | { kind: 'tool'; label: string }

export function BrowserApp() {
  const pc = usePc()
  const [closed, setClosed] = useState<Record<string, true>>({})
  const [status, setStatus, after] = useStatus()
  const [view, setView] = useState<View | null>(null)
  const tabs = pc.items.filter((i) => hostOf(i) === 'pc.browser' && !closed[i.eventId])
  const focus = pc.focusOf('browser')
  const current: View = view ?? (focus && tabs.some((t) => t.eventId === focus) ? { kind: 'tab', id: focus } : { kind: 'tab', id: HOME })
  const activeTab = current.kind === 'tab' ? current.id : null
  const tab = tabs.find((t) => t.eventId === activeTab)

  const bookmarks = useMemo(() => {
    const seen = new Map<string, RecordRow>()
    for (const i of pc.items) for (const r of recordsOf(i)) if (r.app === 'browser' && r.table === 'bookmarks' && !seen.has(r.id)) seen.set(r.id, r)
    return [...seen.values()]
  }, [pc.items])

  const go = (v: View) => { setView(v); if (v.kind === 'tab') pc.setFocus('browser', v.id) }
  const openBookmark = (b: RecordRow) => {
    const url = b.fields?.find((f) => f.key === 'url')?.value ?? ''
    go({ kind: 'bookmark', id: b.id, title: b.title, url })
    for (const i of pc.items) for (const r of rowsOf(i)) if (r.key.startsWith('verify.') && checkSurface(r.label ?? '') === 'bookmark' && bookmarkTitleOf(r.label ?? '') === b.title) {
      pc.emit(i.eventId, 'browser.bookmark.open', b.id)
      pc.inspect(i.eventId, r.key)
    }
  }
  // A decided tab has done its job: it closes, back to the intranet home (L1-RESET).
  const decidedTabs = tabs.filter((t) => pc.isDecided(t.eventId)).map((t) => t.eventId).join(',')
  useEffect(() => {
    if (!decidedTabs) return
    const ids = decidedTabs.split(',')
    const timer = setTimeout(() => {
      setClosed((c) => ({ ...c, ...Object.fromEntries(ids.map((id) => [id, true as const])) }))
      if (activeTab && ids.includes(activeTab)) { setView({ kind: 'tab', id: HOME }); pc.setFocus('browser', HOME) }
    }, 900)
    return () => clearTimeout(timer)
  }, [decidedTabs]) // eslint-disable-line react-hooks/exhaustive-deps

  const closeTab = (t: PcItem) => {
    after(pc.emit(t.eventId, 'browser.tab.close'), 'browser.tab.close')
    setClosed((c) => ({ ...c, [t.eventId]: true }))
    go({ kind: 'tab', id: HOME })
  }

  const address = current.kind === 'bookmark' ? current.url : tab ? urlOf(tab) : `https://intranet.${pc.world.org.domain}/`

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div role="tablist" aria-label="Tabs" style={{ display: 'flex', gap: 2, padding: '6px 8px 0', background: win.surface2, overflowX: 'auto' }}>
        {[{ id: HOME, title: `${pc.world.org.name} intranet`, item: null as PcItem | null }, ...tabs.map((t) => ({ id: t.eventId, title: titleOf(t), item: t }))].map((t) => (
          <div key={t.id} role="tab" data-tab={t.id} aria-selected={activeTab === t.id} aria-label={t.title} tabIndex={0} onClick={() => go({ kind: 'tab', id: t.id })}
            style={{ display: 'flex', alignItems: 'center', gap: 6, maxWidth: 240, padding: '6px 10px', borderRadius: '6px 6px 0 0', cursor: 'pointer', background: activeTab === t.id ? win.surface : 'transparent' }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</span>
            {t.item && <button aria-label={`Close tab ${t.title}`} data-primary data-control="browser.tab.close" onClick={(e) => { e.stopPropagation(); closeTab(t.item!) }}
              style={{ background: 'none', border: 'none', color: win.textDim, cursor: 'pointer', fontSize: win.fs }}>✕</button>}
          </div>
        ))}
      </div>
      <AddressBar address={address} tab={tab} onStatus={setStatus} onReport={() => tab && after(pc.emit(tab.eventId, 'browser.report'), 'browser.report')} />
      <div aria-label="Bookmarks" style={{ display: 'flex', gap: 4, padding: '4px 10px', borderBottom: `1px solid ${win.border}`, background: win.surface, overflowX: 'auto' }}>
        {bookmarks.map((b) => <button key={b.id} onClick={() => openBookmark(b)} style={{ background: 'none', border: 'none', color: win.text, cursor: 'pointer', padding: '4px 8px', fontSize: win.fs, fontFamily: win.font, whiteSpace: 'nowrap' }}>{b.title}</button>)}
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', background: '#f7f7f8', color: '#1b1b1b' }}>
        {current.kind === 'bookmark' ? <BookmarkPage title={current.title} />
          : current.kind === 'tool' ? <ToolPage label={current.label} />
            : tab ? <Page key={tab.eventId} item={tab} onStatus={setStatus} after={after} />
              : <Intranet onTool={(label) => go({ kind: 'tool', label })} after={after} />}
      </div>
      <StatusBar text={status} />
    </div>
  )
}

function AddressBar({ address, tab, onStatus, onReport }: { address: string; tab?: PcItem; onStatus: (s: string) => void; onReport: () => void }) {
  const pc = usePc()
  const [info, setInfo] = useState(false)
  const [menu, setMenu] = useState(false)
  const secure = address.startsWith('https://')
  const publisher = tab ? row(tab, 'page.publisher') : undefined
  const showInfo = () => {
    setInfo((v) => !v)
    if (!info && tab) pc.inspect(tab.eventId, 'page.url', ...rows(tab, 'page').map((r) => r.key))
  }
  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 6, padding: '6px 8px', background: win.surface }}>
      <button aria-label="Back" style={iconBtn}><Glyph d={G.back} /></button>
      <button aria-label="Reload" style={iconBtn}><Glyph d={G.reload} /></button>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 6, background: win.surface3, borderRadius: 16, padding: '4px 10px' }}>
        <button aria-label="View site information" onClick={showInfo} style={{ ...iconBtn, width: 26, height: 26 }}><Glyph d={secure ? G.lock : G.info} size={16} /></button>
        <span style={{ fontFamily: win.mono, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} onMouseEnter={() => onStatus(address)} onMouseLeave={() => onStatus('')}>{address}</span>
      </div>
      <button aria-label="Settings and more" onClick={() => setMenu((m) => !m)} style={iconBtn}><Glyph d={G.more} /></button>
      {info && (
        <div role="dialog" aria-label="Site information" style={{ position: 'absolute', top: 44, left: 60, zIndex: 5, width: 'min(380px, 80%)', padding: 14, borderRadius: 8, background: win.surface2, border: `1px solid ${win.border}`, boxShadow: '0 8px 24px rgba(0,0,0,.5)', display: 'grid', gap: 8 }}>
          <div style={{ fontWeight: 600 }}>{hostName(address)}</div>
          <div>{secure ? 'Connection is secure. Your information is private when it is sent to this site.' : 'Connection is not secure.'}</div>
          <DetailRows eventId={tab?.eventId ?? ''} rows={[{ key: 'page.url', label: 'Address', value: address }, ...(publisher ? [publisher] : [])]} />
          <div><Btn onClick={() => setInfo(false)}>Close</Btn></div>
        </div>
      )}
      {menu && (
        <div role="menu" style={{ position: 'absolute', top: 44, right: 8, zIndex: 5, minWidth: 220, padding: 4, borderRadius: 8, background: win.surface2, border: `1px solid ${win.border}` }}>
          {['New tab', 'History', 'Downloads'].map((m) => <div key={m} role="menuitem" style={menuItem}>{m}</div>)}
          <div role="menuitem" tabIndex={0} data-primary data-control="browser.report" onClick={() => { setMenu(false); onReport() }} style={{ ...menuItem, cursor: tab ? 'pointer' : 'default', color: tab ? win.text : win.textDim }}>Report unsafe site</div>
        </div>
      )}
    </div>
  )
}

/** A page of a browser item, by template. Buttons are the page's own (from content). */
function Page({ item, onStatus, after }: { item: PcItem; onStatus: (s: string) => void; after: (r: EmitResult, control?: string) => void }) {
  const pc = usePc()
  const id = item.eventId
  const page = pageOf(item)
  const a = artifactOf(item)
  const [download, setDownload] = useState<{ arg: string; file: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const decided = pc.isDecided(id)
  const emit = (c: string, arg?: string) => after(pc.emit(id, c, arg), c)
  const downloads = actionsOf(item, 'browser.download.run')
  const markers = bodyButtons(a.body)
  const clip = row(item, 'clipboard')

  const marker = (label: string) => {
    const dl = downloads.find((d) => d.label === label)
    if (dl) return setDownload({ arg: dl.arg, file: dl.arg || row(item, 'dl.file')?.value || label })
    if (clip && /copy/i.test(label)) { pc.setClipboard(clip.value ?? '', id); setCopied(true); return }
  }
  const pageButtons = [...actionsOf(item, 'browser.page.action'), ...actionsOf(item, 'browser.submit').filter(() => page?.template !== 'login'), ...downloads.filter((d) => !markers.includes(d.label))]

  return (
    <article style={{ maxWidth: 760, margin: '0 auto', padding: '28px 24px', display: 'grid', gap: 14 }}>
      <h1 style={{ fontSize: 24, margin: 0 }}>{page?.title || a.subject}</h1>
      {bodyText(a.body) && <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{bodyText(a.body)}</div>}
      {page?.fields?.length && !page.fields.every((f) => bodyText(a.body).includes(f.value)) ? ( // the body may already list them
        <dl style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '6px 16px', margin: 0 }}>
          {page.fields.map((f) => <div key={f.label} style={{ display: 'contents' }}><dt style={{ color: '#555' }}>{f.label}</dt><dd style={{ margin: 0 }}>{f.value}</dd></div>)}
        </dl>
      ) : null}
      {page?.template === 'login' && (
        <form onSubmit={(e) => { e.preventDefault(); emit('browser.submit', actionsOf(item, 'browser.submit')[0]?.arg) }} style={{ display: 'grid', gap: 8, maxWidth: 360 }}>
          <label>Email<input aria-label="Email" defaultValue="" style={input} /></label>
          <label>Password<input aria-label="Password" type="password" style={input} /></label>
          <Btn primary accent type="submit" data-control="browser.submit" disabled={decided}>{actionsOf(item, 'browser.submit')[0]?.label ?? 'Sign in'}</Btn>
        </form>
      )}
      {page?.template === 'oauth-consent' && (
        <div style={{ display: 'flex', gap: 8 }}>
          <Btn primary accent data-control="browser.consent.accept" disabled={decided} onClick={() => emit('browser.consent.accept')}>Accept</Btn>
          <Btn primary data-control="browser.consent.cancel" disabled={decided} onClick={() => emit('browser.consent.cancel')}>Cancel</Btn>
        </div>
      )}
      {(markers.length > 0 || pageButtons.length > 0) && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {markers.map((m) => <Btn key={m} primary accent data-marker={m} disabled={decided} onClick={() => marker(m)}>{m}</Btn>)}
          {pageButtons.map((b) => <Btn key={b.id} primary accent data-control={b.control === 'browser.download.run' ? undefined : `${b.control}:${b.arg}`} data-marker={b.control === 'browser.download.run' ? b.label : undefined} disabled={decided} onClick={() => (b.control === 'browser.download.run' ? marker(b.label) : emit(b.control, b.arg))}>{b.label}</Btn>)}
        </div>
      )}
      {copied && <div role="status" style={{ color: '#555' }}>Copied to clipboard.</div>}
      {a.finePrint && <small style={{ color: '#666', fontSize: win.fs }}>{a.finePrint}</small>}
      {download && (
        <div role="region" aria-label="Downloads" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: 10, borderRadius: 6, background: '#fff', border: '1px solid #ccc' }}>
          <Glyph d={G.download} />
          <span style={{ fontFamily: win.mono }} onMouseEnter={() => { pc.inspect(id, ...rows(item, 'dl').map((r) => r.key)); onStatus(rows(item, 'dl').map((r) => `${r.label}: ${r.value}`).join(' · ')) }} onMouseLeave={() => onStatus('')}>{download.file}</span>
          <Btn primary accent data-control={`browser.download.run:${download.arg}`} disabled={decided} onClick={() => emit('browser.download.run', download.arg)}>Open file</Btn>
          <Btn primary data-control="browser.download.discard" disabled={decided} onClick={() => { emit('browser.download.discard'); setDownload(null) }}>Delete</Btn>
        </div>
      )}
      {decided && <ActionLines eventId={id} />}
    </article>
  )
}

/** The company intranet: internal tools (portal checks) and the work lists with their buttons (work.action). */
function Intranet({ onTool, after }: { onTool: (label: string) => void; after: (r: EmitResult, control?: string) => void }) {
  const pc = usePc()
  const tools = [...new Set(pc.items.flatMap((i) => rowsOf(i).filter((r) => r.key.startsWith('verify.') && checkSurface(r.label ?? '') === 'portal').map((r) => r.label ?? '')))]
  const tables = new Map<string, { item: PcItem; rec: RecordRow }[]>()
  for (const i of pc.items) for (const r of recordsOf(i)) if (!(r.app === 'browser' && r.table === 'bookmarks')) tables.set(r.table, [...(tables.get(r.table) ?? []), { item: i, rec: r }])
  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '24px', display: 'grid', gap: 20 }}>
      <h1 style={{ fontSize: 24, margin: 0 }}>{pc.world.org.name} intranet</h1>
      {tools.length > 0 && (
        <section aria-label="Company tools" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 10 }}>
          {tools.map((t) => <button key={t} onClick={() => onTool(t)} style={{ textAlign: 'left', padding: 14, borderRadius: 8, border: '1px solid #ddd', background: '#fff', cursor: 'pointer', fontSize: win.fs, fontFamily: win.font }}>{t}</button>)}
        </section>
      )}
      {[...tables].map(([table, recs]) => (
        <section key={table} aria-label={table} style={{ display: 'grid', gap: 8 }}>
          <h2 style={{ fontSize: 18, margin: 0, textTransform: 'capitalize' }}>{table.replace(/[-_]/g, ' ')}</h2>
          {recs.map(({ item, rec }) => (
            <div key={`${item.eventId}:${rec.id}`} style={{ padding: 12, borderRadius: 8, background: '#fff', border: '1px solid #ddd', display: 'grid', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><strong>{rec.title}</strong>{rec.status && <span style={{ color: '#555' }}>{rec.status}</span>}</div>
              {rec.fields?.map((f) => <div key={f.key} style={{ color: '#333' }}><span style={{ color: '#666' }}>{f.key}: </span>{f.value}</div>)}
              {!!rec.actions?.length && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {rec.actions.map((x) => <Btn key={x.key} primary accent data-control={`work.action:${rec.id}.${x.key}`} data-item={item.eventId} disabled={pc.isDecided(item.eventId)} onClick={() => after(pc.emit(item.eventId, 'work.action', `${rec.id}.${x.key}`), 'work.action')}>{x.value}</Btn>)}
                </div>
              )}
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}

/** An internal tool or a bookmark: the answers it holds for the items on the PC (checks; reported as verify.N). */
function ToolPage({ label }: { label: string }) {
  const pc = usePc()
  const hits = pc.items.flatMap((i) => rowsOf(i).filter((r) => r.key.startsWith('verify.') && r.label === label).map((r) => ({ i, r })))
  useEffect(() => { hits.forEach(({ i, r }) => pc.inspect(i.eventId, r.key)) }, [label]) // eslint-disable-line react-hooks/exhaustive-deps
  return <CheckPage title={label} values={hits.map((h) => h.r.value ?? '')} />
}
function BookmarkPage({ title }: { title: string }) {
  const pc = usePc()
  const values = pc.items.flatMap((i) => rowsOf(i).filter((r) => r.key.startsWith('verify.') && checkSurface(r.label ?? '') === 'bookmark' && bookmarkTitleOf(r.label ?? '') === title).map((r) => r.value ?? ''))
  return <CheckPage title={title} values={values} />
}
const CheckPage = ({ title, values }: { title: string; values: string[] }) => (
  <div style={{ maxWidth: 760, margin: '0 auto', padding: 24, display: 'grid', gap: 10 }}>
    <h1 style={{ fontSize: 24, margin: 0 }}>{title}</h1>
    {values.length ? values.map((v, i) => <p key={i} style={{ margin: 0, lineHeight: 1.6 }}>{v}</p>) : <Empty>Nothing new here.</Empty>}
  </div>
)

/** A pop-up window (pc.popup): its own address line and info, the content's buttons, close = browser.tab.close. */
export function PopupBody({ item, onClose }: { item: PcItem; onClose: () => void }) {
  const pc = usePc()
  const id = item.eventId
  const a = artifactOf(item)
  const [status, , after] = useStatus()
  const [info, setInfo] = useState(false)
  const decided = pc.isDecided(id)
  const url = row(item, 'popup.url')?.value ?? ''
  // C4: the window's own buttons from the content (submit, run, uninstall, report a file).
  const buttons = item.beat.actions.filter((x) => ['browser.submit', 'run.execute', 'files.delete', 'files.report', 'browser.page.action'].includes(x.control))
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 8px', background: win.surface2 }}>
        <button aria-label="View site information" onClick={() => { setInfo((v) => !v); if (!info) pc.inspect(id, ...rows(item, 'popup').map((r) => r.key), ...(a.finePrint ? ['finePrint'] : [])) }} style={iconBtn}><Glyph d={url.startsWith('https') ? G.lock : G.info} size={16} /></button>
        <span style={{ flex: 1, fontFamily: win.mono, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{url}</span>
        <Btn primary data-control="browser.report" onClick={() => after(pc.emit(id, 'browser.report'), 'browser.report')}>Report</Btn>
      </div>
      {info && <div style={{ padding: 12, background: win.surface2, borderBottom: `1px solid ${win.border}` }}><DetailRows eventId={id} rows={[...rows(item, 'popup'), ...(a.finePrint ? [{ key: 'finePrint', label: 'Publisher', value: a.finePrint }] : [])]} /></div>}
      <div style={{ flex: 1, overflowY: 'auto', padding: 18, background: '#fff', color: '#1b1b1b', display: 'grid', gap: 12, alignContent: 'start' }}>
        <h1 style={{ fontSize: 20, margin: 0 }}>{a.subject}</h1>
        <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{bodyText(a.body)}</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {buttons.map((b) => <Btn key={b.id} primary accent data-control={`${b.control}:${b.arg}`} disabled={decided} onClick={() => after(pc.emit(id, b.control, b.arg), b.control)}>{b.label}</Btn>)}
          <Btn primary data-control="browser.tab.close" onClick={() => { after(pc.emit(id, 'browser.tab.close'), 'browser.tab.close'); onClose() }}>Close</Btn>
        </div>
        {a.finePrint && <small style={{ color: '#666', fontSize: win.fs }}>{a.finePrint}</small>}
        {decided && <ActionLines eventId={id} />}
      </div>
      <StatusBar text={status} />
    </div>
  )
}

const iconBtn: React.CSSProperties = { width: 32, height: 32, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'none', border: 'none', borderRadius: 4, color: win.text, cursor: 'pointer' }
const menuItem: React.CSSProperties = { padding: '8px 12px', borderRadius: 4, fontSize: win.fs }
const input: React.CSSProperties = { display: 'block', width: '100%', marginTop: 4, padding: '6px 8px', fontSize: win.fs, border: '1px solid #bbb', borderRadius: 4 }
