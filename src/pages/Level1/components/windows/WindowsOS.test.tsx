// Task C1: closing and reopening the PC must not replay notifications that already showed.
import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import WindowsOS from './WindowsOS'
import { useGameStore } from '../../stores/gameStore'
import { usePcStore } from '../../stores/pcStore'

const TOAST = 'Microsoft Account Team — Unusual sign-in'

describe('WindowsOS notifications', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useGameStore.getState().resetGame()
    usePcStore.getState().resetSession()
    useGameStore.setState({ currentPointId: 1, activePoint: 1, focusMode: 'windows', activeLayer: 'scenario' })
  })
  afterEach(() => {
    usePcStore.getState().resetSession()
    vi.useRealTimers()
  })

  it('remounting WindowsOS does not re-show a fired toast', () => {
    const first = render(<WindowsOS />)
    act(() => { vi.advanceTimersByTime(3500) })
    expect(screen.queryAllByText(TOAST)).toHaveLength(1)
    act(() => { vi.advanceTimersByTime(6000) }) // toast auto-dismisses after 5 s
    first.unmount() // PC closed

    render(<WindowsOS />) // PC reopened
    act(() => { vi.advanceTimersByTime(3500) })
    expect(screen.queryAllByText(TOAST)).toHaveLength(0)
    expect(usePcStore.getState().fired.phish_email).toBe(true)
  })

  it('a toast still waiting in the queue when the PC closes shows once after reopening', () => {
    const STANDUP = 'Morning! Standup in 10 🙌'
    const first = render(<WindowsOS />)
    act(() => { vi.advanceTimersByTime(9000) }) // phish toast on screen until ~8.3 s + 1.2 s gap; standup fired at 8 s, queued
    expect(usePcStore.getState().fired.standup).toBe(true)
    expect(screen.queryAllByText(STANDUP)).toHaveLength(0)
    first.unmount()

    render(<WindowsOS />)
    act(() => { vi.advanceTimersByTime(500) })
    expect(screen.queryAllByText(STANDUP)).toHaveLength(1)
    expect(screen.queryAllByText(TOAST)).toHaveLength(0)
  })
})
