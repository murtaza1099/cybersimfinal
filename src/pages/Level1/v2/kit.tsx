// Task C4: shared pieces of the v2 device overlays (phone, desk phone, world cards). Level 1's look: dark glass,
// cyan accents, JetBrains Mono labels, DM Sans text (≥ 14 px).
import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import type { BeatView } from '../../../../supabase/functions/level1-session/handlers'
import { speak } from './voice'

export const mono = "'JetBrains Mono',monospace"
export const display = "'Orbitron',sans-serif"
export const body = "'DM Sans',sans-serif"
export const cyan = '#00f0ff'

export type EmitResult = 'decided' | 'check' | 'neutral' | 'unbound' | 'closed'
export type DialResult = { kind: 'decided' } | { kind: 'answer'; who: string; text: string } | { kind: 'noAnswer' } | { kind: 'closed' }

/** What a device overlay gets from the v2 controller. Every control goes through emit (the shared action model). */
export interface DeviceApi {
  emit: (eventId: string, control: string, arg?: string) => EmitResult
  decideAction: (eventId: string, actionId: string) => void
  inspect: (eventId: string, ...keys: string[]) => void
  dial: (number: string) => DialResult
  isDecided: (eventId: string) => boolean
}

export interface DataRow { key: string; label?: string; value?: string }
export const rowsOf = (beat: BeatView | null): DataRow[] => (Array.isArray(beat?.supportingData) ? (beat!.supportingData as DataRow[]) : [])
export interface Artifact { from?: string; subject?: string; body?: string; finePrint?: string; attachment?: string; senderPhoneOrHandle?: string }
export const artifactOf = (beat: BeatView | null): Artifact => ((beat?.artifact ?? {}) as Artifact)
export interface Npc { name?: string; jobTitle?: string; appearance?: string }
export const npcOf = (beat: BeatView | null): Npc => ((beat?.npc ?? {}) as Npc)
export const contactsOf = (beat: BeatView | null): { name: string; number: string }[] => (Array.isArray(beat?.contacts) ? (beat!.contacts as { name: string; number: string }[]) : [])
export const bodyText = (t?: string) => (t ?? '').replace(/\[([^\]\n]{1,40})\]/g, '').replace(/[ \t]+\n/g, '\n').trim()

export function Button({ primary, children, style, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean }) {
  return (
    <button {...rest} data-primary="" style={{
      padding: '10px 16px', borderRadius: 8, cursor: rest.disabled ? 'default' : 'pointer', fontFamily: body, fontSize: 15,
      border: `1px solid ${primary ? cyan : 'rgba(0,240,255,0.28)'}`, background: primary ? 'rgba(0,240,255,0.12)' : 'transparent',
      color: rest.disabled ? '#6b7280' : '#e5e7eb', textAlign: 'left', lineHeight: 1.35, ...style,
    }}>{children}</button>
  )
}

/** A panel in Level 1's style, with a heading line and a close (back to the office) control. */
export function Panel({ heading, onClose, closeLabel = 'Back to office', children, width = 640, testId }: { heading: string; onClose?: () => void; closeLabel?: string; children: ReactNode; width?: number; testId?: string }) {
  return (
    <section data-testid={testId} style={{ width: `min(${width}px, calc(100vw - 24px))`, maxHeight: 'calc(100vh - 48px)', display: 'flex', flexDirection: 'column', background: 'linear-gradient(135deg, rgba(8,14,26,.98), rgba(6,10,18,.98))', border: '1px solid rgba(0,240,255,0.22)', borderRadius: 14, color: '#e5e7eb', fontFamily: body, fontSize: 15, overflow: 'hidden', boxShadow: '0 32px 80px rgba(0,0,0,.7)' }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 18px', borderBottom: '1px solid #1a1f2a' }}>
        <span style={{ flex: 1, fontFamily: display, fontSize: 13, letterSpacing: '.12em', color: cyan }}>{heading.toUpperCase()}</span>
        {onClose && <button data-primary onClick={onClose} style={{ background: 'none', border: '1px solid rgba(0,240,255,0.28)', borderRadius: 6, color: '#cbd5e1', cursor: 'pointer', padding: '6px 10px', fontFamily: mono, fontSize: 13 }}>{closeLabel}</button>}
      </header>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 18, display: 'grid', gap: 14, alignContent: 'start' }}>{children}</div>
    </section>
  )
}

/** A spoken conversation (desk phone, a visitor): lines so far, then the replies of the current node. Each line is
 *  spoken (voice.ts) and shown as its subtitle; a node whose only reply is blank moves on once its line is said. */
export function Dialogue({ beat, eventId, api, extra }: { beat: BeatView; eventId: string; api: DeviceApi; extra?: ReactNode }) {
  const d = beat.dialogue
  const [nodeId, setNodeId] = useState(d?.start ?? '')
  const [said, setSaid] = useState<{ who: string; text: string }[]>([])
  const node = d?.nodes.find((n) => n.id === nodeId)
  const auto = node && node.replies.length === 1 && !node.replies[0].text && node.replies[0].next ? node.replies[0].next : null
  useEffect(() => {
    if (!node?.text) return
    return speak(node.speaker ?? '', node.text, () => {
      if (!auto) return
      setSaid((s) => [...s, { who: node.speaker ?? '', text: node.text ?? '' }])
      setNodeId(auto)
    })
  }, [node, auto])
  if (!d) return null
  const decided = api.isDecided(eventId)
  const replies = node?.replies.filter((r) => r.text) ?? []
  return (
    <div data-testid="dialogue" style={{ display: 'grid', gap: 10 }}>
      {said.map((l, i) => <Line key={i} who={l.who} text={l.text} />)}
      {node?.text && <Line who={node.speaker ?? ''} text={node.text} current />}
      {!decided && node && replies.length > 0 && (
        <div style={{ display: 'grid', gap: 8 }}>
          {replies.map((r, i) => (
            <Button key={i} data-reply={r.action ? `action:${r.action}` : `next:${r.next}`} onClick={() => {
              setSaid((s) => [...s, ...(node.text ? [{ who: node.speaker ?? '', text: node.text }] : []), { who: 'You', text: r.text }])
              if (r.action) api.decideAction(eventId, r.action)
              else if (r.next) setNodeId(r.next)
            }}>{r.text}</Button>
          ))}
          {extra}
        </div>
      )}
    </div>
  )
}
export const Line = ({ who, text, current }: { who: string; text: string; current?: boolean }) => (
  <div data-subtitle={current ? '' : undefined} style={{ lineHeight: 1.55 }}><span style={{ fontFamily: mono, fontSize: 13, color: who === 'You' ? '#a5b4fc' : cyan, marginRight: 8 }}>{who}</span>{text}</div>
)
