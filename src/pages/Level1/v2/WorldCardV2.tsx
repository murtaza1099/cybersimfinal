// Task C4: things that happen in the office itself: a USB drive by the lift, someone at the door, a visitor who
// follows you. What you see (and can look at more closely), what they say, and what you do (the beat's own choices:
// in the world every option is a physical act, so each is a button; a call is made on the phone, which can decide).
import { useState } from 'react'
import type { BeatView } from '../../../../supabase/functions/level1-session/handlers'
import { Button, Dialogue, Panel, artifactOf, cyan, mono, npcOf, rowsOf, type DeviceApi } from './kit'

export default function WorldCardV2({ eventId, beat, heading, api, onClose }: { eventId: string; beat: BeatView; heading: string; api: DeviceApi; onClose: () => void }) {
  const a = artifactOf(beat)
  const npc = npcOf(beat)
  const [looked, setLooked] = useState<Record<string, true>>({})
  const decided = api.isDecided(eventId)
  const lookable = rowsOf(beat).filter((r) => !r.key.startsWith('verify.'))
  // A choice the conversation already offers as a reply is not offered twice (L1-RESET: no duplicate options).
  const spoken = new Set((beat.dialogue?.nodes ?? []).flatMap((n) => n.replies.map((r) => r.action).filter(Boolean)))
  const acts = beat.actions.filter((x) => !spoken.has(x.id))
  return (
    <Panel heading={heading} onClose={onClose} testId="world-card">
      {a.subject && <div style={{ fontSize: 18, fontWeight: 600 }}>{a.subject}</div>}
      {a.body && <p style={{ margin: 0, lineHeight: 1.6, color: '#cbd5e1' }}>{a.body}</p>}
      {npc.name && (
        <div style={{ lineHeight: 1.55 }}>
          <span style={{ fontFamily: mono, fontSize: 13, color: cyan }}>{npc.name}</span>
          {npc.jobTitle && <span style={{ color: '#9ca3af' }}> · {npc.jobTitle}</span>}
          {npc.appearance && <div style={{ color: '#cbd5e1' }}>{npc.appearance}</div>}
        </div>
      )}
      {lookable.length > 0 && (
        <div style={{ display: 'grid', gap: 6 }}>
          {lookable.map((r) => looked[r.key]
            ? <div key={r.key} style={{ padding: 10, borderRadius: 8, background: '#0b111c', lineHeight: 1.5 }}><span style={{ color: '#9ca3af' }}>{r.label}: </span>{r.value}</div>
            : <Button key={r.key} data-look={r.key} onClick={() => { setLooked((l) => ({ ...l, [r.key]: true })); api.inspect(eventId, r.key) }}>Look at the {(r.label ?? r.key).toLowerCase()}</Button>)}
        </div>
      )}
      {beat.dialogue && <Dialogue key={eventId + beat.dialogue.start} beat={beat} eventId={eventId} api={api} />}
      {!decided && acts.length > 0 && (
        <div style={{ display: 'grid', gap: 8 }}>
          <div style={{ fontFamily: mono, fontSize: 13, color: '#9ca3af' }}>WHAT DO YOU DO?</div>
          {acts.map((x) => (
            <Button key={x.id} primary data-control={`${x.control}:${x.arg}`} onClick={() => (x.control === 'phone.dial' ? api.dial(x.arg) : api.emit(eventId, x.control, x.arg))}>{x.label}</Button>
          ))}
        </div>
      )}
    </Panel>
  )
}
