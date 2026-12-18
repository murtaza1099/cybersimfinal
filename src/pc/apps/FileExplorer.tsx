// Task C3: File Explorer. Drives and folders from pc.files items; names hide known extensions (Windows default);
// right-click menu (Open, Delete, Report to IT, Properties); Properties is neutral (files.properties) and shows the
// full name with extension; Eject on removable drives (files.eject).
import { useState } from 'react'
import { actionsOf, artifactOf, filesOf, hostOf, row, rowsOf, usePc, type FileRow, type PcItem } from '../pcContext'
import { Glyph } from '../icons'
import { G } from '../theme'
import { ActionLines, Btn, DetailRows, Empty, StatusBar } from '../ui'
import { useStatus } from '../useStatus'
import { tookEffect } from '../effects'
import { win } from '../theme'

const TYPES: Record<string, string> = {
  lnk: 'Shortcut', pdf: 'PDF Document', xlsx: 'Microsoft Excel Worksheet', docx: 'Microsoft Word Document', zip: 'Compressed (zipped) Folder',
  exe: 'Application', msi: 'Windows Installer Package', js: 'JavaScript File', vbs: 'VBScript Script File', ps1: 'Windows PowerShell Script',
  txt: 'Text Document', png: 'PNG File', jpg: 'JPEG File', csv: 'Microsoft Excel Comma Separated Values File', json: 'JSON File', md: 'Markdown File',
}
const extOf = (name: string) => (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? '').toLowerCase()
const shownName = (name: string) => (TYPES[extOf(name)] ? name.slice(0, -(extOf(name).length + 1)) : name)
const typeOf = (f: FileRow) => (f.kind === 'shortcut' ? 'Shortcut' : f.kind === 'folder' ? 'File folder' : TYPES[extOf(f.name)] ?? `${extOf(f.name).toUpperCase()} File`)

interface Folder { path: string; label: string; removable: boolean; owner?: PcItem }
const folderLabel = (path: string, owner?: PcItem) => {
  const drive = /^([A-Z]):\/?$/.exec(path)
  if (drive) return `${/\(([^)]+)\)/.exec(artifactOf(owner!).subject ?? '')?.[1] ?? 'USB Drive'} (${drive[1]}:)`
  return path.replace(/\/$/, '')
}

/** The file a beat is about: the one its file controls name. Evidence rows describe that file only. */
const subjectFile = (item: PcItem) => ['files.open', 'files.report', 'files.delete'].flatMap((c) => actionsOf(item, c).map((a) => a.arg)).find(Boolean) ?? row(item, 'file.name')?.value
const evidence = (item: PcItem) => rowsOf(item).filter((r) => /^(file|zip|script)(\.|$)/.test(r.key))

