// Task C1: a fired PC notification is shown once per play, even if the PC is closed and reopened.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { usePcStore } from './pcStore'
import { useGameStore } from './gameStore'

describe('pcStore: notifications fire once', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    usePcStore.getState().resetSession()
  })
  afterEach(() => {
    usePcStore.getState().resetSession()
    vi.useRealTimers()
  })

  it('markToastShown latches an id once', () => {
    usePcStore.getState().startSession()
    usePcStore.getState().markToastShown('phish_email')
    usePcStore.getState().markToastShown('phish_email')
    expect(usePcStore.getState().shownToastIds).toEqual(['phish_email'])
  })

  it('startSession on an active session resumes it: fired events and shown toasts are kept, nothing re-schedules', () => {
    usePcStore.getState().startSession()
    vi.advanceTimersByTime(4000)
    expect(usePcStore.getState().fired.phish_email).toBe(true)
    usePcStore.getState().markToastShown('phish_email')
    const startedAt = usePcStore.getState().startedAt

    usePcStore.getState().startSession() // PC reopened
    expect(usePcStore.getState().startedAt).toBe(startedAt)
    expect(usePcStore.getState().fired.phish_email).toBe(true)
    expect(usePcStore.getState().shownToastIds).toEqual(['phish_email'])
    vi.advanceTimersByTime(60_000)
    expect(Object.keys(usePcStore.getState().fired).filter((id) => id === 'phish_email')).toHaveLength(1)
  })

  it('resetSession (exit workstation) and a new play clear the latch', () => {
    usePcStore.getState().startSession()
    usePcStore.getState().markToastShown('phish_email')
    usePcStore.getState().resetSession()
    expect(usePcStore.getState().shownToastIds).toEqual([])

    usePcStore.getState().startSession()
    usePcStore.getState().markToastShown('phish_email')
    useGameStore.getState().resetGame()
    expect(usePcStore.getState().sessionActive).toBe(false)
    expect(usePcStore.getState().shownToastIds).toEqual([])
  })
})
