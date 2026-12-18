// Task C4: Level 1 v2, from the server session (behind VITE_LEVEL1_V2). The scene, camera, HUD and look are v1's;
// what happens comes from the pack, in order. The current event's notification shows where it is happening (PC,
// phone, desk phone, by the lift, at the door); the device opens there and every button goes through the shared
// action model (src/pc/actions.ts): a bound control decides (sent to the server), anything else does what it does in
// real life. After a decision: a 2 s "Progress saved" toast (L1-RESET), and the next thing simply arrives. No score, grade or verdict until finish(); the end screen shows the server's outcome.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { matchAction, lastSevenDigits } from '@/pc/actions'
import { checkSurface } from '@/pc/checks'
import { PcDesktop } from '@/pc/Desktop'
import { useReadStore } from '@/pc/readStore'
import { useSimClock, useWorld } from '@/world/useWorld'
import { ATTACK_POINTS, PLACES, placeOf, type V2Place } from '../config/attacks'
import { eventIdOf, pcItemsFromPack } from '../config/pcTimeline'
import { useSessionStore } from '../session/sessionStore'
import type { Level1Api } from '../session/level1Api'
import { useCameraStore } from '../stores/cameraStore'
import { useAudioStore } from '../stores/audioStore'
import { CompletionScreen } from '../components/CompletionScreen'
import CenteredOverlay from '../components/ui/CenteredOverlay'
import DeskPhoneV2, { contactsFrom } from './DeskPhoneV2'
import PhoneV2 from './PhoneV2'
import WorldCardV2 from './WorldCardV2'
import { Button, Panel, body, cyan, display, mono, rowsOf, type DeviceApi, type DialResult, type EmitResult } from './kit'
import { useV2Scene } from './v2Scene'

export interface Level1V2Props {
  api: Level1Api
  started: boolean // the intro is over
  onDone: (destination: 'dashboard' | 'level-2') => Promise<boolean> | boolean
}

/** L1-RESET: after every decision a short toast, never a full "response recorded" screen. */
const SAVED_MS = 2000

