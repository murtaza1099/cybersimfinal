// Task C5: v1 (legacy, until E1) shows its play on the same end screen as v2.
import { describe, expect, it } from 'vitest'
import { v1Outcome, V1_MAX_SCORE } from './v1Outcome'
import { PC_ATTACK_IDS } from '../stores/pcStore'

const allPc = (passed: boolean) => PC_ATTACK_IDS.map((id) => ({ id, label: id, passed }))

describe('v1Outcome', () => {
  it('10 attack rows (5 on the PC + 5 in the office) and 4 legitimate mails', () => {
    const o = v1Outcome({ score: 0, completedPoints: [1, 4, 5], failedPoints: [6, 7, 8], pcSubAttackResults: allPc(true), pcLegitReported: [] }, 0)
    expect(o.events.filter((e) => e.kind === 'attack')).toHaveLength(10)
    expect(o.events.filter((e) => e.kind === 'legit').map((e) => e.correct)).toEqual([true, true, true, true])
    expect(o.events.find((e) => e.eventId === 'point-6')?.correct).toBe(false)
    expect(o.events.find((e) => e.eventId === 'point-4')?.correct).toBe(true)
    expect(o.events.every((e) => e.debrief.length > 20)).toBe(true)
  })

  it('a reported legitimate mail is Wrong; reviews differ for right and wrong', () => {
    const right = v1Outcome({ score: 0, completedPoints: [4], failedPoints: [], pcSubAttackResults: allPc(true), pcLegitReported: [] }, 0)
    const wrong = v1Outcome({ score: 0, completedPoints: [], failedPoints: [4], pcSubAttackResults: allPc(false), pcLegitReported: ['supplier'] }, 0)
    expect(wrong.events.find((e) => e.eventId === 'legit-supplier')?.correct).toBe(false)
    const r = (o: typeof right) => o.events.find((e) => e.eventId === 'point-4')!.debrief
    expect(r(right)).not.toBe(r(wrong))
  })

  it('scales the v1 score to 0–1000 with the spec bands and reports elapsed seconds', () => {
    const base = { completedPoints: [], failedPoints: [], pcSubAttackResults: [], pcLegitReported: [] }
    expect(v1Outcome({ ...base, score: V1_MAX_SCORE }, 0)).toMatchObject({ score: 1000, band: 'Advanced' })
    expect(v1Outcome({ ...base, score: 0 }, 0)).toMatchObject({ score: 0, band: 'Beginner' })
    expect(v1Outcome({ ...base, score: V1_MAX_SCORE / 2 }, 125_400)).toMatchObject({ score: 500, band: 'Developing', totalSeconds: 125 })
  })
})
