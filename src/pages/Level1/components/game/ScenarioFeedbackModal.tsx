import { ATTACK_POINTS } from '../../config/attacks'
import { useGameStore } from '../../stores/gameStore'
import { useCameraStore } from '../../stores/cameraStore'
import CenteredOverlay from '../ui/CenteredOverlay'

const mono: React.CSSProperties = { fontFamily: "'JetBrains Mono',monospace" }

// Task C5 (user, 11 Dec): no per-decision debrief during play. After every decision the player sees this same
// neutral step, whatever they chose; Correct/Wrong and the reviews are on the end screen only.
// It sits above the PC and phone overlays (z 200), so "Return to office" is never hidden behind a device.
export default function ScenarioFeedbackModal() {
  const activeLayer = useGameStore(s => s.activeLayer)
  const activePoint = useGameStore(s => s.activePoint)
  const exitToScene = useGameStore(s => s.exitToScene)
  const attack = ATTACK_POINTS.find(a => a.id === activePoint)

  if (activeLayer !== 'feedback' || !attack) return null

  const handleReturn = () => {
    exitToScene()
    useCameraStore.getState().restoreInitial()
  }

  return <RecordedStep heading={attack.displayName} onReturn={handleReturn} />
}

/** The neutral step itself (C4: v2 shows the same one). */
export function RecordedStep({ heading, onReturn }: { heading: string; onReturn: () => void }) {
  return (
    <CenteredOverlay zIndex={300}>
      <section data-testid="response-recorded" style={{
        background: 'linear-gradient(135deg, rgba(8,14,26,.98), rgba(6,10,18,.98))',
        border: '1px solid rgba(0,240,255,0.22)',
        color: '#e5e7eb',
        padding: '32px',
        fontFamily: "'DM Sans',sans-serif",
      }}>
        <div style={{ ...mono, fontSize: 14, color: '#00f0ff', letterSpacing: '.14em', marginBottom: 12 }}>
          {heading.toUpperCase()}
        </div>
        <h1 style={{ fontFamily: "'Orbitron',sans-serif", fontSize: 26, margin: '0 0 14px', color: '#e5e7eb', letterSpacing: '.08em' }}>
          RESPONSE RECORDED
        </h1>
        <p style={{ color: '#cbd5e1', fontSize: 15, lineHeight: 1.75, maxWidth: 680, margin: '0 0 28px' }}>
          Your response has been logged. How each situation went, and why, is shown at the end of the day.
        </p>
        <button data-primary onClick={onReturn} style={{
          padding: '12px 22px',
          borderRadius: 10,
          border: '1px solid #00f0ff',
          background: '#00f0ff',
          color: '#050810',
          cursor: 'pointer',
          fontFamily: "'Orbitron',sans-serif",
          fontSize: 14,
          fontWeight: 800,
          letterSpacing: '.08em',
        }}>
          RETURN TO OFFICE
        </button>
      </section>
    </CenteredOverlay>
  )
}
