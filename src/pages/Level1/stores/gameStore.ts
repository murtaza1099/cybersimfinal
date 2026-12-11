import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { ActiveLayer, FocusMode, GameEvent } from '../types'
import type { PcSubAttackResult } from '@/store/simulationStore'
import { ATTACK_POINTS } from '../config/attacks'
import { useAudioStore } from './audioStore'
import { usePcStore } from './pcStore'
import { useWorldStore } from '@/world/useWorld'
import { recordObjectiveOutcome } from './analytics'
import { useElapsedStore } from '../session/elapsed'

/** C5: every decision gets this one neutral click, right or wrong (no correct/wrong stings during play). */
const DECISION_SOUND = 'ui_click'

function sfx(name: string) {
  useAudioStore.getState().play(name)
}

// The real 3D hotspots in objective order — currently [1, 4, 5, 6, 7, 8].
// (PC attacks 2 & 3 were merged into the Main Workstation, point 1.)
const OBJECTIVE_IDS = ATTACK_POINTS.map(a => a.id)
const OBJECTIVE_COUNT = OBJECTIVE_IDS.length

function nextUnresolved(resolved: number[]): number {
  for (const id of OBJECTIVE_IDS) if (!resolved.includes(id)) return id
  return 99 // sentinel — no hotspot matches once everything is resolved
}

function resolvedObjectives(completed: number[], failed: number[]): number {
  return OBJECTIVE_IDS.filter(id => completed.includes(id) || failed.includes(id)).length
}

interface GameState {
  currentPointId: number
  completedPoints: number[]
  failedPoints: number[]
  score: number
  attempts: Record<number, number>
  eventLog: GameEvent[]
  activePoint: number | null
  focusMode: FocusMode
  activeLayer: ActiveLayer
  reviewMode: boolean
  subtitleText: string | null
  lockedToastVisible: boolean
  pcSubAttackResults: PcSubAttackResult[]
  /** v1 legitimate mails the player reported as phishing (for the end screen, C5). */
  pcLegitReported: string[]
  /** Auth user id that owns this persisted save. A different user on the same
   *  browser resets on first Level 1 entry so they never inherit a prior play. */
  ownerUserId: string | null
  /** Objective point ids whose prop has already buzzed this play. Lives in the
   *  store (not a component ref) so it survives prop remounts; NOT persisted. */
  buzzedPointIds: number[]
}

interface GameActions {
  startPoint: (id: number) => void
  enterBriefing: () => void
  enterContext: () => void
  beginScenario: () => void
  completePoint: (id: number, scoreDelta: number) => void
  failAttempt: (id: number, reason: string) => void
  openOS: (kind: 'windows' | 'android') => void
  closeOS: () => void
  exitToScene: () => void
  setSubtitle: (text: string, durationMs: number) => void
  setPcSubAttackResults: (results: PcSubAttackResult[]) => void
  setPcLegitReported: (keys: string[]) => void
  reconcileObjective: () => void
  /** Reset the save iff a different user owns it (owner-aware, login-independent). */
  ensureOwner: (userId: string | null) => void
  /** Latch an objective's prop as buzzed for this play (idempotent). */
  markBuzzed: (id: number) => void
  logEvent: (partial: Omit<GameEvent, 'id' | 'ts'>) => void
  resetGame: () => void
}

