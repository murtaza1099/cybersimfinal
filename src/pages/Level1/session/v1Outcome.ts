// Task C5: v1 (legacy until E1) on the v2 end screen. v1 has no server session, so its result is shown from its own
// store, as before C5: the score scaled to 0–1000 and the spec's bands. Removed with v1 (C5 note: once v2 is the only
// Level 1). v2 shows finish() from the server instead.
import { ATTACK_POINTS } from '../config/attacks'
import { LEGIT_REVIEWS, PC_REVIEWS, POINT_REVIEWS } from '../config/reviews'
import { PC_ATTACK_IDS } from '../stores/pcStore'
import type { PcSubAttackResult } from '@/store/simulationStore'
import type { Band, Level1Outcome, Level1OutcomeRow } from './outcome'

export const V1_MAX_SCORE = ATTACK_POINTS.reduce((sum, a) => sum + a.scoreReward, 0)

export interface V1Play {
  score: number
  completedPoints: number[]
  failedPoints: number[]
  pcSubAttackResults: PcSubAttackResult[]
  pcLegitReported: string[]
}

const bandOf = (score: number): Band =>
  score >= 800 ? 'Advanced' : score >= 600 ? 'Proficient' : score >= 400 ? 'Developing' : 'Beginner'

export function v1Outcome(play: V1Play, elapsedMs: number): Level1Outcome {
  const row = (eventId: string, kind: Level1OutcomeRow['kind'], r: { title: string; right: string; wrong: string }, correct: boolean): Level1OutcomeRow =>
    ({ eventId, kind, title: r.title, correct, debrief: correct ? r.right : r.wrong })

  const pc = PC_ATTACK_IDS.map((id) => {
    const res = play.pcSubAttackResults.find((x) => x.id === id)
    return row(`pc-${id}`, 'attack', { ...PC_REVIEWS[id], title: res?.label ?? PC_REVIEWS[id].title }, res?.passed === true)
  })
  const points = ATTACK_POINTS.filter((a) => POINT_REVIEWS[a.id]).map((a) =>
    row(`point-${a.id}`, 'attack', POINT_REVIEWS[a.id], play.completedPoints.includes(a.id) && !play.failedPoints.includes(a.id)))
  const legit = Object.entries(LEGIT_REVIEWS).map(([key, r]) => row(`legit-${key}`, 'legit', r, !play.pcLegitReported.includes(key)))

  const score = Math.max(0, Math.min(1000, Math.round((1000 * play.score) / V1_MAX_SCORE)))
  return { score, band: bandOf(score), totalSeconds: Math.floor(elapsedMs / 1000), events: [...pc, ...points, ...legit] }
}