export default function Level1V2({ api, started, onDone }: Level1V2Props) {
  const st = useSessionStore()
  const world = useWorld()
  const clock = useSimClock()
  const [device, setDevice] = useState<V2Place | null>(null)
  const [saved, setSaved] = useState(false)
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const flashSaved = useCallback(() => {
    setSaved(true)
    if (savedTimer.current) clearTimeout(savedTimer.current)
    savedTimer.current = setTimeout(() => setSaved(false), SAVED_MS)
  }, [])
  useEffect(() => () => { if (savedTimer.current) clearTimeout(savedTimer.current) }, [])
  const sent = useRef(new Set<string>()) // event#beat already decided here (a second click never sends a second decision)

  useEffect(() => { if (started && st.status === 'idle') { useReadStore.getState().reset(); void st.start(api) } }, [started, st, api])

  const events = useMemo(() => st.pack?.events ?? [], [st.pack])
  const cur = st.current()
  const curIdx = cur ? events.indexOf(cur) : events.length - 1
  const curBeat = cur ? st.beatOf(cur.eventId) : null
  const curPlace = curBeat ? placeOf(curBeat.host) : null

  // Each event is opened when it becomes current (slot F's beat is chosen by the server here).
  useEffect(() => { if (cur && st.status === 'playing') void st.open(cur.eventId) }, [cur, st])

  // All decided → the server scores the day (once the last "Progress saved" has shown).
  useEffect(() => { if (st.status === 'playing' && st.pack && !cur && !saved) void st.finish() }, [st, cur, saved])

  // The scene: hotspots (the current place glows; PC, phone and desk phone are always there), camera, device open.
  const openDevice = useCallback((p: V2Place) => { setDevice(p); useCameraStore.getState().focusOn(PLACES[p].camKey) }, [])
  const close = useCallback(() => { setDevice(null); useCameraStore.getState().restoreInitial() }, [])
  // Esc = back one level: a phone, desk phone or world card closes back to the office (the PC and the phone handle
  // their own inner levels first and call close when there is nothing left to go back from).
  useEffect(() => {
    if (!device || device === 'pc' || device === 'phone') return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); close() } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [device, close])
  useEffect(() => {
    const always: V2Place[] = ['pc', 'phone', 'deskPhone']
    const places = [...new Set([...(curPlace ? [curPlace] : []), ...always])]
    useV2Scene.getState().set({
      pins: st.status === 'playing' ? places.map((p) => ({ pointId: PLACES[p].pointId, state: p === curPlace ? 'current' as const : 'available' as const })) : [],
      deviceOpen: device !== null,
      onPin: (pointId) => { const p = places.find((x) => PLACES[x].pointId === pointId); if (p) openDevice(p) },
    })
  }, [curPlace, device, st.status, openDevice])
  useEffect(() => () => useV2Scene.getState().set({ pins: [], deviceOpen: false }), [])

  // A new thing happening somewhere: its sound (v1 cues).
  const cueKey = cur ? `${cur.eventId}:${curBeat?.host}` : ''
  useEffect(() => {
    if (!cueKey || !curPlace) return
    const point = ATTACK_POINTS.find((a) => a.id === PLACES[curPlace].pointId)
    if (point) useAudioStore.getState().playCue(point.id, point.audioCue)
  }, [cueKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── the shared action model, for the phone, desk phone and world ──
  const beatKey = (eventId: string) => `${eventId}#${st.beatsOf(eventId).length}`
  const decideOnce = (eventId: string, actionId: string) => {
    const k = beatKey(eventId)
    if (sent.current.has(k)) return false
    sent.current.add(k)
    void st.decide(eventId, actionId).then(flashSaved)
    return true
  }
  const deviceApi: DeviceApi = {
    emit(eventId, control, arg): EmitResult {
      const beat = st.beatOf(eventId)
      if (!beat || st.isDecided(eventId) || sent.current.has(beatKey(eventId))) return 'closed'
      const r = matchAction(beat, control, arg)
      if (r.check) return 'check'
      if (r.matched && r.actionId) return decideOnce(eventId, r.actionId) ? 'decided' : 'closed'
      return r.neutral ? 'neutral' : 'unbound'
    },
    decideAction(eventId, actionId) { if (!st.isDecided(eventId)) decideOnce(eventId, actionId) },
    inspect: (eventId, ...keys) => st.inspect(eventId, ...keys),
    isDecided: (eventId) => st.isDecided(eventId) || sent.current.has(beatKey(eventId)),
    dial(number): DialResult {
      if (cur && curBeat && !deviceApi.isDecided(cur.eventId)) {
        const r = matchAction(curBeat, 'phone.dial', number)
        if (r.matched && r.actionId) { decideOnce(cur.eventId, r.actionId); return { kind: 'decided' } }
      }
      const digits = lastSevenDigits(number)
      for (const e of events.slice(0, curIdx + 1)) {
        if (st.isDecided(e.eventId)) continue
        for (const row of rowsOf(st.beatOf(e.eventId))) {
          if (!row.key.startsWith('verify.') || checkSurface(row.label ?? '') !== 'phone') continue
          const n = /\d{3}-\d{4}/.exec(row.label ?? '')?.[0]
          if (digits && n && lastSevenDigits(n) === digits) {
            st.inspect(e.eventId, row.key)
            return { kind: 'answer', who: (row.label ?? '').split(',')[0].replace(/\s*\(you dial\)/i, ''), text: row.value ?? '' }
          }
        }
      }
      return { kind: 'noAnswer' }
    },
  }

  const arrived = events.slice(0, curIdx + 1)
  const pc = useMemo(() => pcItemsFromPack(events, curIdx, st.beatsOf, st.isDecided), [events, curIdx, st])

  if (st.status === 'finished' && st.outcome) {
    return <CompletionScreen outcome={st.outcome} onContinue={() => onDone('level-2')} onDashboard={() => { void onDone('dashboard') }} />
  }
  if (st.status === 'error') {
    return (
      <CenteredOverlay zIndex={320}>
        <Panel heading="Connection" testId="v2-error">
          <p style={{ margin: 0, lineHeight: 1.6 }}>We couldn't reach the server. What you have done so far is saved.</p>
          <div><Button primary onClick={() => void st.start(api)}>Try again</Button></div>
        </Panel>
      </CenteredOverlay>
    )
  }

  return (
    <>
      {/* The objective: a small box saying where something is happening now (the beat's own notification and the event's
          setting, from the server). No buttons: the glowing "?" in the office opens it. */}
      {cur && curBeat && curPlace && device !== curPlace && (
        <div data-testid="v2-notice" data-place={curPlace} role="status" style={{ position: 'fixed', ...(device ? { top: 12, left: '50%', transform: 'translateX(-50%)' } : { top: 72, right: 20 }), zIndex: device ? 180 : 150, width: 'min(340px, calc(100vw - 24px))', padding: '10px 14px', borderRadius: 10, background: 'rgba(6,10,18,.9)', border: '1px solid rgba(0,240,255,0.3)', color: '#e5e7eb', fontFamily: body, display: 'grid', gap: 4, boxShadow: '0 10px 30px rgba(0,0,0,.5)', pointerEvents: 'none' }}>
          <div style={{ fontFamily: mono, fontSize: 12, color: cyan, letterSpacing: '.08em' }}>{PLACES[curPlace].name.toUpperCase()}</div>
          {curBeat.notification && <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.4 }}>{curBeat.notification}</div>}
          {st.beatsOf(cur.eventId).length === 1 && cur.setting && <div style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.45 }}>{cur.setting}</div>}
        </div>
      )}

      {device === 'pc' && (
        <div data-testid="v2-pc" style={{ position: 'fixed', inset: 0, zIndex: 160, background: 'rgba(5,7,13,.92)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <div data-pc-frame style={{ width: 'min(1280px, calc(100vw - 16px))', height: 'min(800px, calc(100vh - 56px))', borderRadius: 10, overflow: 'hidden', border: '1px solid rgba(76,194,255,0.2)', boxShadow: '0 32px 80px rgba(0,0,0,0.85)' }}>
            <PcDesktop level={1} world={world} items={pc.items} decided={pc.decided} onExit={close}
              onInspect={(id, f) => st.inspect(eventIdOf(id), f)}
              onDecision={(d) => { const e = eventIdOf(d.eventId); if (!st.isDecided(e)) decideOnce(e, d.actionId) }} />
          </div>
          <button data-primary data-testid="leave-desk" onClick={close} style={{ background: 'none', border: '1px solid rgba(0,240,255,0.28)', borderRadius: 6, color: '#cbd5e1', cursor: 'pointer', padding: '6px 12px', fontFamily: mono, fontSize: 13 }}>Back to office</button>
        </div>
      )}
      {device === 'phone' && (
        <PhoneV2 api={deviceApi} clock={clock.time} onClose={close} current={curPlace === 'phone' ? cur!.eventId : null}
          threads={arrived.flatMap((e) => { const b = st.beatsOf(e.eventId).filter((x) => x.host === 'mobile.sms').pop(); return b ? [{ eventId: e.eventId, beat: b }] : [] })} />
      )}
      {device === 'deskPhone' && (
        <CenteredOverlay size="fit" zIndex={170}>
          <DeskPhoneV2 api={deviceApi} onClose={close} onUsePc={() => openDevice('pc')}
            call={curPlace === 'deskPhone' && cur && curBeat ? { eventId: cur.eventId, beat: curBeat } : null}
            contacts={contactsFrom(arrived.map((e) => st.beatOf(e.eventId)))} />
        </CenteredOverlay>
      )}
      {(device === 'usb' || device === 'door') && cur && curBeat && curPlace === device && (
        <CenteredOverlay size="fit" zIndex={170}>
          <WorldCardV2 key={beatKey(cur.eventId)} eventId={cur.eventId} beat={curBeat} heading={PLACES[device].name} api={deviceApi} onClose={close} />
        </CenteredOverlay>
      )}

      {saved && (
        <div data-testid="progress-saved" role="status" style={{ position: 'fixed', left: '50%', bottom: 28, transform: 'translateX(-50%)', zIndex: 400, padding: '10px 18px', borderRadius: 10, background: 'rgba(6,10,18,.94)', border: `1px solid ${cyan}66`, color: '#e5e7eb', fontFamily: mono, fontSize: 14, letterSpacing: '.06em', pointerEvents: 'none' }}>Progress saved</div>
      )}
      {st.status === 'finishing' && (
        <CenteredOverlay zIndex={320}><div style={{ fontFamily: display, color: cyan, letterSpacing: '.14em', padding: 32 }}>END OF DAY</div></CenteredOverlay>
      )}
    </>
  )
}