export const useGameStore = create<GameState & GameActions>()(
  persist(
    (set, get) => ({
      currentPointId: 1,
      completedPoints: [],
      failedPoints: [],
      score: 0,
      attempts: {},
      eventLog: [],
      activePoint: null,
      focusMode: 'free' as FocusMode,
      activeLayer: 'scene' as ActiveLayer,
      reviewMode: false,
      subtitleText: null,
      lockedToastVisible: false,
      pcSubAttackResults: [],
      pcLegitReported: [],
      ownerUserId: null,
      buzzedPointIds: [],

      startPoint(id) {
        const { currentPointId, completedPoints, failedPoints } = get()
        const isReview = completedPoints.includes(id) || failedPoints.includes(id)
        // Strict sequential: only the current objective opens; finish it to unlock the next.
        const unlocked = isReview || id === currentPointId
        if (!unlocked) {
          get().logEvent({ type: 'locked_attempt', pointId: id })
          // Softer cue — ARIA delivers the guidance now, so no harsh glitch.
          sfx('ui_hover')
          set({ lockedToastVisible: true })
          setTimeout(() => set({ lockedToastVisible: false }), 2500)
          return
        }
        set({ activePoint: id, focusMode: 'point', activeLayer: 'briefing', reviewMode: isReview })
        get().logEvent({ type: isReview ? 'attack_review_started' : 'attack_started', pointId: id })
        sfx('ui_click')
      },

      enterBriefing() {
        const { activePoint } = get()
        if (activePoint === null) return
        set({ activeLayer: 'briefing', focusMode: 'point' })
        get().logEvent({ type: 'briefing_opened', pointId: activePoint })
        sfx('ui_click')
      },

      enterContext() {
        const { activePoint } = get()
        if (activePoint === null) return
        // Intermediate scenario-context card between the briefing and the OS/scene.
        set({ activeLayer: 'context', focusMode: 'point' })
        get().logEvent({ type: 'context_opened', pointId: activePoint })
        sfx('ui_click')
      },

      beginScenario() {
        const { activePoint } = get()
        if (activePoint === null) return
        set({ activeLayer: 'scenario' })
        get().logEvent({ type: 'scenario_opened', pointId: activePoint })
        sfx('ui_click')
      },

      completePoint(id, scoreDelta) {
        const { completedPoints, failedPoints, score, reviewMode } = get()
        if (reviewMode || completedPoints.includes(id) || failedPoints.includes(id)) {
          set({ activePoint: null, focusMode: 'free', activeLayer: 'scene', reviewMode: false })
          get().logEvent({ type: 'attack_review_completed', pointId: id })
          useAudioStore.getState().stopAllScenarioAudio()
          return
        }
        const next = [...completedPoints, id]
        const resolved = [...new Set([...next, ...failedPoints])]
        set({
          completedPoints: next,
          score: score + scoreDelta,
          activeLayer: 'feedback',
          reviewMode: false,
          currentPointId: nextUnresolved(resolved),
        })
        get().logEvent({ type: 'attack_completed', pointId: id, payload: { scoreDelta } })
        recordObjectiveOutcome({ pointId: id, outcome: 'completed', scoreDelta })
        sfx(DECISION_SOUND) // C5: the same sound whatever was chosen; no verdict during play
        useAudioStore.getState().stopAllScenarioAudio()
      },

      failAttempt(id, reason) {
        const { score, attempts, completedPoints, failedPoints, reviewMode } = get()
        if (reviewMode || completedPoints.includes(id) || failedPoints.includes(id)) {
          get().logEvent({ type: 'review_wrong_choice', pointId: id, payload: { reason } })
          sfx(DECISION_SOUND)
          return
        }
        const newCount = (attempts[id] ?? 0) + 1
        const failed = [...failedPoints, id]
        const resolved = [...new Set([...completedPoints, ...failed])]
        set({
          score: Math.max(0, score - 10),
          attempts: { ...attempts, [id]: newCount },
          failedPoints: failed,
          activeLayer: 'feedback',
          currentPointId: nextUnresolved(resolved),
        })
        get().logEvent({ type: 'attack_failed', pointId: id, payload: { reason, attemptNumber: newCount } })
        recordObjectiveOutcome({ pointId: id, outcome: 'failed', scoreDelta: -10, reason })
        sfx(DECISION_SOUND)
        useAudioStore.getState().stopAllScenarioAudio()
      },

      openOS(kind) {
        set({ focusMode: kind, activeLayer: 'scenario' })
        get().logEvent({ type: 'os_opened', payload: { kind } })
      },

      closeOS() {
        const { activePoint } = get()
        set({ focusMode: activePoint !== null ? 'point' : 'free', activeLayer: activePoint !== null ? 'briefing' : 'scene' })
        get().logEvent({ type: 'os_closed' })
        useAudioStore.getState().stopAllScenarioAudio()
      },

      exitToScene() {
        const { completedPoints, failedPoints } = get()
        const resolvedCount = resolvedObjectives(completedPoints, failedPoints)
        set({ activePoint: null, focusMode: 'free', activeLayer: resolvedCount >= OBJECTIVE_COUNT ? 'complete' : 'scene', reviewMode: false })
        useAudioStore.getState().stopAllScenarioAudio()
      },

      setSubtitle(text, durationMs) {
        set({ subtitleText: text })
        setTimeout(() => set({ subtitleText: null }), durationMs)
      },

      setPcSubAttackResults(results) {
        set({ pcSubAttackResults: results })
      },

      setPcLegitReported(keys) {
        set({ pcLegitReported: keys })
      },

      // Safe runtime heal (called once on mount): if a stale save left
      // currentPointId on an objective that no longer has a hotspot, snap it back
      // to the first unresolved objective so the right marker is clickable.
      reconcileObjective() {
        const { currentPointId, completedPoints, failedPoints } = get()
        const completed = Array.isArray(completedPoints) ? completedPoints : []
        const failed = Array.isArray(failedPoints) ? failedPoints : []
        if (!OBJECTIVE_IDS.includes(currentPointId)) {
          set({ currentPointId: nextUnresolved([...completed, ...failed]) })
        }
      },

      ensureOwner(userId) {
        if (!userId) return
        if (get().ownerUserId === userId) return
        // Different (or first-time) user on this browser — never inherit the
        // previous player's save. Clean start, then claim ownership.
        get().resetGame()
        set({ ownerUserId: userId })
      },

      markBuzzed(id) {
        if (get().buzzedPointIds.includes(id)) return
        set((s) => ({ buzzedPointIds: [...s.buzzedPointIds, id] }))
      },

      logEvent(partial) {
        const event: GameEvent = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          ts: Date.now(),
          ...partial,
        }
        set(s => ({ eventLog: [...s.eventLog.slice(-99), event] }))
      },

      resetGame() {
        try { localStorage.removeItem('cybersim-level1') } catch {
          // Local storage may be unavailable in private or embedded contexts.
        }
        set({
          currentPointId: 1,
          completedPoints: [],
          failedPoints: [],
          score: 0,
          attempts: {},
          eventLog: [],
          activePoint: null,
          focusMode: 'free',
          activeLayer: 'scene',
          reviewMode: false,
          subtitleText: null,
          lockedToastVisible: false,
          pcSubAttackResults: [],
          pcLegitReported: [],
          // Re-arm one buzz per objective for a genuinely new play. ownerUserId is
          // intentionally left intact (it's ownership, not per-play progress).
          buzzedPointIds: [],
        })
        // A new play re-arms every objective cue and ends any PC session left open (Task C1).
        useAudioStore.getState().resetCues()
        usePcStore.getState().resetSession()
        useWorldStore.getState().reset() // the sim clock starts again at 09:00
        useElapsedStore.getState().reset() // and the elapsed timer at 00:00 (C5)
      },
    }),
    {
      name: 'cybersim-level1',
      partialize: (s) => ({
        currentPointId: s.currentPointId,
        completedPoints: s.completedPoints,
        failedPoints: s.failedPoints,
        score: s.score,
        attempts: s.attempts,
        eventLog: s.eventLog.slice(-50),
        pcSubAttackResults: s.pcSubAttackResults,
        pcLegitReported: s.pcLegitReported,
        ownerUserId: s.ownerUserId,
      }),
    }
  )
)
