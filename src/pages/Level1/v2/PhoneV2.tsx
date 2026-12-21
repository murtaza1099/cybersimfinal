// Task C4: the personal phone (Messages). Threads by sender; links and phone numbers in a text are tappable; the
// sign-in prompt has Approve/Deny; smart replies send; the menu has Call, Block number and Report spam. Like real
// Android, these are always there, bound by the beat or not: the effect is the same either way.
import { useEffect, useRef, useState } from 'react'
import type { BeatView } from '../../../../supabase/functions/level1-session/handlers'
import CenteredOverlay from '../components/ui/CenteredOverlay'
import { artifactOf, bodyText, body, cyan, mono, rowsOf, type DeviceApi, type DialResult } from './kit'

export interface PhoneProps {
  threads: { eventId: string; beat: BeatView }[] // SMS beats so far, oldest first
  current: string | null
  api: DeviceApi
  clock: string
  onClose: () => void
}

const EFFECT: Record<string, string> = { 'sms.block': 'Number blocked.', 'sms.report': 'Reported as spam.', 'sms.link.tap': 'Opening link…', 'sms.reply.send': 'Sent.', 'mfa.approve': 'Approved.', 'mfa.deny': 'Denied.', 'phone.ignore': 'Phone silenced.' }
// A link (with or without a scheme, e.g. a shortened bit.ly/… link) or a phone number.
const TOKEN = /(https?:\/\/[^\s]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)+\/[^\s]+|\b\d{3}-\d{4}\b)/gi
const isLink = (part: string) => /^(https?:\/\/|[a-z0-9-]+(?:\.[a-z0-9-]+)+\/)/i.test(part)

