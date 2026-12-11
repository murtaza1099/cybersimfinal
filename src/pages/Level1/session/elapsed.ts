import { useEffect, useState } from 'react'
// Task C5: the elapsed timer shown during play (mm:ss). Display only: grading uses server timestamps.
// It counts while the player is playing and the tab is visible, is folded into `accumulatedMs` every second (persisted),
// so a refresh resumes where it was. `anchor` names the play (the server session's started_at in v2, "v1" in v1);
// a new anchor starts again, seeded from the server started_at when this browser has no record of that session.
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface ElapsedState {
  anchor: string | null
  accumulatedMs: number
  runningSince: number | null
  begin: (anchor: string, seedMs: number) => void
  run: (now: number) => void
  pause: (now: number) => void
  checkpoint: (now: number) => void
  reset: () => void
}

export const elapsedMsAt = (s: Pick<ElapsedState, 'accumulatedMs' | 'runningSince'>, now: number) =>
  s.accumulatedMs + (s.runningSince !== null ? Math.max(0, now - s.runningSince) : 0)

export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export const useElapsedStore = create<ElapsedState>()(
  persist(
    (set, get) => ({
      anchor: null,
      accumulatedMs: 0,
      runningSince: null,
      begin(anchor, seedMs) {
        if (get().anchor === anchor) return
        set({ anchor, accumulatedMs: Math.max(0, seedMs), runningSince: null })
      },
      run(now) {
        if (get().runningSince === null) set({ runningSince: now })
      },
      pause(now) {
        const s = get()
        if (s.runningSince === null) return
        set({ accumulatedMs: elapsedMsAt(s, now), runningSince: null })
      },
      checkpoint(now) {
        const s = get()
        if (s.runningSince === null) return
        set({ accumulatedMs: elapsedMsAt(s, now), runningSince: now })
      },
      reset() {
        set({ anchor: null, accumulatedMs: 0, runningSince: null })
      },
    }),
    { name: 'cybersim-level1-elapsed', partialize: (s) => ({ anchor: s.anchor, accumulatedMs: s.accumulatedMs }) },
  ),
)

/** Runs the timer while `running` and the tab is visible; returns the elapsed ms, refreshed every second. */
export function useElapsed(anchor: string, running: boolean, startedAt?: string): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const seed = startedAt ? Math.max(0, Date.now() - Date.parse(startedAt)) : 0
    useElapsedStore.getState().begin(anchor, Number.isFinite(seed) ? seed : 0)
    setNow(Date.now())
  }, [anchor, startedAt])
  useEffect(() => {
    const store = useElapsedStore.getState
    const sync = () => {
      const t = Date.now()
      if (running && document.visibilityState !== 'hidden') store().run(t)
      else store().pause(t)
      setNow(t)
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    const id = setInterval(() => { const t = Date.now(); store().checkpoint(t); setNow(t) }, 1000)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', sync)
      store().pause(Date.now())
    }
  }, [running, anchor])
  const s = useElapsedStore()
  return elapsedMsAt(s, now)
}
