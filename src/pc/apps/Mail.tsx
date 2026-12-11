// Task C3: Mail. Inbox of pc.mail items; reading pane with full message details (neutral: mail.headers), link hover
// (neutral: mail.link.hover), invite details (neutral: calendar.open); the standard toolbar emits decisive controls.
import { useState } from 'react'
import { isExternalSender } from '@/world/useWorld'
import { actionsOf, artifactOf, bodyText, filesOf, hostOf, parseSender, row, rowsOf, rows, usePc, type PcItem } from '../pcContext'
import { ActionLines, Btn, DetailRows, Empty, StatusBar } from '../ui'
import { useStatus } from '../useStatus'
import { win } from '../theme'

const NOT_DETAILS = ['link', 'invite', 'verify', 'page', 'popup', 'clipboard', 'dl', 'qr']
const detailRows = (item: PcItem) => rowsOf(item).filter((r) => !NOT_DETAILS.includes(r.key.split('.')[0]))
const GONE = new Set(['mail.report', 'mail.delete', 'mail.junk'])

export function MailApp() {
  const pc = usePc()
  const [gone, setGone] = useState<Record<string, true>>({})
  const [read, setRead] = useState<Record<string, true>>({})
  const mails = pc.items.filter((i) => hostOf(i) === 'pc.mail' && !gone[i.eventId]).reverse()
  const selectedId = pc.focusOf('mail')
  const mail = mails.find((m) => m.eventId === selectedId)

  const select = (id: string) => { pc.setFocus('mail', id); setRead((r) => ({ ...r, [id]: true })) }
  const removed = (id: string) => { setGone((g) => ({ ...g, [id]: true })); pc.setFocus('mail', undefined) }

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
      <nav aria-label="Folders" style={{ width: 150, flexShrink: 0, borderRight: `1px solid ${win.border}`, padding: '10px 8px', display: 'grid', alignContent: 'start', gap: 2 }}>
        {['Inbox', 'Drafts', 'Sent Items', 'Junk Email', 'Deleted Items'].map((f, i) => (
          <div key={f} style={{ padding: '6px 10px', borderRadius: 4, background: i === 0 ? win.surface3 : undefined, color: i === 0 ? win.text : win.textDim, display: 'flex', justifyContent: 'space-between' }}>
            <span>{f}</span>{i === 0 && <span>{mails.filter((m) => !read[m.eventId]).length || ''}</span>}
          </div>
        ))}
      </nav>
      <div role="list" aria-label="Messages" style={{ width: 'min(320px, 38%)', flexShrink: 0, borderRight: `1px solid ${win.border}`, overflowY: 'auto' }}>
        {mails.length === 0 && <Empty>Nothing in Inbox</Empty>}
        {mails.map((m) => {
          const a = artifactOf(m)
          return (
            <div role="listitem" key={m.eventId} onClick={() => select(m.eventId)} data-mail={m.eventId}
              style={{ padding: '10px 14px', cursor: 'pointer', borderBottom: `1px solid ${win.border}`, background: m.eventId === selectedId ? '#353b48' : undefined, borderLeft: `3px solid ${read[m.eventId] ? 'transparent' : win.accent}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontWeight: read[m.eventId] ? 400 : 600 }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{parseSender(a.from).name || '(no sender)'}</span>
                <span style={{ color: win.textDim, flexShrink: 0 }}>{pc.timeOf(m.eventId)}</span>
              </div>
              <div style={{ color: read[m.eventId] ? win.textDim : win.accent, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.subject}</div>
              <div style={{ color: win.textDim, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{bodyText(a.body).split('\n').find(Boolean)}</div>
            </div>
          )
        })}
      </div>
      {mail ? <Reader key={mail.eventId} item={mail} onGone={() => removed(mail.eventId)} /> : <Empty>Select an item to read</Empty>}
    </div>
  )
}

function Reader({ item, onGone }: { item: PcItem; onGone: () => void }) {
  const pc = usePc()
  const id = item.eventId
  const a = artifactOf(item)
  const sender = parseSender(a.from)
  const [details, setDetails] = useState(false)
  const [compose, setCompose] = useState<'reply' | 'forward' | null>(null)
  const [inviteMore, setInviteMore] = useState(false)
  const [status, setStatus, after] = useStatus()
  const decided = pc.isDecided(id)
  const invite = rows(item, 'invite')
  const attachments = [...new Set([a.attachment, ...filesOf(item).map((f) => f.name)].filter((x): x is string => !!x))]

  const act = (control: string, arg?: string) => {
    const r = pc.emit(id, control, arg)
    after(r)
    if (r === 'decided' && GONE.has(control)) setStatus(control === 'mail.report' ? 'Thanks for reporting. The message was moved.' : 'Message moved.')
    if (r === 'decided') setCompose(null)
    return r
  }
  const toolbar: [string, string][] = [['Reply', 'reply'], ['Forward', 'forward'], ['Delete', 'mail.delete'], ['Junk', 'mail.junk'], ['Report', 'mail.report'], ['Block sender', 'mail.block']]
  const showDetails = () => { setDetails((d) => !d); if (!details) pc.inspect(id, 'from', ...(a.replyTo ? ['replyTo'] : []), ...detailRows(item).map((r) => r.key)) }

  return (
    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
      <div role="toolbar" aria-label="Message actions" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '8px 12px', borderBottom: `1px solid ${win.border}`, background: win.surface2 }}>
        {toolbar.map(([label, c]) => (
          <Btn key={c} primary disabled={decided} onClick={() => {
            if (c === 'reply' || c === 'forward') { setCompose(c); return }
            if (act(c) === 'decided' && GONE.has(c)) setTimeout(onGone, 900)
          }}>{label}</Btn>
        ))}
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '16px 20px' }}>
        <h2 style={{ fontSize: 20, fontWeight: 600, margin: '0 0 10px' }}>{a.subject}</h2>
        {isExternalSender(sender.address || undefined, pc.world.org.domain) && (
          <div role="note" style={{ background: win.warnBg, color: win.warnText, padding: '8px 12px', borderRadius: 4, marginBottom: 10 }}>
            External sender: this message came from outside {pc.world.org.name}.
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div aria-hidden style={{ width: 36, height: 36, borderRadius: '50%', background: '#6264a7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600 }}>{(sender.name || '?').slice(0, 1).toUpperCase()}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600 }}>{sender.name}{sender.address && sender.address !== sender.name && <span style={{ fontWeight: 400, color: win.textDim }}> &lt;{sender.address}&gt;</span>}</div>
            <div style={{ color: win.textDim }}>To: {pc.world.player.displayName} · {pc.world.clock.weekday} {pc.timeOf(id)}</div>
          </div>
          <Btn aria-label="Message details" aria-expanded={details} onClick={showDetails}>{details ? 'Hide details' : 'Details'}</Btn>
        </div>
        {details && (
          <div style={{ margin: '10px 0', padding: 12, borderRadius: 6, background: win.surface2 }}>
            <DetailRows eventId={id} rows={[
              { key: 'from', label: 'From', value: a.from || '(none)' },
              { key: 'replyTo', label: 'Reply-To', value: a.replyTo || sender.address || '(same as sender)' },
              { key: 'to', label: 'To', value: pc.world.player.displayName },
              { key: 'date', label: 'Date', value: `${pc.world.clock.weekday} ${pc.world.clock.date}, ${pc.timeOf(id)}` },
              ...detailRows(item),
            ]} />
          </div>
        )}
        <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6, marginTop: 14 }}>{bodyText(a.body)}</div>
        {actionsOf(item, 'mail.link.click').map((l) => (
          <div key={l.id} style={{ marginTop: 10 }}>
            <button data-primary onClick={() => act('mail.link.click', l.arg)} disabled={decided}
              onMouseEnter={() => { pc.inspect(id, `link.${l.arg}`); setStatus(row(item, `link.${l.arg}`)?.value ?? '') }}
              onFocus={() => { pc.inspect(id, `link.${l.arg}`); setStatus(row(item, `link.${l.arg}`)?.value ?? '') }}
              onMouseLeave={() => setStatus('')}
              style={{ background: 'none', border: 'none', padding: 0, color: win.accent, textDecoration: 'underline', cursor: 'pointer', fontSize: win.fs, fontFamily: win.font }}>{l.label}</button>
          </div>
        ))}
        {attachments.map((f) => (
          <div key={f} style={{ display: 'inline-flex', gap: 8, alignItems: 'center', marginTop: 12, marginRight: 8, padding: '6px 10px', border: `1px solid ${win.border}`, borderRadius: 6 }}>
            <span>📎 {f}</span>
            <Btn primary disabled={decided} onClick={() => act('mail.attachment.open', f)}>Open</Btn>
            <Btn onClick={() => { pc.inspect(id, ...rows(item, 'file').map((r) => r.key)); setStatus(rows(item, 'file').map((r) => `${r.label}: ${r.value}`).join(' · ')) }}>Preview</Btn>
          </div>
        ))}
        {invite.length > 0 && (
          <div style={{ marginTop: 14, padding: 12, borderRadius: 6, border: `1px solid ${win.border}`, display: 'grid', gap: 8 }}>
            <div>📅 {row(item, 'invite.start')?.value}{row(item, 'invite.end') && ` – ${row(item, 'invite.end')?.value}`}</div>
            <div><Btn onClick={() => { setInviteMore((v) => !v); if (!inviteMore) pc.inspect(id, ...invite.map((r) => r.key)) }}>{inviteMore ? 'Fewer details' : 'More details'}</Btn></div>
            {inviteMore && <DetailRows eventId={id} rows={invite} />}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[['Accept', 'calendar.accept'], ['Tentative', 'calendar.tentative'], ['Decline', 'calendar.decline'], ['Join', 'calendar.join'], ['Report', 'calendar.report']].map(([l, c]) => (
                <Btn key={c} primary disabled={decided} onClick={() => act(c)}>{l}</Btn>
              ))}
            </div>
          </div>
        )}
        {actionsOf(item, 'qr.open').length > 0 && (
          <div style={{ marginTop: 14, display: 'flex', gap: 12, alignItems: 'center' }}>
            <div aria-label="QR code" role="img" style={{ width: 96, height: 96, background: 'repeating-conic-gradient(#000 0 25%, #fff 0 50%) 0 0 / 16px 16px', border: '6px solid #fff' }} />
            <Btn primary disabled={decided} onClick={() => act('qr.open')}>Scan with phone</Btn>
          </div>
        )}
        {compose && !decided && <Composer item={item} kind={compose} onSend={(c, arg) => act(c, arg)} onDiscard={() => setCompose(null)} />}
        {decided && <ActionLines eventId={id} />}
      </div>
      <StatusBar text={status} />
    </div>
  )
}

function Composer({ item, kind, onSend, onDiscard }: { item: PcItem; kind: 'reply' | 'forward'; onSend: (control: string, arg?: string) => void; onDiscard: () => void }) {
  const a = artifactOf(item)
  const replies = actionsOf(item, 'mail.reply.send')
  return (
    <div aria-label={kind === 'reply' ? 'Reply' : 'Forward'} role="group" style={{ marginTop: 16, padding: 12, borderRadius: 6, border: `1px solid ${win.accent}`, display: 'grid', gap: 10 }}>
      <div style={{ color: win.textDim }}>{kind === 'reply' ? `To: ${parseSender(a.replyTo || a.from).name || a.from}` : 'To: (choose a recipient)'}</div>
      <div style={{ color: win.textDim }}>{kind === 'reply' ? `RE: ${a.subject}` : `FW: ${a.subject}`}</div>
      {kind === 'reply' ? (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {(replies.length ? replies : [{ id: 'none', arg: '', label: 'Thanks, received.' }]).map((r) => (
            <Btn key={r.id} primary accent onClick={() => onSend('mail.reply.send', r.arg)}>{r.label}</Btn>
          ))}
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 6 }}><Btn primary accent onClick={() => onSend('mail.forward.send')}>Send</Btn></div>
      )}
      <div><Btn onClick={onDiscard}>Discard</Btn></div>
    </div>
  )
}
