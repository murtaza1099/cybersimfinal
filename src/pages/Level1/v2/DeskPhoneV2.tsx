// Task C4: the desk phone. An incoming call rings with its caller ID; answer to talk (the conversation's replies can
// decide), hang up at any time (phone.hangup). The keypad dials out: a number a beat binds decides it; an official
// number (555-0100–0149) is a check that someone answers; anything else rings out, as a real phone would.
import { useState } from 'react'
import type { BeatView } from '../../../../supabase/functions/level1-session/handlers'
import { Button, Dialogue, Line, Panel, artifactOf, contactsOf, cyan, mono, npcOf, type DeviceApi, type DialResult } from './kit'

export interface DeskPhoneProps {
  call: { eventId: string; beat: BeatView } | null // the current beat when it is a call on this phone
  contacts: { name: string; number: string }[]
  api: DeviceApi
  onClose: () => void
  onUsePc: () => void
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#']
const shown = (digits: string) => (digits.length === 7 ? `${digits.slice(0, 3)}-${digits.slice(3)}` : digits)

export default function DeskPhoneV2({ call, contacts, api, onClose, onUsePc }: DeskPhoneProps) {
  const [answered, setAnswered] = useState<string | null>(null)
  const [hungUp, setHungUp] = useState<string | null>(null)
  const [held, setHeld] = useState(false) // on hold: the keypad works, the caller waits (no control is sent)
  const [number, setNumber] = useState('')
  const [result, setResult] = useState<(DialResult & { number: string }) | null>(null)
  const ringing = call && !api.isDecided(call.eventId) && hungUp !== call.eventId
  const inCall = ringing && answered === call!.eventId
  const talking = inCall && !held
  const a = artifactOf(call?.beat ?? null)
  const caller = [a.from, a.senderPhoneOrHandle].filter(Boolean).join(' · ')

  const hangUp = () => {
    if (!call) return
    api.emit(call.eventId, 'phone.hangup')
    setHungUp(call.eventId)
  }
  const dial = (n: string) => {
    if (!n) return
    setResult({ ...api.dial(n), number: n })
    setNumber('')
  }

  return (
    <Panel heading="Desk phone" onClose={onClose} testId="desk-phone" width={560}>
      {ringing && !inCall && (
        <div data-testid="incoming-call" style={{ display: 'grid', gap: 12, padding: 14, borderRadius: 10, border: `1px solid ${cyan}55`, background: 'rgba(0,240,255,0.06)' }}>
          <div style={{ fontFamily: mono, fontSize: 13, color: cyan, letterSpacing: '.1em' }}>INCOMING CALL</div>
          <div style={{ fontSize: 20 }} onMouseEnter={() => api.inspect(call!.eventId, 'caller')}>{caller || 'Unknown caller'}</div>
          <div style={{ display: 'flex', gap: 10 }}>
            <Button primary onClick={() => { setAnswered(call!.eventId); api.inspect(call!.eventId, 'caller') }}>Answer</Button>
            <Button onClick={hangUp}>Decline</Button>
          </div>
        </div>
      )}
      {inCall && held && (
        <div data-testid="on-hold" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 10, borderRadius: 8, border: `1px solid ${cyan}33` }}>
          <span style={{ flex: 1, fontFamily: mono, fontSize: 13, color: cyan }}>ON HOLD · {caller}</span>
          <Button primary onClick={() => setHeld(false)}>Resume call</Button>
        </div>
      )}
      {inCall && (
        <div data-testid="in-call" style={{ display: held ? 'none' : 'grid', gap: 12 }}>
          <div style={{ fontFamily: mono, fontSize: 13, color: cyan }}>ON CALL · {caller}{npcOf(call!.beat).name ? ` · ${npcOf(call!.beat).name}` : ''}</div>
          {call!.beat.dialogue
            ? <Dialogue beat={call!.beat} eventId={call!.eventId} api={api} />
            : <Line who={a.from ?? ''} text={a.body ?? ''} />}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Button onClick={hangUp}>Hang up</Button>
            <Button onClick={() => setHeld(true)}>Hold</Button>
            <Button onClick={onUsePc}>Use your PC</Button>
          </div>
        </div>
      )}
      {!talking && (
        <div style={{ display: 'grid', gap: 10 }}>
          <div aria-label="Number" data-testid="dial-display" style={{ minHeight: 40, padding: '8px 12px', borderRadius: 8, background: '#05080f', border: '1px solid #1a1f2a', fontFamily: mono, fontSize: 22, letterSpacing: '.08em' }}>{shown(number)}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            {KEYS.map((k) => <Button key={k} aria-label={`Key ${k}`} onClick={() => setNumber((n) => (n + k).slice(0, 15))} style={{ textAlign: 'center', fontFamily: mono, fontSize: 18 }}>{k}</Button>)}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <Button primary onClick={() => dial(number)} disabled={!number}>Call</Button>
            <Button onClick={() => setNumber((n) => n.slice(0, -1))} disabled={!number}>Delete</Button>
          </div>
          {contacts.length > 0 && (
            <div style={{ display: 'grid', gap: 6 }}>
              <div style={{ fontFamily: mono, fontSize: 13, color: '#9ca3af' }}>DIRECTORY</div>
              {contacts.map((c) => <Button key={c.number} onClick={() => dial(c.number)}>{c.name} · {c.number}</Button>)}
            </div>
          )}
          {result && (
            <div data-testid="dial-result" style={{ padding: 12, borderRadius: 8, background: '#0b111c', lineHeight: 1.55 }}>
              {result.kind === 'answer' ? <Line who={result.who} text={result.text} />
                : result.kind === 'noAnswer' ? `Calling ${result.number}… no answer.`
                  : `Calling ${result.number}…`}
            </div>
          )}
        </div>
      )}
    </Panel>
  )
}

export const contactsFrom = (beats: (BeatView | null)[]) => {
  const seen = new Map<string, { name: string; number: string }>()
  for (const b of beats) for (const c of contactsOf(b)) if (!seen.has(c.number)) seen.set(c.number, c)
  return [...seen.values()]
}
