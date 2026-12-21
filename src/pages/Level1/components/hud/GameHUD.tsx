import { useGameStore } from '../../stores/gameStore'
import { ATTACK_POINTS } from '../../config/attacks'
import { colors, fonts } from '../../styles/theme'
import { useEffect } from 'react'
import { useSimClock, useWorldStore } from '@/world/useWorld'
import { formatElapsed, useElapsed } from '../../session/elapsed'
import { HUD_COMPACT } from './hudLayout'

// One-time keyframes for the clock value fade
if (typeof document !== 'undefined' && !document.getElementById('hud-kf')) {
  const s = document.createElement('style')
  s.id = 'hud-kf'
  s.textContent = `@keyframes hudClockFade { from { opacity: 0; } to { opacity: 1; } }`
  document.head.appendChild(s)
}

type Props = {
  /** Playing: after the intro, before the end screen. The timer also pauses while the tab is hidden. */
  running: boolean
  /** The play the timer belongs to: the server session's started_at (v2) or "v1". */
  anchor: string
  /** Server started_at (v2), seeds the timer when this browser has no record of the session. */
  startedAt?: string
  /** C4 (v2): progress from the server session (events answered / in the day) and the current event's own time. */
  progress?: { done: number; total: number; time?: string }
}

// Task C5: elapsed timer (mm:ss), in-world clock and objectives count. Never a score (CLAUDE.md).
export default function GameHUD({ running, anchor, startedAt, progress }: Props) {
  const completedPoints = useGameStore(s => s.completedPoints)
  const failedPoints    = useGameStore(s => s.failedPoints)
  const currentPointId  = useGameStore(s => s.currentPointId)
  const { time: sceneTime } = useSimClock()
  const elapsed = useElapsed(anchor, running, startedAt)

  // One clock: it starts at 09:00 (sim) and jumps forward to each objective's time.
  useEffect(() => { useWorldStore.getState().startClock() }, [])
  useEffect(() => {
    const t = progress ? progress.time : ATTACK_POINTS.find(a => a.id === currentPointId)?.time
    if (t) useWorldStore.getState().advanceTo(t)
  }, [currentPointId, progress?.time]) // eslint-disable-line react-hooks/exhaustive-deps

  // Done = answered, right or wrong: the HUD never hints at a verdict (C5).
  const done = (id: number) => completedPoints.includes(id) || failedPoints.includes(id)
  const doneCount = ATTACK_POINTS.filter(a => done(a.id)).length

  // L1-UX (v2): a compact box (timer · office clock · "2 / 6", thin bar), so the objective cards fit below it.
  if (progress) {
    return (
      <div data-testid="hud-compact" style={{
        position: 'fixed', top: HUD_COMPACT.top, right: HUD_COMPACT.right, height: HUD_COMPACT.height, boxSizing: 'border-box',
        width: HUD_COMPACT.width, padding: '7px 12px 0', display: 'grid', alignContent: 'start', gap: 6,
        background: 'rgba(6,10,18,0.9)', border: '1px solid rgba(0,240,255,0.14)', borderRadius: 10,
        backdropFilter: 'blur(10px)', zIndex: 80,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontFamily: fonts.mono, fontSize: 14, letterSpacing: '0.06em', whiteSpace: 'nowrap' }}>
          <span title="Time since you started" aria-label="Time elapsed" data-testid="elapsed-timer" style={{ color: colors.textPrimary, fontSize: 14 }}>{formatElapsed(elapsed)}</span>
          <span key={sceneTime.slice(0, 2)} title="Office time" style={{ color: colors.cyan, fontSize: 14, animation: 'hudClockFade 200ms ease' }}>{sceneTime}</span>
          <span title="Items handled today" style={{ marginLeft: 'auto', color: 'rgba(209,213,219,0.9)', fontSize: 14 }}>{progress.done} / {progress.total}</span>
        </div>
        <div style={{ height: 3, borderRadius: 2, background: '#1a2030', overflow: 'hidden' }}>
          <div data-testid="objective-progress" style={{ width: `${progress.total ? (100 * progress.done) / progress.total : 0}%`, height: '100%', background: colors.cyan, opacity: 0.75, transition: 'width 0.3s' }} />
        </div>
      </div>
    )
  }

  return (
    <div style={{
      position: 'fixed', top: 12, right: 12,
      width: 176, padding: '12px 16px',
      background: 'rgba(6,10,18,0.9)',
      border: '1px solid rgba(0,240,255,0.14)',
      borderRadius: 10,
      backdropFilter: 'blur(10px)',
      boxShadow: '0 0 20px rgba(0,240,255,0.05)',
      zIndex: 80,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8 }}>
        {/* Elapsed play time */}
        <span title="Time elapsed" aria-label="Time elapsed" data-testid="elapsed-timer"
          style={{ fontFamily: fonts.mono, fontSize: 14, color: colors.textPrimary, letterSpacing: '0.08em' }}>
          {formatElapsed(elapsed)}
        </span>
        {/* In-world clock — snapshots forward as objectives advance */}
        <span
          key={sceneTime.slice(0, 2)}
          title="Office time"
          style={{
            fontFamily: fonts.mono, fontSize: 14, color: colors.cyan,
            letterSpacing: '0.1em', padding: '2px 8px', borderRadius: 4,
            border: '1px solid #00f0ff33', background: 'rgba(0,240,255,0.05)',
            animation: 'hudClockFade 200ms ease',
          }}
        >
          {sceneTime}
        </span>
      </div>
      <div style={{ fontFamily: fonts.mono, fontSize: 14, color: 'rgba(156,163,175,0.85)', marginBottom: 6 }}>
        OBJ {progress ? progress.done : doneCount} / {progress ? progress.total : ATTACK_POINTS.length}
      </div>
      {progress ? (
        <div style={{ height: 3, borderRadius: 2, background: '#1a2030', overflow: 'hidden' }}>
          <div data-testid="objective-progress" style={{ width: `${progress.total ? (100 * progress.done) / progress.total : 0}%`, height: '100%', background: colors.cyan, opacity: 0.7, transition: 'width 0.3s' }} />
        </div>
      ) : (
      <div style={{ display: 'flex', gap: 3 }}>
        {ATTACK_POINTS.map(a => {
          const isDone    = done(a.id)
          const isCurrent = a.id === currentPointId && !isDone
          return (
            <div key={a.id} data-testid="objective-bar" data-state={isDone ? 'done' : isCurrent ? 'current' : 'pending'} style={{
              flex: 1, height: 3, borderRadius: 2,
              background: isDone ? colors.cyan : isCurrent ? colors.textPrimary : '#1a2030',
              opacity: isDone ? 0.7 : 1,
              transition: 'background 0.2s',
            }} />
          )
        })}
      </div>
      )}
    </div>
  )
}
