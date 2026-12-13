// Task C4: Level 1 v2 state, from the server session. No score, points or grade here (CLAUDE.md: the browser never
// decides a grade or a score); the end screen shows what finish() returns. Events play in pack order: the current one
// is the first not yet decided. A chain's next beat replaces the event's beat (it can move to another device).
import { create } from 'zustand'
import type { BeatView, EventView, Level1Pack } from '../../../../supabase/functions/level1-session/handlers'
import type { Level1Api } from './level1Api'
import type { Level1Outcome } from './outcome'

type Status = 'idle' | 'starting' | 'playing' | 'finishing' | 'finished' | 'error'
interface Saved { decided: string[]; beats: Record<string, BeatView>; opened: string[]; history: Record<string, BeatView[]> }

interface SessionState {
  status: Status
  error: string | null
  sessionId: string | null
  pack: Level1Pack | null
  /** Beats the server sent after start (deferred slot F from open, chain beats from decide). */
  beats: Record<string, BeatView>
  /** Earlier beats of a chain, oldest first (the PC keeps showing them, decided). */
  history: Record<string, BeatView[]>
  opened: string[]
  decided: string[]
  /** What the player looked at, per event (inspect fields and verify.N keys); sent with the decision. */
  tells: Record<string, string[]>
  outcome: Level1Outcome | null
  start(api: Level1Api): Promise<void>
  open(eventId: string): Promise<void>
  inspect(eventId: string, ...keys: string[]): void
  decide(eventId: string, actionId: string, tells?: string[]): Promise<void>
  finish(): Promise<void>
  beatOf(eventId: string): BeatView | null
  /** Every beat of the event seen so far: history, then the current one. */
  beatsOf(eventId: string): BeatView[]
  isDecided(eventId: string): boolean
  current(): EventView | null
  reset(): void
}

let api: Level1Api | null = null
const inflight = new Map<string, Promise<void>>()
const saveKey = (id: string) => `cybersim.level1v2.${id}`
const load = (id: string): Saved | null => { try { return JSON.parse(sessionStorage.getItem(saveKey(id)) ?? 'null') } catch { return null } }

const initial = { status: 'idle' as Status, error: null, sessionId: null, pack: null, beats: {}, history: {}, opened: [], decided: [], tells: {}, outcome: null }

export const useSessionStore = create<SessionState>()((set, get) => {
  const save = () => {
    const { sessionId, decided, beats, opened, history } = get()
    if (sessionId) try { sessionStorage.setItem(saveKey(sessionId), JSON.stringify({ decided, beats, opened, history } satisfies Saved)) } catch { /* private mode */ }
  }
  const fail = (e: unknown) => set({ status: 'error', error: e instanceof Error ? e.message : String(e) })
  return {
    ...initial,
    async start(a) {
      api = a
      set({ ...initial, status: 'starting' })
      try {
        const { sessionId, pack } = await a.start()
        const saved = load(sessionId) // resume after a reload: start answers the open session
        set({ status: 'playing', sessionId, pack, beats: saved?.beats ?? {}, history: saved?.history ?? {}, decided: saved?.decided ?? [], opened: saved?.opened ?? [] })
      } catch (e) { fail(e) }
    },
    async open(eventId) {
      const { sessionId, opened } = get()
      if (!api || !sessionId || opened.includes(eventId)) return
      const key = `open:${eventId}`
      if (!inflight.has(key)) inflight.set(key, (async () => {
        try {
          const r = await api!.open(sessionId, eventId)
          set((s) => ({ opened: [...s.opened, eventId], beats: r.beat ? { ...s.beats, [eventId]: r.beat } : s.beats }))
          save()
        } catch (e) { fail(e) } finally { inflight.delete(key) }
      })())
      return inflight.get(key)
    },
    inspect(eventId, ...keys) {
      set((s) => {
        const had = s.tells[eventId] ?? []
        const add = keys.filter((k) => k && !had.includes(k))
        return add.length ? { tells: { ...s.tells, [eventId]: [...had, ...add] } } : s
      })
    },
    async decide(eventId, actionId, tells) {
      const { sessionId } = get()
      if (!api || !sessionId || get().isDecided(eventId)) return
      // One decision per beat: a second click while the first is on its way joins it (never a second request).
      const key = `decide:${eventId}`
      if (!inflight.has(key)) inflight.set(key, (async () => {
        const all = [...new Set([...(get().tells[eventId] ?? []), ...(tells ?? [])])]
        try {
          const r = await api!.decide(sessionId, eventId, actionId, all)
          set((s) => (r.nextBeat
            ? { beats: { ...s.beats, [eventId]: r.nextBeat }, history: { ...s.history, [eventId]: [...(s.history[eventId] ?? []), ...(s.beatOf(eventId) ? [s.beatOf(eventId)!] : [])] }, tells: { ...s.tells, [eventId]: [] } }
            : { decided: [...s.decided, eventId] }))
          save()
        } catch (e) { fail(e) } finally { inflight.delete(key) }
      })())
      return inflight.get(key)
    },
    async finish() {
      const { sessionId, status } = get()
      if (!api || !sessionId || status === 'finishing' || status === 'finished') return
      set({ status: 'finishing' })
      try {
        const outcome = await api.finish(sessionId)
        try { sessionStorage.removeItem(saveKey(sessionId)) } catch { /* ignore */ }
        set({ status: 'finished', outcome })
      } catch (e) { fail(e) }
    },
    beatOf(eventId) {
      const { beats, pack } = get()
      return beats[eventId] ?? pack?.events.find((e) => e.eventId === eventId)?.beat ?? null
    },
    beatsOf(eventId) {
      const b = get().beatOf(eventId)
      return [...(get().history[eventId] ?? []), ...(b ? [b] : [])]
    },
    isDecided: (eventId) => get().decided.includes(eventId),
    current() {
      const { pack, decided } = get()
      return pack?.events.find((e) => !decided.includes(e.eventId)) ?? null
    },
    reset() { api = null; inflight.clear(); set({ ...initial }) },
  }
})
