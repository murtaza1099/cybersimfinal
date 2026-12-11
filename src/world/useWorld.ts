// Task C2: one world and one simulated clock for Level 1 (WORLD_BIBLE "Time rules").
// The world comes from the server (level1-session/world); the browser never builds it. Offline, Level 1 v1 falls back
// to the signed-in names and the same 09:00 Monday rule. Device time is never shown: every clock on screen
// (HUD, taskbar, phone, logs) reads simNow().
import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { WorldView } from '../../supabase/functions/level1-session/handlers'
import { level1SimStart } from '../../supabase/functions/_shared/world'

export type { WorldView }

const DEFAULT_TIME_ZONE = 'Asia/Karachi'
const DAY_START_MIN = 9 * 60

/** Test fixture: Acme Test, Karachi, sim start Monday 7 Dec 2026 09:00 (= 04:00Z). */
export const FIXTURE_WORLD: WorldView = {
  org: { name: 'Acme Test', domain: 'acme.example', officeCity: 'Head office', timeZone: DEFAULT_TIME_ZONE, emailSuite: 'microsoft', chatApp: 'Teams' },
  player: { firstName: 'Sara', displayName: 'Sara Khan', department: 'Finance' },
  clock: { simStart: '2026-12-07T04:00:00.000Z', timeZone: DEFAULT_TIME_ZONE, localTime: '09:00', weekday: 'Monday', date: '7 December 2026' },
}

/** Running clock: sim time = anchorSim + (device now − anchorReal). Device time only measures elapsed time. */
interface Clock { anchorReal: number; anchorSim: number }

type Invoke = (name: string, options: { method: 'POST'; body: Record<string, never> }) => Promise<{ data: unknown; error: unknown }>

interface WorldStore {
  world: WorldView | null
  clock: Clock | null
  load: (invoke: Invoke, local: { orgName: string; userName: string }) => Promise<void>
  /** Starts the clock at the sim start; keeps a clock that is already running (resume after reload). */
  startClock: () => void
  /** Moves the clock forward to hh:mm on the sim day (an objective's time); never backwards. */
  advanceTo: (hhmm: string) => void
  simNow: (deviceMs?: number) => number
  timeAt: (deviceMs: number) => string
  reset: () => void
}

const fmt = (tz: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, ...opts })
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function greetingFor(hour: number): string {
  return hour >= 17 ? 'Good evening' : hour >= 12 ? 'Good afternoon' : 'Good morning'
}

function fallbackWorld(local: { orgName: string; userName: string }): WorldView {
  const simStart = level1SimStart(DEFAULT_TIME_ZONE, new Date())
  const name = local.userName.trim()
  const first = name.split(/\s+/)[0] ?? ''
  return {
    org: { name: local.orgName.trim() || 'Your organisation', domain: '', officeCity: 'Head office', timeZone: DEFAULT_TIME_ZONE, emailSuite: 'microsoft', chatApp: 'Teams' },
    player: { firstName: first ? capital(first.toLowerCase()) : 'there', displayName: name || 'Employee', department: '' },
    clock: {
      simStart: simStart.toISOString(), timeZone: DEFAULT_TIME_ZONE,
      localTime: fmt(DEFAULT_TIME_ZONE, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(simStart),
      weekday: fmt(DEFAULT_TIME_ZONE, { weekday: 'long' }).format(simStart),
      date: fmt(DEFAULT_TIME_ZONE, { day: 'numeric', month: 'long', year: 'numeric' }).format(simStart),
    },
  }
}

const isWorld = (v: unknown): v is WorldView => {
  const w = v as WorldView | null
  return !!w && typeof w.org?.name === 'string' && typeof w.player?.firstName === 'string' && typeof w.clock?.simStart === 'string'
}

export const useWorldStore = create<WorldStore>()(
  persist(
    (set, get) => ({
      world: null,
      clock: null,
      async load(invoke, local) {
        try {
          const { data, error } = await invoke('level1-session/world', { method: 'POST', body: {} })
          if (!error && isWorld(data)) { set({ world: data }); return }
        } catch { /* offline: fall back below */ }
        if (!get().world) set({ world: fallbackWorld(local) })
      },
      startClock() {
        if (get().clock) return
        const start = Date.parse((get().world ?? fallbackWorld({ orgName: '', userName: '' })).clock.simStart)
        set({ clock: { anchorReal: Date.now(), anchorSim: start } })
      },
      advanceTo(hhmm) {
        const w = get().world
        const c = get().clock
        if (!w || !c) return
        const [h, m] = hhmm.split(':').map(Number)
        if (!Number.isFinite(h) || !Number.isFinite(m)) return
        const target = Date.parse(w.clock.simStart) + (h * 60 + m - DAY_START_MIN) * 60_000
        if (target > get().simNow()) set({ clock: { anchorReal: Date.now(), anchorSim: target } })
      },
      simNow(deviceMs = Date.now()) {
        const c = get().clock
        const start = Date.parse(get().world?.clock.simStart ?? FIXTURE_WORLD.clock.simStart)
        return c ? c.anchorSim + Math.max(0, deviceMs - c.anchorReal) : start
      },
      timeAt(deviceMs) {
        const tz = get().world?.clock.timeZone ?? DEFAULT_TIME_ZONE
        return fmt(tz, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(get().simNow(deviceMs))
      },
      reset() { set({ clock: null }) },
    }),
    { name: 'cybersim-level1-clock', partialize: (s) => ({ clock: s.clock }) },
  ),
)

/** The org's own domain for mail and the intranet; a harmless .example one when the world has none. */
export function orgDomainOf(w: WorldView): string {
  return w.org.domain || `${w.org.name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24) || 'company'}.example`
}

/** The world for UI chrome; the fixture only until load() has answered. */
export function useWorld(): WorldView {
  return useWorldStore((s) => s.world) ?? FIXTURE_WORLD
}

export interface SimClockView { time: string; weekday: string; date: string; dateShort: string; hour: number; greeting: string }

/** The sim clock for display, re-rendered every second. */
export function useSimClock(): SimClockView {
  const tz = useWorldStore((s) => s.world?.clock.timeZone) ?? DEFAULT_TIME_ZONE
  useWorldStore((s) => s.clock) // re-render on start/advance
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [])
  const now = useWorldStore.getState().simNow()
  const time = fmt(tz, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now)
  const hour = Number(time.slice(0, 2))
  return {
    time, hour, greeting: greetingFor(hour),
    weekday: fmt(tz, { weekday: 'long' }).format(now),
    date: fmt(tz, { day: 'numeric', month: 'long', year: 'numeric' }).format(now),
    dateShort: fmt(tz, { day: '2-digit', month: '2-digit', year: 'numeric' }).format(now),
  }
}

/** Task C3: the "External sender" banner follows the sender's domain only (attacks and legitimate mail alike). */
export function isExternalSender(from: string | undefined, orgDomain: string): boolean {
  const m = /<([^>]+)>\s*$/.exec(from ?? '')
  const domain = (m ? m[1] : from ?? '').split('@')[1]?.trim().toLowerCase() ?? ''
  return domain !== '' && domain !== orgDomain.trim().toLowerCase()
}
