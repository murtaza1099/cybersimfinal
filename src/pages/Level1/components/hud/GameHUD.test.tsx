// Task C5: during play the HUD shows the elapsed timer (mm:ss), the in-world clock and the objectives count. Nothing
// else. The timer runs only while playing (not during the intro) and while the tab is visible, and survives a refresh.
import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import GameHUD from './GameHUD'
import { HUD_COMPACT } from './hudLayout'
import { formatElapsed, useElapsedStore } from '../../session/elapsed'
import { useGameStore } from '../../stores/gameStore'
import { FIXTURE_WORLD, useWorldStore } from '@/world/useWorld'

const T0 = Date.parse('2026-12-12T10:00:00Z')
const timer = () => screen.getByTestId('elapsed-timer').textContent
const tick = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
let hidden = false

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(T0)
  hidden = false
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') })
  act(() => {
    useGameStore.getState().resetGame()
    useElapsedStore.getState().reset()
    useWorldStore.setState({ world: FIXTURE_WORLD })
  })
})
afterEach(() => { vi.useRealTimers() })

describe('formatElapsed', () => {
  it('is mm:ss and keeps counting minutes past the hour', () => {
    expect(formatElapsed(0)).toBe('00:00')
    expect(formatElapsed(65_400)).toBe('01:05')
    expect(formatElapsed(75 * 60_000 + 3_000)).toBe('75:03')
  })
})

describe('GameHUD', () => {
  it('counts up in mm:ss while playing', () => {
    render(<GameHUD running anchor="s1" />)
    expect(timer()).toBe('00:00')
    tick(61_000)
    expect(timer()).toBe('01:01')
  })

  it('does not run during the intro (running = false)', () => {
    const { rerender } = render(<GameHUD running={false} anchor="s1" />)
    tick(30_000)
    expect(timer()).toBe('00:00')
    rerender(<GameHUD running anchor="s1" />)
    tick(5_000)
    expect(timer()).toBe('00:05')
  })

  it('pauses while the tab is hidden', () => {
    render(<GameHUD running anchor="s1" />)
    tick(10_000)
    act(() => { hidden = true; document.dispatchEvent(new Event('visibilitychange')) })
    tick(120_000)
    expect(timer()).toBe('00:10')
    act(() => { hidden = false; document.dispatchEvent(new Event('visibilitychange')) })
    tick(3_000)
    expect(timer()).toBe('00:13')
  })

  it('resumes after a refresh (remount) from where it was', () => {
    const first = render(<GameHUD running anchor="s1" />)
    tick(42_000)
    first.unmount()
    tick(5_000) // the page reloading
    render(<GameHUD running anchor="s1" />)
    expect(timer()).toBe('00:42')
  })

  it('a session with no local record starts from the server started_at', () => {
    render(<GameHUD running anchor="s2" startedAt={new Date(T0 - 95_000).toISOString()} />)
    expect(timer()).toBe('01:35')
  })

  it('a new session (different anchor) starts again', () => {
    const first = render(<GameHUD running anchor="s1" />)
    tick(30_000)
    first.unmount()
    render(<GameHUD running anchor="s3" />)
    expect(timer()).toBe('00:00')
  })

  it('resetGame (a new v1 play) resets the timer', () => {
    const first = render(<GameHUD running anchor="v1" />)
    tick(30_000)
    first.unmount()
    act(() => { useGameStore.getState().resetGame() })
    render(<GameHUD running anchor="v1" />)
    expect(timer()).toBe('00:00')
  })

  it('shows the in-world clock and objectives count, never a score', () => {
    act(() => { useGameStore.setState({ score: 340, completedPoints: [1], failedPoints: [4] }) })
    render(<GameHUD running anchor="s1" />)
    const text = document.body.textContent ?? ''
    expect(text).toMatch(/\d\d:\d\d/)
    expect(text).toContain('2 / 6')
    expect(text).not.toMatch(/score|pts|points|340/i)
  })

  it('L1-UX (v2): compact box: timer, office clock, "2 / 6" and a thin bar; text at least 13 px', () => {
    render(<GameHUD running anchor="s1" progress={{ done: 2, total: 6, time: '09:40' }} />)
    const box = screen.getByTestId('hud-compact')
    expect(box.textContent).toContain('2 / 6')
    expect(box.textContent).not.toContain('OBJ')
    expect(box.textContent).toMatch(/\d\d:\d\d/)
    expect(screen.getByTestId('objective-progress').style.width).toBe(`${(100 * 2) / 6}%`)
    expect(box.style.top).toBe(`${HUD_COMPACT.top}px`)
    expect(box.style.height).toBe(`${HUD_COMPACT.height}px`)
    for (const el of box.querySelectorAll<HTMLElement>('*')) if (el.style.fontSize) expect(parseFloat(el.style.fontSize)).toBeGreaterThanOrEqual(13)
  })

  it('marks failed and completed objectives the same way (no hint)', () => {
    act(() => { useGameStore.setState({ completedPoints: [1], failedPoints: [4], currentPointId: 5 }) })
    render(<GameHUD running anchor="s1" />)
    const bars = screen.getAllByTestId('objective-bar')
    expect(bars[0].dataset.state).toBe('done')
    expect(bars[1].dataset.state).toBe('done')
    expect(bars[2].dataset.state).toBe('current')
  })
})
