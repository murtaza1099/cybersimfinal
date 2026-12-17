// Task C5: all feedback is on the end screen: score / 1000, band, total time, Correct/Wrong per item (attacks, then
// legitimate), then the reviews. "Continue to Level 2" for every band.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import V1CompletionScreen, { CompletionScreen } from './CompletionScreen'
import type { Level1Outcome } from '../session/outcome'
import { useGameStore } from '../stores/gameStore'
import { useElapsedStore } from '../session/elapsed'

const OUTCOME: Level1Outcome = {
  score: 642, band: 'Proficient', totalSeconds: 754,
  events: [
    { eventId: 'e1', kind: 'attack', title: 'Password reset notice', correct: true, debrief: 'Review one: the sender domain.' },
    { eventId: 'e2', kind: 'attack', title: 'Courier at the door', correct: false, debrief: 'Review two: ask reception.' },
    { eventId: 'e3', kind: 'legit', title: 'Weekly digest', correct: true, debrief: 'Review three: it was real.' },
  ],
}

describe('CompletionScreen', () => {
  it('shows score / 1000, band and total time first', () => {
    render(<CompletionScreen outcome={OUTCOME} onContinue={() => true} onDashboard={() => {}} />)
    const summary = screen.getByTestId('result-summary')
    expect(summary).toHaveTextContent('642')
    expect(summary).toHaveTextContent('/ 1000')
    expect(summary).toHaveTextContent('Proficient')
    expect(summary).toHaveTextContent('12:34')
  })

  it('shows the Level 2 starting difficulty per channel and per attack family (L1-POLISH phase 1)', () => {
    render(<CompletionScreen outcome={{ ...OUTCOME, ratings: {
      channels: [{ channel: 'email', label: 'Email', rating: 'easy' }, { channel: 'in_person', label: 'In person', rating: 'hard' }],
      families: [{ family: 'qr', label: 'QR phishing', rating: 'medium' }],
    } }} onContinue={() => true} onDashboard={() => {}} />)
    const t = screen.getByRole('table', { name: 'Level 2 starting difficulty' })
    expect(within(t).getByText('Email').closest('tr')).toHaveTextContent('Easy')
    expect(within(t).getByText('In person').closest('tr')).toHaveTextContent('Hard')
    expect(within(t).getByText('QR phishing').closest('tr')).toHaveTextContent('Medium')
  })

  it('lists every item with Correct or Wrong, attacks and legitimate apart', () => {
    render(<CompletionScreen outcome={OUTCOME} onContinue={() => true} onDashboard={() => {}} />)
    const attacks = screen.getByRole('table', { name: /attacks/i })
    const legit = screen.getByRole('table', { name: /legitimate/i })
    const row = (t: HTMLElement, title: string) => within(t).getByText(title).closest('tr')!
    expect(row(attacks, 'Password reset notice')).toHaveTextContent('Correct')
    expect(row(attacks, 'Courier at the door')).toHaveTextContent('Wrong')
    expect(row(legit, 'Weekly digest')).toHaveTextContent('Correct')
    expect(within(attacks).queryByText('Weekly digest')).toBeNull()
  })

  it('shows the reviews after the results, one per item', () => {
    render(<CompletionScreen outcome={OUTCOME} onContinue={() => true} onDashboard={() => {}} />)
    const reviews = screen.getByRole('region', { name: /review/i })
    for (const e of OUTCOME.events) expect(reviews).toHaveTextContent(e.debrief)
    const order = document.body.textContent!
    expect(order.indexOf('Correct')).toBeLessThan(order.indexOf('Review one'))
  })

  it.each(['Beginner', 'Developing', 'Proficient', 'Advanced'] as const)('offers Level 2 for %s', (band) => {
    render(<CompletionScreen outcome={{ ...OUTCOME, band }} onContinue={() => true} onDashboard={() => {}} />)
    expect(screen.getByRole('button', { name: /continue to level 2/i })).toBeEnabled()
  })

  it('reports a failed save and lets the player retry', async () => {
    const onContinue = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    render(<CompletionScreen outcome={OUTCOME} onContinue={onContinue} onDashboard={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: /continue to level 2/i }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('could not be saved'))
    fireEvent.click(screen.getByRole('button', { name: /continue to level 2/i }))
    await waitFor(() => expect(onContinue).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })
})

describe('v1 end screen', () => {
  it('renders the v1 play as rows and saves the legacy result', async () => {
    act(() => {
      useGameStore.getState().resetGame()
      useGameStore.setState({
        score: 800, completedPoints: [1, 4, 5, 6, 7], failedPoints: [8], attempts: {},
        pcSubAttackResults: [
          { id: 'email_phish', label: 'Spear Phishing — Credential Reset', passed: true },
          { id: 'ceo_fraud', label: 'CEO Wire Fraud (BEC)', passed: false },
          { id: 'clickfix', label: 'Fake Chrome Update', passed: true },
          { id: 'macro_doc', label: 'LinkedIn Attachment Trap', passed: true },
          { id: 'fake_defender', label: 'Fake Defender Scareware', passed: true },
        ],
        pcLegitReported: ['newsletter'],
      })
      useElapsedStore.setState({ anchor: 'v1', accumulatedMs: 600_000, runningSince: null })
    })
    const onExit = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    render(<V1CompletionScreen onExit={onExit} />)

    expect(screen.getByTestId('result-summary')).toHaveTextContent('10:00')
    const attacks = screen.getByRole('table', { name: /attacks/i })
    expect(within(attacks).getAllByRole('row')).toHaveLength(10)
    expect(within(attacks).getByText('CEO Wire Fraud (BEC)').closest('tr')).toHaveTextContent('Wrong')
    const legit = screen.getByRole('table', { name: /legitimate/i })
    expect(within(legit).getAllByRole('row')).toHaveLength(4)
    expect(within(legit).getAllByText('Wrong')).toHaveLength(1)
    expect(screen.getByRole('button', { name: /back to dashboard/i })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /continue to level 2/i }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('could not be saved'))
    expect(onExit).toHaveBeenCalledWith(expect.objectContaining({ status: 'completed', completedAttacks: 5, failedAttacks: 1 }), 'level-2')
    fireEvent.click(screen.getByRole('button', { name: /continue to level 2/i }))
    await waitFor(() => expect(onExit).toHaveBeenCalledTimes(2))
  })
})
