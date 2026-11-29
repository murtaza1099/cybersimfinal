import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import CompletionScreen from './CompletionScreen'
import { useGameStore } from '../stores/gameStore'

describe('CompletionScreen', () => {
  it('offers Level 2 as the primary action and shows a retryable save error', async () => {
    useGameStore.setState({ score: 800, completedPoints: [1, 4, 5, 6, 7], failedPoints: [8], attempts: {} })
    const onExit = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    render(<CompletionScreen onExit={onExit} />)

    expect(screen.queryByText(/REPLAY LEVEL 1/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /CONTINUE TO LEVEL 2/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /BACK TO DASHBOARD/ })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /CONTINUE TO LEVEL 2/ }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('could not be saved'))
    expect(onExit).toHaveBeenCalledWith(expect.objectContaining({ status: 'completed', completedAttacks: 5, failedAttacks: 1 }), 'level-2')

    fireEvent.click(screen.getByRole('button', { name: /CONTINUE TO LEVEL 2/ }))
    await waitFor(() => expect(onExit).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })
})
