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
import ObjectiveStack, { LEAVE_MS, type StackItem } from './ObjectiveStack'
import { Button, Panel, body, cyan, display, mono, rowsOf, type DeviceApi, type DialResult, type EmitResult } from './kit'
import { useV2Scene } from './v2Scene'

export interface Level1V2Props {
  api: Level1Api
  started: boolean // the intro is over
  onDone: (destination: 'dashboard' | 'level-2') => Promise<boolean> | boolean
}

// The screen comes up out of the zoom: a short fade and grow, never a jump cut.
if (typeof document !== 'undefined' && !document.getElementById('v2-open-kf')) {
  const el = document.createElement('style')
  el.id = 'v2-open-kf'
  el.textContent = '@keyframes v2DeviceIn { from { opacity: 0; transform: scale(.94) } to { opacity: 1; transform: none } } .v2-device-in { animation: v2DeviceIn 280ms ease-out both }'
  document.head.appendChild(el)
}

/** L1-RESET: after every decision a short toast, never a full "response recorded" screen. */
const SAVED_MS = 2000
/** The next attack arrives this long after the last one was answered (one buzz/ring/knock as it arrives). */
export const ARRIVE_MS = 3000
/** Upper bound for the camera's zoom before a device opens (the dolly usually settles sooner). */
const ZOOM_MAX_MS = 1400
/** After the last answer at a place with nothing more to show, this long before the camera goes back. */
const BACK_MS = 900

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
  const next = st.current()
  // The next attack waits ARRIVE_MS after the last was answered; until then nothing new shows or sounds.
  // A chain's later beat (same event) is not a new attack and follows at once.
  const [arrivedId, setArrivedId] = useState<string | null>(null)
  const firstArrival = useRef(true)
  useEffect(() => {
    if (!next || st.status !== 'playing' || arrivedId === next.eventId) return
    const t = setTimeout(() => {
      firstArrival.current = false
      setArrivedId(next.eventId)
      useAudioStore.getState().play('ui_hover') // L1-UX: a soft chime as something new arrives (its own cue follows)
    }, firstArrival.current ? 0 : ARRIVE_MS)
    return () => clearTimeout(t)
  }, [next, st.status, arrivedId])
  const cur = next && next.eventId === arrivedId ? next : null
  const curIdx = cur ? events.indexOf(cur) : next ? events.indexOf(next) - 1 : events.length - 1
  const curBeat = cur ? st.beatOf(cur.eventId) : null
  const curPlace = curBeat ? placeOf(curBeat.host) : null

  // L1-UX: the objective stack. An item is the event's first beat (where, what) and its setting; done = answered.
  const itemOf = useCallback((eventId: string): StackItem => {
    const first = st.beatsOf(eventId)[0] ?? st.beatOf(eventId)
    const place = first ? placeOf(first.host) : null
    return { id: eventId, place: place ? PLACES[place].name : 'Today', title: first?.notification ?? undefined, detail: events.find((e) => e.eventId === eventId)?.setting ?? undefined }
  }, [st, events])
  // The item just answered shows struck through for LEAVE_MS. Only a new answer or unmounting cancels its timer (an
  // effect cleanup would cancel it on any re-render and leave the card stuck).
  const [leaving, setLeaving] = useState<StackItem | null>(null)
  const decidedCount = useRef(st.decided.length)
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const nDecided = st.decided.length
  useEffect(() => {
    const prev = decidedCount.current
    decidedCount.current = nDecided
    if (nDecided !== prev + 1) return // a resumed session jumps from 0 to n: no animation
    setLeaving(itemOf(useSessionStore.getState().decided[nDecided - 1]))
    if (leaveTimer.current) clearTimeout(leaveTimer.current)
    leaveTimer.current = setTimeout(() => setLeaving(null), LEAVE_MS)
  }, [nDecided]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (leaveTimer.current) clearTimeout(leaveTimer.current) }, [])
  const doneItems = st.decided.filter((id) => id !== leaving?.id).map(itemOf)

  // Each event is opened when it arrives (slot F's beat is chosen by the server here).
  useEffect(() => { if (cur && st.status === 'playing') void st.open(cur.eventId) }, [cur, st])

  // All decided → the server scores the day (once the last "Progress saved" has shown).
  useEffect(() => { if (st.status === 'playing' && st.pack && !next && !saved) void st.finish() }, [st, next, saved])
  // The day is over: put the device away, so "End of day" and the results show over the office.
  useEffect(() => { if (st.status === 'finishing' || st.status === 'finished') { zoomRun.current++; setZooming(null); setDevice(null) } }, [st.status])

  // The scene: hotspots (the current place glows; PC, phone and desk phone are always there), camera, device open.
  // Zoom first, then the screen: the camera dollies to the place, and the device opens once it is there.
  const [zooming, setZooming] = useState<V2Place | null>(null)
  const zoomRun = useRef(0)
  const openDevice = useCallback((p: V2Place) => {
    const run = ++zoomRun.current
    setZooming(p)
    void useCameraStore.getState().focusOn(PLACES[p].camKey, ZOOM_MAX_MS).then(() => {
      if (zoomRun.current !== run) return
      setZooming(null)
      setDevice(p)
    })
  }, [])
  const close = useCallback(() => { zoomRun.current++; setZooming(null); setDevice(null); useCameraStore.getState().restoreInitial() }, [])
  // After answering at the USB stick or the door: a chain that moves to the PC (the stick was plugged in) goes to
  // the PC, where the drive is now; otherwise, with nothing left to show there, back to the office (never a zoomed
  // camera with no card and blocked markers).
  useEffect(() => {
    if (device !== 'usb' && device !== 'door') return
    if (cur && curPlace === device) return
    if (cur && curPlace === 'pc' && st.beatsOf(cur.eventId).length > 1) { openDevice('pc'); return }
    const t = setTimeout(close, BACK_MS)
    return () => clearTimeout(t)
  }, [device, curPlace, cur, st, openDevice, close])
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
      pins: st.status === 'playing' ? places.map((p) => ({ pointId: PLACES[p].pointId, state: p === curPlace ? 'current' as const : 'available' as const, label: PLACES[p].name, arrival: p === curPlace && cur ? `${cur.eventId}:${st.beatsOf(cur.eventId).length}` : undefined })) : [],
      deviceOpen: device !== null || zooming !== null,
      onPin: (pointId) => { const p = places.find((x) => PLACES[x].pointId === pointId); if (p) openDevice(p) },
    })
  }, [curPlace, cur, device, zooming, st, st.status, openDevice])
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
      {/* The objective (L1-UX): in the office, the stack on the right under the HUD (done items struck through, the
          current item's card). With a device open, the current item, if it is somewhere else, shows at the top centre.
          No buttons: the glowing "?" in the office opens it. */}
      {!device && !zooming && st.status === 'playing' && (
        <ObjectiveStack done={doneItems} leaving={leaving}
          current={cur && curBeat && curPlace ? { id: `${cur.eventId}:${st.beatsOf(cur.eventId).length}`, place: PLACES[curPlace].name, title: curBeat.notification ?? undefined, detail: st.beatsOf(cur.eventId).length === 1 ? cur.setting ?? undefined : undefined } : null} />
      )}
      {device && cur && curBeat && curPlace && device !== curPlace && (
        <div data-testid="v2-notice" data-place={curPlace} role="status" style={{ position: 'fixed', top: 12, left: '50%', transform: 'translateX(-50%)', zIndex: 180, width: 'min(360px, calc(100vw - 24px))', boxSizing: 'border-box', padding: '8px 12px', borderRadius: 10, background: 'rgba(6,10,18,.92)', border: '1px solid rgba(0,240,255,0.3)', color: '#e5e7eb', fontFamily: body, display: 'grid', gap: 3, boxShadow: '0 10px 30px rgba(0,0,0,.5)', pointerEvents: 'none' }}>
          <div style={{ fontFamily: mono, fontSize: 13, color: cyan, letterSpacing: '.08em' }}>{PLACES[curPlace].name.toUpperCase()}</div>
          {curBeat.notification && <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.35 }}>{curBeat.notification}</div>}
        </div>
      )}

      {device === 'pc' && (
        <div data-testid="v2-pc" style={{ position: 'fixed', inset: 0, zIndex: 160, background: 'rgba(5,7,13,.92)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <div data-pc-frame className="v2-device-in" style={{ width: 'min(1280px, calc(100vw - 16px))', height: 'min(800px, calc(100vh - 56px))', borderRadius: 10, overflow: 'hidden', border: '1px solid rgba(76,194,255,0.2)', boxShadow: '0 32px 80px rgba(0,0,0,0.85)' }}>
            <PcDesktop level={1} world={world} items={pc.items} decided={pc.decided} onExit={close} autoplay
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
          <div className="v2-device-in"><DeskPhoneV2 api={deviceApi} onClose={close} onUsePc={() => openDevice('pc')}
            call={curPlace === 'deskPhone' && cur && curBeat ? { eventId: cur.eventId, beat: curBeat } : null}
            contacts={contactsFrom(arrived.map((e) => st.beatOf(e.eventId)))} /></div>
        </CenteredOverlay>
      )}
      {(device === 'usb' || device === 'door') && cur && curBeat && curPlace === device && (
        <CenteredOverlay size="fit" zIndex={170}>
          <div className="v2-device-in"><WorldCardV2 key={beatKey(cur.eventId)} eventId={cur.eventId} beat={curBeat} heading={PLACES[device].name} api={deviceApi} onClose={close} /></div>
        </CenteredOverlay>
      )}

      {saved && (
        <div data-testid="progress-saved" role="status" style={{ position: 'fixed', left: '50%', bottom: 20, transform: 'translateX(-50%)', zIndex: 400, padding: '5px 12px', borderRadius: 8, background: 'rgba(6,10,18,.9)', border: `1px solid ${cyan}44`, color: '#cbd5e1', fontFamily: mono, fontSize: 13, letterSpacing: '.05em', pointerEvents: 'none', whiteSpace: 'nowrap' }}>Progress saved</div>
      )}
      {st.status === 'finishing' && (
        <CenteredOverlay zIndex={320}><div style={{ fontFamily: display, color: cyan, letterSpacing: '.14em', padding: 32 }}>END OF DAY</div></CenteredOverlay>
      )}
    </>
  )
}