export default function PhoneV2({ threads, current, api, clock, onClose }: PhoneProps) {
  const [open, setOpen] = useState<string | null>(current)
  const [status, setStatus] = useState('')
  const [sent, setSent] = useState<Record<string, string[]>>({})
  const [menu, setMenu] = useState(false)
  const [details, setDetails] = useState(false)
  const [call, setCall] = useState<(DialResult & { number: string }) | null>(null)
  const thread = threads.find((t) => t.eventId === open)

  const act = (eventId: string, control: string, arg?: string, label?: string) => {
    const r = api.emit(eventId, control, arg)
    if (r !== 'neutral' && r !== 'check') setStatus(EFFECT[control] ?? '')
    if (control === 'sms.reply.send' && label && r !== 'neutral') setSent((s) => ({ ...s, [eventId]: [...(s[eventId] ?? []), label] }))
    return r
  }
  const dial = (n: string) => { setMenu(false); setCall({ ...api.dial(n), number: n }) }
  // Esc = back one level: the call screen, the menu, the details, the conversation, then the phone itself.
  const esc = useRef<() => void>(() => {})
  esc.current = () => {
    if (call) return setCall(null)
    if (menu) return setMenu(false)
    if (details) return setDetails(false)
    if (open) { setOpen(null); return }
    onClose()
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); esc.current() } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  return (
    <CenteredOverlay size="phone" zIndex={170} onPointerDown={(e) => e.stopPropagation()}>
      <div data-testid="personal-phone" className="v2-device-in" style={{ width: '100%', height: '100%', background: '#06080f', borderRadius: 36, padding: '12px 8px 20px', boxShadow: '0 0 0 1px #1a1f2a, 0 32px 80px #00000099', display: 'flex', flexDirection: 'column', fontFamily: body }}>
        <div style={{ width: 60, height: 6, background: '#0d1017', borderRadius: 3, margin: '0 auto 8px' }} />
        <div style={{ flex: 1, minHeight: 0, borderRadius: 24, overflow: 'hidden', background: '#070c14', display: 'flex', flexDirection: 'column', color: '#e5e7eb', position: 'relative' }}>
          <div style={{ height: 26, display: 'flex', alignItems: 'center', padding: '0 14px', fontFamily: mono, fontSize: 13, color: '#9ca3af' }}>
            <span>{clock}</span><span style={{ marginLeft: 'auto' }}>▮▮▮▮ 🔋</span>
          </div>
          {!thread ? (
            <div role="list" aria-label="Conversations" style={{ flex: 1, overflowY: 'auto' }}>
              <div style={{ padding: '10px 16px', fontSize: 20 }}>Messages</div>
              {threads.length === 0 && <div style={{ padding: 16, color: '#6b7280' }}>No messages.</div>}
              {[...threads].reverse().map((t) => (
                <div role="listitem" key={t.eventId} onClick={() => { setOpen(t.eventId); setStatus('') }} style={{ padding: '12px 16px', borderBottom: '1px solid #111827', cursor: 'pointer' }}>
                  <div style={{ fontWeight: api.isDecided(t.eventId) ? 400 : 700 }}>{artifactOf(t.beat).from || artifactOf(t.beat).senderPhoneOrHandle}</div>
                  <div style={{ color: '#9ca3af', fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{bodyText(artifactOf(t.beat).body)}</div>
                </div>
              ))}
            </div>
          ) : (
            <Thread key={thread.eventId} t={thread} api={api} act={act} dial={dial} sent={sent[thread.eventId] ?? []}
              menu={menu} setMenu={setMenu} details={details} setDetails={setDetails} onBack={() => { setOpen(null); setMenu(false); setDetails(false) }} />
          )}
          {call && (
            <div data-testid="phone-call" style={{ position: 'absolute', inset: 0, background: 'rgba(5,8,15,.97)', display: 'grid', alignContent: 'center', gap: 14, padding: 20, textAlign: 'center' }}>
              <div style={{ fontFamily: mono, color: cyan }}>Calling {call.number}</div>
              <div style={{ lineHeight: 1.55 }}>{call.kind === 'answer' ? `${call.who}: ${call.text}` : call.kind === 'noAnswer' ? 'No answer.' : ''}</div>
              <button data-primary onClick={() => setCall(null)} style={{ justifySelf: 'center', width: 62, height: 62, borderRadius: '50%', background: '#ef4444', border: 'none', color: '#fff', fontSize: 14, cursor: 'pointer' }}>End</button>
            </div>
          )}
          <div role="status" style={{ minHeight: 24, padding: '2px 14px', fontSize: 14, color: '#9ca3af' }}>{status}</div>
        </div>
        <button data-primary onClick={onClose} style={{ marginTop: 10, alignSelf: 'center', background: 'none', border: '1px solid rgba(0,240,255,0.28)', borderRadius: 6, color: '#cbd5e1', cursor: 'pointer', padding: '6px 12px', fontFamily: mono, fontSize: 13 }}>Put the phone down</button>
      </div>
    </CenteredOverlay>
  )
}

function Thread({ t, api, act, dial, sent, menu, setMenu, details, setDetails, onBack }: {
  t: { eventId: string; beat: BeatView }; api: DeviceApi; act: (e: string, c: string, a?: string, l?: string) => unknown; dial: (n: string) => void; sent: string[]
  menu: boolean; setMenu: (v: boolean) => void; details: boolean; setDetails: (v: boolean) => void; onBack: () => void
}) {
  const { eventId, beat } = t
  const a = artifactOf(beat)
  const rows = rowsOf(beat)
  const decided = api.isDecided(eventId)
  const number = a.senderPhoneOrHandle || a.from || ''
  const linkArg = (url: string) => {
    const r = rows.find((x) => x.value === url && /^(sms\.)?link/.test(x.key))
    const taps = beat.actions.filter((x) => x.control === 'sms.link.tap')
    // A row keyed bare "link" names no arg: with one bound link, that is the one tapped.
    const bare = !r || (/^(sms\.)?link$/.test(r.key) && taps.length === 1)
    const bound = taps.find((x) => r?.key === `link.${x.arg}` || r?.key === `sms.link.${x.arg}`) ?? (bare ? taps[0] : undefined)
    return bound?.arg ?? r?.key.replace(/^(sms\.)?link\.?/, '') ?? ''
  }
  const mfa = beat.actions.filter((x) => x.control.startsWith('mfa.'))
  const replies = beat.actions.filter((x) => x.control === 'sms.reply.send')
  const silence = beat.actions.find((x) => x.control === 'phone.ignore')
  const calls = beat.actions.filter((x) => x.control === 'phone.dial')
  const looked = rows.filter((r) => !r.key.startsWith('verify.'))
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderBottom: '1px solid #111827' }}>
        <button aria-label="Back" onClick={onBack} style={iconBtn}>‹</button>
        <button aria-label="Details" onClick={() => { setDetails(!details); api.inspect(eventId, ...looked.map((r) => r.key)) }} style={{ ...iconBtn, flex: 1, textAlign: 'left', fontSize: 16 }}>{a.from || number}</button>
        <button aria-label="More options" data-primary onClick={() => setMenu(!menu)} style={iconBtn}>⋮</button>
      </div>
      {menu && (
        <div role="menu" style={{ position: 'absolute', right: 10, top: 70, zIndex: 3, background: '#111827', border: '1px solid #1f2937', borderRadius: 8, padding: 4, minWidth: 170 }}>
          {number && /\d{3}-?\d{4}/.test(number) && <div role="menuitem" data-primary onClick={() => dial(number)} style={menuItem}>Call</div>}
          <div role="menuitem" data-primary data-control="sms.block" onClick={() => { setMenu(false); act(eventId, 'sms.block') }} style={menuItem}>Block number</div>
          <div role="menuitem" data-primary data-control="sms.report" onClick={() => { setMenu(false); act(eventId, 'sms.report') }} style={menuItem}>Report spam</div>
        </div>
      )}
      {details && (
        <dl style={{ margin: 0, padding: '8px 14px', display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '4px 10px', fontSize: 14, background: '#0b111c' }}>
          <dt style={{ color: '#9ca3af' }}>From</dt><dd style={{ margin: 0, fontFamily: mono }}>{number}</dd>
          {looked.map((r) => <div key={r.key} style={{ display: 'contents' }}><dt style={{ color: '#9ca3af' }}>{r.label}</dt><dd style={{ margin: 0, wordBreak: 'break-all', fontFamily: mono }}>{r.value}</dd></div>)}
        </dl>
      )}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div data-testid="sms-bubble" style={{ alignSelf: 'flex-start', maxWidth: '88%', padding: '10px 12px', borderRadius: 14, background: '#1f2937', whiteSpace: 'pre-wrap', lineHeight: 1.5, fontSize: 15, wordBreak: 'break-word' }}>
          {bodyText(a.body).split(TOKEN).map((part, i) => (
            isLink(part) ? <a key={i} href="#" data-control="sms.link.tap" onClick={(e) => { e.preventDefault(); act(eventId, 'sms.link.tap', linkArg(part)) }} style={{ color: '#7dd3fc' }}>{part}</a>
              : /^\d{3}-\d{4}$/.test(part) ? <a key={i} href="#" data-dial={part} onClick={(e) => { e.preventDefault(); dial(part) }} style={{ color: '#7dd3fc' }}>{part}</a>
                : <span key={i}>{part}</span>
          ))}
        </div>
        {a.finePrint && <div style={{ fontSize: 13, color: '#9ca3af' }}>{a.finePrint}</div>}
        {mfa.length > 0 && (
          <div data-testid="signin-prompt" style={{ display: 'flex', gap: 8 }}>
            {mfa.map((m) => <button key={m.id} data-primary data-control={m.control} disabled={decided} onClick={() => act(eventId, m.control)} style={pill(m.control === 'mfa.approve')}>{m.label}</button>)}
          </div>
        )}
        {sent.map((s, i) => <div key={i} style={{ alignSelf: 'flex-end', maxWidth: '80%', padding: '8px 12px', borderRadius: 14, background: '#3b3f8f', fontSize: 15 }}>{s}</div>)}
      </div>
      {!decided && (replies.length > 0 || silence || calls.length > 0) && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', padding: '6px 10px' }}>
          {replies.map((r) => <button key={r.id} data-primary data-control={`sms.reply.send:${r.arg}`} onClick={() => act(eventId, 'sms.reply.send', r.arg, r.label)} style={pill(false)}>{r.label}</button>)}
          {calls.map((c) => <button key={c.id} data-primary data-dial={c.arg} onClick={() => dial(c.arg)} style={pill(false)}>{c.label}</button>)}
          {silence && <button data-primary data-control="phone.ignore" onClick={() => act(eventId, 'phone.ignore')} style={pill(false)}>{silence.label}</button>}
        </div>
      )}
    </div>
  )
}

const iconBtn: React.CSSProperties = { background: 'none', border: 'none', color: '#e5e7eb', fontSize: 20, cursor: 'pointer', padding: '4px 8px' }
const menuItem: React.CSSProperties = { padding: '10px 12px', fontSize: 15, cursor: 'pointer', borderRadius: 4 }
const pill = (primary: boolean): React.CSSProperties => ({ padding: '8px 14px', borderRadius: 18, border: `1px solid ${primary ? cyan : '#374151'}`, background: primary ? 'rgba(0,240,255,0.12)' : 'transparent', color: '#e5e7eb', fontSize: 14, cursor: 'pointer', fontFamily: body })
