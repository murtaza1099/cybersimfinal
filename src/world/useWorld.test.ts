// Task C2: one world, one clock (WORLD_BIBLE "Time rules").
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FIXTURE_WORLD, greetingFor, useSimClock, useWorldStore } from './useWorld'

const T0 = Date.parse('2026-12-11T12:56:00Z') // device: Friday 17:56 in Karachi

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(T0)
  useWorldStore.getState().reset()
  useWorldStore.setState({ world: FIXTURE_WORLD })
})
afterEach(() => vi.useRealTimers())

describe('sim clock', () => {
  it('starts at the sim start (09:00 Monday), not device time, and ticks in real time', () => {
    useWorldStore.getState().startClock()
    const { result } = renderHook(() => useSimClock())
    expect(result.current).toMatchObject({ time: '09:00', weekday: 'Monday', date: '7 December 2026', greeting: 'Good morning' })
    act(() => { vi.advanceTimersByTime(125_000) })
    expect(result.current.time).toBe('09:02')
  })

  it('advanceTo jumps forward to an objective time, never back', () => {
    const s = useWorldStore.getState()
    s.startClock()
    s.advanceTo('09:21')
    expect(s.timeAt(Date.now())).toBe('09:21')
    vi.advanceTimersByTime(60_000)
    s.advanceTo('09:05')
    expect(useWorldStore.getState().timeAt(Date.now())).toBe('09:22')
  })

  it('maps a past device timestamp (an event log entry) to sim time', () => {
    const s = useWorldStore.getState()
    s.startClock()
    vi.advanceTimersByTime(3 * 60_000)
    expect(useWorldStore.getState().timeAt(T0 + 60_000)).toBe('09:01')
  })

  it('startClock keeps a running clock (resume), reset clears it', () => {
    const s = useWorldStore.getState()
    s.startClock()
    vi.advanceTimersByTime(10 * 60_000)
    s.startClock()
    expect(useWorldStore.getState().timeAt(Date.now())).toBe('09:10')
    s.reset()
    expect(useWorldStore.getState().clock).toBeNull()
  })

  it('greeting follows the sim hour (05–11 morning, 12–16 afternoon, 17+ evening)', () => {
    expect([greetingFor(5), greetingFor(11), greetingFor(12), greetingFor(16), greetingFor(17)])
      .toEqual(['Good morning', 'Good morning', 'Good afternoon', 'Good afternoon', 'Good evening'])
  })
})

describe('loadWorld', () => {
  it('uses the server world (level1-session/world)', async () => {
    useWorldStore.setState({ world: null })
    const invoke = vi.fn().mockResolvedValue({ data: { ...FIXTURE_WORLD, org: { ...FIXTURE_WORLD.org, name: 'Server Org' } }, error: null })
    await useWorldStore.getState().load(invoke, { orgName: 'Local', userName: 'x' })
    expect(invoke).toHaveBeenCalledWith('level1-session/world', { method: 'POST', body: {} })
    expect(useWorldStore.getState().world?.org.name).toBe('Server Org')
  })

  it('falls back to the signed-in names and 09:00 Monday when the server is unreachable', async () => {
    useWorldStore.setState({ world: null })
    await useWorldStore.getState().load(vi.fn().mockRejectedValue(new Error('offline')), { orgName: 'acme corp', userName: 'sara khan' })
    const w = useWorldStore.getState().world!
    expect(w.org.name).toBe('acme corp')
    expect(w.player.firstName).toBe('Sara')
    expect(w.clock.localTime).toBe('09:00')
    expect(w.clock.weekday).toBe('Monday')
  })
})

describe('isExternalSender (C3)', () => {
  it('compares the sender domain with the org domain only', async () => {
    const { isExternalSender } = await import('./useWorld')
    expect(isExternalSender('Priya <priya@acme.test>', 'acme.test')).toBe(false)
    expect(isExternalSender('ACCOUNTS@Northbridge-Supplies.co', 'acme.test')).toBe(true)
    expect(isExternalSender('ceo@acrne.test', 'acme.test')).toBe(true)
    expect(isExternalSender('Device Protection', 'acme.test')).toBe(false) // no address, no banner
  })
})
