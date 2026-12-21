import { useMemo, useState } from 'react'
import { useGameStore } from '../stores/gameStore'
import { elapsedMsAt, formatElapsed, useElapsedStore } from '../session/elapsed'
import { v1Outcome } from '../session/v1Outcome'
import type { Band, Level1Outcome, Level1OutcomeRow, Level1Rating } from '../session/outcome'
import type { Level1ExitResult } from '../App'

// Task C5: the only place the player learns how they did: score / 1000, band, total time, Correct/Wrong per item
// (attacks, then legitimate), then the reviews. "Continue to Level 2" for every band.

const mono: React.CSSProperties = { fontFamily: "'JetBrains Mono',monospace" }
const display: React.CSSProperties = { fontFamily: "'Orbitron',sans-serif" }
const body: React.CSSProperties = { fontFamily: "'DM Sans',sans-serif" }
const GREEN = '#00ff88', RED = '#ff6688', CYAN = '#00f0ff', MUTED = '#9ca3af'

const BAND_COLOR: Record<Band, string> = { Advanced: GREEN, Proficient: CYAN, Developing: '#ffbb44', Beginner: '#ff3355' }

const panel: React.CSSProperties = { width: '100%', maxWidth: 640, background: '#0a0e18', border: '1px solid #1a1f2a', borderRadius: 10, overflow: 'hidden', marginBottom: 20 }
const panelHead: React.CSSProperties = { ...mono, fontSize: 14, color: MUTED, letterSpacing: '0.08em', padding: '10px 20px', background: '#0d1320', borderBottom: '1px solid #1a1f2a', textAlign: 'left' }

