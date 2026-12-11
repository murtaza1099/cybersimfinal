import { useGameStore } from '../../stores/gameStore'
import { ATTACK_POINTS } from '../../config/attacks'
import { colors, fonts } from '../../styles/theme'
import { useEffect } from 'react'
import { useSimClock, useWorldStore } from '@/world/useWorld'

// One-time keyframes for the clock value fade
if (typeof document !== 'undefined' && !document.getElementById('hud-kf')) {
  const s = document.createElement('style')
  s.id = 'hud-kf'
  s.textContent = `@keyframes hudClockFade { from { opacity: 0; } to { opacity: 1; } }`
  document.head.appendChild(s)
}

// Task C2: the in-world clock and objectives only. No score during play (CLAUDE.md); C5 adds the elapsed timer.
export default function ScoreHUD() {
  const completedPoints = useGameStore(s => s.completedPoints)
  const currentPointId  = useGameStore(s => s.currentPointId)
  const { time: sceneTime } = useSimClock()

  // One clock: it starts at 09:00 (sim) and jumps forward to each objective's time.
  useEffect(() => { useWorldStore.getState().startClock() }, [])
  useEffect(() => {
    const t = ATTACK_POINTS.find(a => a.id === currentPointId)?.time
    if (t) useWorldStore.getState().advanceTo(t)
  }, [currentPointId])

  return (
    <div style={{
      position: 'fixed', top: 12, right: 12,
      width: 160, padding: '12px 16px',
      background: 'rgba(6,10,18,0.9)',
      border: '1px solid rgba(0,240,255,0.14)',
      borderRadius: 10,
      backdropFilter: 'blur(10px)',
      boxShadow: '0 0 20px rgba(0,240,255,0.05)',
      zIndex: 80,
    }}>
      {/* In-world clock — snapshots forward as objectives advance */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
        <span
          key={sceneTime.slice(0, 2)}
          style={{
            fontFamily: fonts.mono, fontSize: 13, color: colors.cyan,
            letterSpacing: '0.15em', padding: '4px 10px', borderRadius: 4,
            border: '1px solid #00f0ff33', background: 'rgba(0,240,255,0.05)',
            animation: 'hudClockFade 400ms ease',
          }}
        >
          [ {sceneTime} ]
        </span>
      </div>
      <div style={{ fontFamily: fonts.mono, fontSize: 9, color: 'rgba(156,163,175,0.7)', marginBottom: 6 }}>
        OBJ: {completedPoints.filter(id => ATTACK_POINTS.some(a => a.id === id)).length} / {ATTACK_POINTS.length}
      </div>
      <div style={{ display: 'flex', gap: 3 }}>
        {ATTACK_POINTS.map(a => {
          const isDone    = completedPoints.includes(a.id)
          const isCurrent = a.id === currentPointId && !isDone
          return (
            <div key={a.id} style={{
              flex: 1, height: 3, borderRadius: 2,
              background: isDone ? colors.green : isCurrent ? colors.cyan : '#1a2030',
              boxShadow: isCurrent ? `0 0 6px ${colors.cyan}` : 'none',
              transition: 'background 0.4s, box-shadow 0.4s',
            }} />
          )
        })}
      </div>
    </div>
  )
}