export function FileExplorerApp() {
  const pc = usePc()
  const sources = pc.items.filter((i) => hostOf(i) === 'pc.files' || filesOf(i).length > 0 && hostOf(i) === 'pc.popup')
  const folders: Folder[] = []
  for (const i of sources) for (const f of filesOf(i)) {
    const path = f.folder ?? 'Downloads'
    if (!folders.some((x) => x.path === path)) folders.push({ path, label: folderLabel(path, i), removable: /^[A-Z]:\/?$/.test(path) && !path.startsWith('C'), owner: i })
  }
  const focus = pc.focusOf('files')
  const [path, setPath] = useState<string>(() => folders.find((f) => f.owner?.eventId === focus)?.path ?? 'This PC')
  const [ejected, setEjected] = useState<Record<string, true>>({})
  const [binned, setBinned] = useState<Record<string, true>>({})
  const [menu, setMenu] = useState<{ x: number; y: number; file: FileRow; item: PcItem } | null>(null)
  const [props, setProps] = useState<{ file: FileRow; item: PcItem } | null>(null)
  const [status, setStatus, after] = useStatus()
  const live = folders.filter((f) => !ejected[f.path])
  const folder = live.find((f) => f.path === path)
  const entries = sources.flatMap((i) => filesOf(i).filter((f) => (f.folder ?? 'Downloads') === path && !binned[`${i.eventId}:${f.name}`]).map((f) => ({ f, i })))

  // C4: Explorer's effect happens whatever matchAction says: Delete sends the file to the Recycle Bin, Eject removes the drive.
  const emit = (item: PcItem, c: string, arg?: string) => {
    const r = pc.emit(item.eventId, c, arg)
    after(r, c)
    if (tookEffect(r) && c === 'files.delete' && arg) setBinned((b) => ({ ...b, [`${item.eventId}:${arg}`]: true }))
    return r
  }
  const eject = (f: Folder) => { if (f.owner && tookEffect(emit(f.owner, 'files.eject'))) { setEjected((e) => ({ ...e, [f.path]: true })); setPath('This PC') } }
  const properties = (file: FileRow, item: PcItem) => {
    setProps({ file, item }); setMenu(null)
    if (file.name === subjectFile(item)) pc.inspect(item.eventId, ...evidence(item).map((r) => r.key))
  }

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }} onClick={() => setMenu(null)}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', borderBottom: `1px solid ${win.border}`, background: win.surface2 }}>
        <span style={{ flex: 1, fontFamily: win.mono, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{folder ? `This PC › ${folder.label}` : 'This PC'}</span>
        {folder?.removable && folder.owner && <Btn primary data-control="files.eject" onClick={() => eject(folder)}>Eject</Btn>}
      </div>
      {/* L1-RESET: an unknown drive shows what you can do with it (the beat's own options), not only a right-click menu. */}
      {folder?.removable && folder.owner && !pc.isDecided(folder.owner.eventId) && (
        <div data-testid="drive-options" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '8px 10px', borderBottom: `1px solid ${win.border}`, background: win.surface }}>
          {folder.owner.beat.actions.filter((a) => a.control.startsWith('files.')).map((a) => (
            <Btn key={a.id} data-action={a.id} onClick={() => (a.control === 'files.eject' ? eject(folder) : emit(folder.owner!, a.control, a.arg))}>{a.label}</Btn>
          ))}
        </div>
      )}
      <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
        <nav aria-label="Navigation pane" style={{ width: 200, flexShrink: 0, borderRight: `1px solid ${win.border}`, padding: 8, display: 'grid', alignContent: 'start', gap: 2, overflowY: 'auto' }}>
          {[{ path: 'This PC', label: 'This PC' }, ...live].map((f) => (
            <button key={f.path} onClick={() => setPath(f.path)} style={{ display: 'flex', gap: 8, alignItems: 'center', textAlign: 'left', padding: '6px 8px', borderRadius: 4, border: 'none', cursor: 'pointer', background: path === f.path ? win.surface3 : 'transparent', color: win.text, fontSize: win.fs, fontFamily: win.font }}>
              <Glyph d={f.path === 'This PC' ? G.pc : /^[A-Z]:/.test(f.path) ? G.drive : G.folder} size={16} />{f.label}
            </button>
          ))}
        </nav>
        <div style={{ flex: 1, minWidth: 0, overflow: 'auto' }}>
          {path === 'This PC' ? (
            <div style={{ padding: 16, display: 'grid', gap: 8 }}>
              <div style={{ color: win.textDim }}>Devices and drives</div>
              {['Local Disk (C:)', ...live.filter((f) => f.removable).map((f) => f.label)].map((d) => <div key={d} style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Glyph d={G.drive} />{d}</div>)}
            </div>
          ) : entries.length === 0 ? <Empty>This folder is empty.</Empty> : (
            <table role="grid" aria-label="Files" style={{ width: '100%', borderCollapse: 'collapse', fontSize: win.fs }}>
              <thead><tr style={{ color: win.textDim, textAlign: 'left' }}>{['Name', 'Type', 'Size'].map((h) => <th key={h} style={{ padding: '6px 10px', fontWeight: 400 }}>{h}</th>)}</tr></thead>
              <tbody>
                {entries.map(({ f, i }) => (
                  <tr key={`${i.eventId}:${f.name}`} data-file={f.name} onDoubleClick={() => emit(i, 'files.open', f.name)} tabIndex={0}
                    onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); const box = (e.currentTarget.closest('[data-window]') as HTMLElement).getBoundingClientRect(); setMenu({ x: e.clientX - box.left, y: e.clientY - box.top, file: f, item: i }) }}
                    onKeyDown={(e) => { if (e.key === 'Delete') emit(i, 'files.delete', f.name) }}
                    style={{ cursor: 'default' }}>
                    <td style={{ padding: '6px 10px' }}>{shownName(f.name)}</td>
                    <td style={{ padding: '6px 10px', color: win.textDim }}>{typeOf(f)}</td>
                    <td style={{ padding: '6px 10px', color: win.textDim }}>{f.size}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {folder?.owner && pc.isDecided(folder.owner.eventId) && <div style={{ padding: 16 }}><ActionLines eventId={folder.owner.eventId} /></div>}
        </div>
      </div>
      {menu && (
        <div role="menu" aria-label="File menu" style={{ position: 'absolute', left: menu.x, top: menu.y, zIndex: 20, minWidth: 200, padding: 4, borderRadius: 8, background: win.surface2, border: `1px solid ${win.border}`, boxShadow: '0 8px 24px rgba(0,0,0,.5)' }} onClick={(e) => e.stopPropagation()}>
          {([['Open', () => emit(menu.item, 'files.open', menu.file.name)], ['Delete', () => emit(menu.item, 'files.delete', menu.file.name)], ['Report to IT', () => emit(menu.item, 'files.report', menu.file.name)], ['Properties', () => properties(menu.file, menu.item)]] as [string, () => void][]).map(([l, fn]) => (
            <div key={l} role="menuitem" tabIndex={0} data-menu={l} onClick={() => { setMenu(null); fn() }} style={{ padding: '8px 12px', borderRadius: 4, cursor: 'pointer' }}>{l}</div>
          ))}
        </div>
      )}
      {props && <Properties file={props.file} item={props.item} onClose={() => setProps(null)} />}
      <StatusBar text={status || `${entries.length} item${entries.length === 1 ? '' : 's'}`} />
    </div>
  )
}

