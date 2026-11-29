import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Level1Route from './Level1Route'
import { useAuthStore } from '@/store/authStore'
import { useDataStore } from '@/store/dataStore'
import { useSimulationStore } from '@/store/simulationStore'
import type { Level1ExitResult } from './App'

vi.mock('./stores/analytics', () => ({ recordLevelComplete: vi.fn() }))

const simulation = vi.hoisted(() => ({
  onSceneReady: undefined as (() => void) | undefined,
}))

vi.mock('./App', () => ({
  default: ({ onSceneReady, onExit }: { onSceneReady?: () => void; onExit?: (result: Level1ExitResult, destination: 'level-2') => void }) => {
    simulation.onSceneReady = onSceneReady
    return <div data-testid="level1-simulation">
      <button onClick={() => onExit?.({ score: 800, status: 'completed', completedAttacks: 5, failedAttacks: 1 }, 'level-2')}>Continue completed run</button>
      <button onClick={() => onExit?.({ score: 400, status: 'in-progress', completedAttacks: 3, failedAttacks: 0 }, 'level-2')}>Continue unfinished run</button>
    </div>
  },
}))

vi.mock('framer-motion', () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  motion: {
    div: ({
      children,
      initial: _initial,
      animate: _animate,
      exit: _exit,
      transition: _transition,
      ...props
    }: React.ComponentProps<'div'> & {
      initial?: unknown
      animate?: unknown
      exit?: unknown
      transition?: unknown
    }) => <div {...props}>{children}</div>,
  },
}))

describe('Level1Route loader', () => {
  afterEach(() => {
    vi.useRealTimers()
    simulation.onSceneReady = undefined
  })

  it('stays visible past the old fixed timeout until the scene reports readiness', () => {
    vi.useFakeTimers()

    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <Level1Route />
        </MemoryRouter>
      </QueryClientProvider>
    )

    expect(screen.getByText('LOADING ENVIRONMENT')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(6000)
    })

    expect(screen.getByText('LOADING ENVIRONMENT')).toBeInTheDocument()

    act(() => {
      simulation.onSceneReady?.()
    })

    expect(screen.queryByText('LOADING ENVIRONMENT')).not.toBeInTheDocument()
  })
})

function deferred() {
  let resolve!: () => void
  let reject!: (reason: Error) => void
  const promise = new Promise<void>((done, fail) => { resolve = done; reject = fail })
  return { promise, resolve, reject }
}

describe('Level 1 completion handoff', () => {
  afterEach(() => {
    useAuthStore.setState({ userId: null })
    vi.restoreAllMocks()
  })

  it('waits for the save and employee refresh before opening Level 2, even with one missed threat', async () => {
    useAuthStore.setState({ userId: 'employee-1' })
    const save = deferred()
    const refresh = deferred()
    const completeLevel1 = vi.fn(() => save.promise)
    const completeSession = vi.fn()
    useDataStore.setState({ completeLevel1 })
    useSimulationStore.setState({ completeLevel1: completeSession })
    const queryClient = new QueryClient()
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries').mockImplementation(() => refresh.promise)

    render(<QueryClientProvider client={queryClient}><MemoryRouter initialEntries={['/simulation/level-1']}>
      <Routes><Route path="/simulation/level-1" element={<Level1Route />} /><Route path="/simulation/level-2" element={<div>Level 2 opened</div>} /></Routes>
    </MemoryRouter></QueryClientProvider>)

    fireEvent.click(screen.getByText('Continue completed run'))
    expect(completeLevel1).toHaveBeenCalledWith('employee-1', expect.objectContaining({ status: 'completed', completedAttacks: 5, failedAttacks: 1 }))
    expect(screen.queryByText('Level 2 opened')).not.toBeInTheDocument()
    expect(completeSession).not.toHaveBeenCalled()

    await act(async () => { save.resolve(); await save.promise })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['employee', 'employee-1'] })
    expect(screen.queryByText('Level 2 opened')).not.toBeInTheDocument()

    await act(async () => { refresh.resolve(); await refresh.promise })
    await waitFor(() => expect(screen.getByText('Level 2 opened')).toBeInTheDocument())
    expect(completeSession).toHaveBeenCalledOnce()
  })

  it('stays on Level 1 after a save failure and permits retry', async () => {
    useAuthStore.setState({ userId: 'employee-1' })
    const completeLevel1 = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(undefined)
    useDataStore.setState({ completeLevel1 })
    const queryClient = new QueryClient()
    vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined)
    vi.spyOn(console, 'error').mockImplementation(() => {})

    render(<QueryClientProvider client={queryClient}><MemoryRouter initialEntries={['/simulation/level-1']}>
      <Routes><Route path="/simulation/level-1" element={<Level1Route />} /><Route path="/simulation/level-2" element={<div>Level 2 opened</div>} /></Routes>
    </MemoryRouter></QueryClientProvider>)

    fireEvent.click(screen.getByText('Continue completed run'))
    await waitFor(() => expect(completeLevel1).toHaveBeenCalledTimes(1))
    expect(screen.queryByText('Level 2 opened')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('Continue completed run'))
    await waitFor(() => expect(screen.getByText('Level 2 opened')).toBeInTheDocument())
    expect(completeLevel1).toHaveBeenCalledTimes(2)
  })

  it('does not save or open Level 2 for an unfinished run', async () => {
    useAuthStore.setState({ userId: 'employee-1' })
    const completeLevel1 = vi.fn()
    useDataStore.setState({ completeLevel1 })
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/simulation/level-1']}>
      <Routes><Route path="/simulation/level-1" element={<Level1Route />} /><Route path="/simulation/level-2" element={<div>Level 2 opened</div>} /></Routes>
    </MemoryRouter></QueryClientProvider>)
    await act(async () => { fireEvent.click(screen.getByText('Continue unfinished run')) })
    expect(completeLevel1).not.toHaveBeenCalled()
    expect(screen.queryByText('Level 2 opened')).not.toBeInTheDocument()
  })
})