function ResultTable({ label, rows }: { label: string; rows: Level1OutcomeRow[] }) {
  if (rows.length === 0) return null
  const right = rows.filter(r => r.correct).length
  return (
    <table aria-label={label} style={{ ...panel, borderCollapse: 'collapse', display: 'table' }}>
      <caption style={{ ...panelHead, captionSide: 'top', border: '1px solid #1a1f2a', borderBottom: 'none', borderRadius: '10px 10px 0 0' }}>
        {label.toUpperCase()} · {right} / {rows.length} correct
      </caption>
      <tbody>
        {rows.map(r => (
          <tr key={r.eventId} style={{ borderBottom: '1px solid #1a1f2a' }}>
            <td style={{ ...body, fontSize: 15, color: '#d1d5db', padding: '10px 20px' }}>{r.title}</td>
            <td style={{ ...mono, fontSize: 14, color: r.correct ? GREEN : RED, padding: '10px 20px', textAlign: 'right', whiteSpace: 'nowrap' }}>
              <span aria-hidden>{r.correct ? '✓ ' : '✕ '}</span><span>{r.correct ? 'Correct' : 'Wrong'}</span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const RATING: Record<Level1Rating, { text: string; color: string }> = {
  easy: { text: 'Easy', color: '#ffbb44' }, medium: { text: 'Medium', color: CYAN }, hard: { text: 'Hard', color: GREEN },
}

/** Where Level 2 starts the player: per channel, then per attack family. */
function StartingDifficulty({ ratings }: { ratings: NonNullable<Level1Outcome['ratings']> }) {
  const groups = [
    { head: 'By channel', rows: ratings.channels.map(c => ({ key: `c-${c.channel}`, label: c.label, rating: c.rating })) },
    { head: 'By attack type', rows: ratings.families.map(f => ({ key: `f-${f.family}`, label: f.label, rating: f.rating })) },
  ].filter(g => g.rows.length > 0)
  if (groups.length === 0) return null
  return (
    <table aria-label="Level 2 starting difficulty" style={{ ...panel, borderCollapse: 'collapse', display: 'table' }}>
      <caption style={{ ...panelHead, captionSide: 'top', border: '1px solid #1a1f2a', borderBottom: 'none', borderRadius: '10px 10px 0 0' }}>
        LEVEL 2 STARTING DIFFICULTY
      </caption>
      {groups.map(g => (
        <tbody key={g.head}>
          <tr><th colSpan={2} style={{ ...mono, fontSize: 13, color: MUTED, letterSpacing: '0.08em', textAlign: 'left', padding: '10px 20px 4px', fontWeight: 400 }}>{g.head.toUpperCase()}</th></tr>
          {g.rows.map(r => (
            <tr key={r.key} style={{ borderBottom: '1px solid #1a1f2a' }}>
              <td style={{ ...body, fontSize: 15, color: '#d1d5db', padding: '8px 20px' }}>{r.label}</td>
              <td style={{ ...mono, fontSize: 14, color: RATING[r.rating].color, padding: '8px 20px', textAlign: 'right' }}>{RATING[r.rating].text}</td>
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  )
}

type Props = {
  outcome: Level1Outcome
  /** Saves (if needed) and goes to Level 2; false = could not be saved. */
  onContinue: () => Promise<boolean | void> | boolean | void
  onDashboard: () => void
}

export function CompletionScreen({ outcome, onContinue, onDashboard }: Props) {
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const attacks = outcome.events.filter(e => e.kind === 'attack')
  const legit = outcome.events.filter(e => e.kind === 'legit')
  const bandColor = BAND_COLOR[outcome.band]

  const handleContinue = async () => {
    if (saving) return
    setSaving(true)
    setSaveError(false)
    try {
      if (await onContinue() === false) setSaveError(true)
    } catch {
      setSaveError(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(5,8,16,0.97)',
      backdropFilter: 'blur(16px)', zIndex: 400, overflowY: 'auto',
    }}>
      <div style={{ minHeight: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '40px 24px' }}>
        <div style={{ ...display, fontSize: 28, color: GREEN, letterSpacing: '0.12em', marginBottom: 6, textAlign: 'center' }}>
          LEVEL 1 COMPLETE
        </div>
        <div style={{ ...mono, fontSize: 14, color: MUTED, letterSpacing: '0.08em', marginBottom: 28, textAlign: 'center' }}>
          Security awareness assessment: results
        </div>

        {/* Score, band, time */}
        <div data-testid="result-summary" style={{ display: 'flex', gap: 40, alignItems: 'flex-end', justifyContent: 'center', flexWrap: 'wrap', marginBottom: 28, textAlign: 'center' }}>
          <div>
            <div style={{ ...display, fontSize: 44, color: bandColor, lineHeight: 1 }}>{outcome.score}</div>
            <div style={{ ...mono, fontSize: 14, color: MUTED, marginTop: 6 }}>/ 1000</div>
          </div>
          <div>
            <div style={{ ...display, fontSize: 18, color: bandColor, letterSpacing: '0.1em', textTransform: 'uppercase' }}>{outcome.band}</div>
            <div style={{ ...mono, fontSize: 14, color: MUTED, marginTop: 6 }}>band</div>
          </div>
          <div>
            <div style={{ ...mono, fontSize: 22, color: '#e5e7eb' }}>{formatElapsed(outcome.totalSeconds * 1000)}</div>
            <div style={{ ...mono, fontSize: 14, color: MUTED, marginTop: 6 }}>total time</div>
          </div>
        </div>

        <ResultTable label="Attacks" rows={attacks} />
        <ResultTable label="Legitimate" rows={legit} />
        {outcome.ratings && <StartingDifficulty ratings={outcome.ratings} />}

        {/* Reviews: what each item was, after the results */}
        <section aria-label="Review" style={{ ...panel, padding: 0 }}>
          <div style={panelHead}>REVIEW</div>
          {outcome.events.map(e => (
            <div key={e.eventId} style={{ padding: '12px 20px', borderBottom: '1px solid #1a1f2a' }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', marginBottom: 4 }}>
                <span style={{ ...mono, fontSize: 14, color: e.correct ? GREEN : RED }}>{e.correct ? '✓' : '✕'}</span>
                <span style={{ ...body, fontSize: 15, color: '#e5e7eb', fontWeight: 600 }}>{e.title}</span>
              </div>
              <div style={{ ...body, fontSize: 14, color: MUTED, lineHeight: 1.65, marginLeft: 24 }}>{e.debrief}</div>
            </div>
          ))}
        </section>

        {saveError && <div role="alert" style={{ ...mono, fontSize: 14, color: RED, marginBottom: 12, textAlign: 'center' }}>
          Your Level 1 result could not be saved. Please try again.
        </div>}
        <div style={{ display: 'flex', gap: 14, width: '100%', maxWidth: 640, flexWrap: 'wrap' }}>
          <button data-primary onClick={handleContinue} disabled={saving} style={{
            flex: 1, minWidth: 220, padding: '13px 0', borderRadius: 8, cursor: 'pointer',
            background: CYAN, border: 'none', ...display, fontSize: 14, color: '#050810', fontWeight: 700, letterSpacing: '0.08em',
          }}>
            {saving ? '[ SAVING RESULT... ]' : '[ CONTINUE TO LEVEL 2 ]'}
          </button>
          <button onClick={onDashboard} disabled={saving} style={{
            flex: 1, minWidth: 220, padding: '13px 0', borderRadius: 8, background: 'transparent', border: `1px solid ${GREEN}`,
            ...display, fontSize: 14, color: GREEN, letterSpacing: '0.06em', cursor: 'pointer',
          }}>
            BACK TO DASHBOARD
          </button>
        </div>
      </div>
    </div>
  )
}

type V1Props = {
  onExit?: (result?: Level1ExitResult, destination?: 'dashboard' | 'level-2') => Promise<boolean> | void
}

/** v1 (legacy until E1): its play on the same end screen; saves through the legacy result as before. */
export default function V1CompletionScreen({ onExit }: V1Props) {
  const outcome = useMemo(() => {
    const g = useGameStore.getState()
    return v1Outcome(g, elapsedMsAt(useElapsedStore.getState(), Date.now()))
  }, [])

  const result = (): Level1ExitResult => {
    const g = useGameStore.getState()
    return {
      score: g.score,
      status: 'completed',
      completedAttacks: g.completedPoints.length,
      failedAttacks: g.failedPoints.length,
      pcSubAttackResults: g.pcSubAttackResults,
    }
  }

  return (
    <CompletionScreen
      outcome={outcome}
      onContinue={async () => (await onExit?.(result(), 'level-2')) !== false}
      onDashboard={() => { void onExit?.(result()) }}
    />
  )
}