function Properties({ file, item, onClose }: { file: FileRow; item: PcItem; onClose: () => void }) {
  const rowsShown = file.name === subjectFile(item) ? evidence(item).filter((r) => r.key !== 'file.name') : []
  return (
    <div role="dialog" aria-label={`${shownName(file.name)} Properties`} style={{ position: 'absolute', top: 40, left: '50%', transform: 'translateX(-50%)', zIndex: 30, width: 'min(420px, 92%)', maxHeight: 'calc(100% - 60px)', overflowY: 'auto', padding: 16, borderRadius: 8, background: win.surface2, border: `1px solid ${win.border}`, boxShadow: '0 12px 40px rgba(0,0,0,.6)', display: 'grid', gap: 10 }}>
      <div style={{ fontWeight: 600 }}>General</div>
      <input aria-label="File name" readOnly value={file.name} style={{ fontSize: win.fs, padding: '6px 8px', background: win.surface, color: win.text, border: `1px solid ${win.border}`, borderRadius: 4, fontFamily: win.font }} />
      <DetailRows eventId={item.eventId} rows={[
        { key: 'type', label: 'Type of file', value: `${typeOf(file)} (.${extOf(file.name)})` },
        { key: 'location', label: 'Location', value: (file.folder ?? 'Downloads').replace(/\/$/, '') },
        ...(file.size ? [{ key: 'size', label: 'Size', value: file.size }] : []),
        ...rowsShown,
      ]} />
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}><Btn accent onClick={onClose}>OK</Btn><Btn onClick={onClose}>Cancel</Btn></div>
    </div>
  )
}
