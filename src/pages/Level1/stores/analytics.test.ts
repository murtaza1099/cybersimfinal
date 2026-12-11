import { beforeEach, describe, expect, it, vi } from 'vitest'

// Task A6: Level 1 analytics never writes points_ledger, events or module_progress (server-owned since A1).
const { from, updateProfiles, eqProfiles } = vi.hoisted(() => ({
  from: vi.fn(),
  updateProfiles: vi.fn(),
  eqProfiles: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({ supabase: { from } }))
vi.mock('@/store/authStore', () => ({ useAuthStore: { getState: vi.fn() } }))

import { useAuthStore } from '@/store/authStore'
import { recordLevelComplete, recordObjectiveOutcome } from './analytics'

const mockedGetState = vi.mocked(useAuthStore.getState)
const authState = (userId: string | null) =>
  ({ userId, orgId: 'org-1' }) as unknown as ReturnType<typeof useAuthStore.getState>

describe('Level 1 analytics (client)', () => {
  beforeEach(() => {
    eqProfiles.mockReset().mockResolvedValue({ error: null })
    updateProfiles.mockReset().mockReturnValue({ eq: eqProfiles })
    from.mockReset().mockImplementation((table: string) => {
      if (table === 'profiles') return { update: updateProfiles }
      throw new Error(`client must not touch ${table}`)
    })
    mockedGetState.mockReset()
  })

  it('only refreshes last_active when an objective resolves or the level ends', async () => {
    mockedGetState.mockReturnValue(authState('user-1'))

    recordObjectiveOutcome({ pointId: 1, outcome: 'completed', scoreDelta: 550 })
    recordObjectiveOutcome({ pointId: 6, outcome: 'failed', scoreDelta: -10, reason: 'plugged in USB' })
    recordLevelComplete({ status: 'completed', score: 940 })
    await Promise.resolve()

    expect(from.mock.calls.map(([t]) => t)).toEqual(['profiles', 'profiles', 'profiles'])
    expect(updateProfiles).toHaveBeenCalledWith({ last_active: expect.any(String) })
    expect(eqProfiles).toHaveBeenCalledWith('id', 'user-1')
  })

  it('does nothing when there is no authenticated user (local/anonymous play)', () => {
    mockedGetState.mockReturnValue(authState(null))
    recordObjectiveOutcome({ pointId: 1, outcome: 'completed', scoreDelta: 550 })
    expect(from).not.toHaveBeenCalled()
  })

  it('logs but does not throw when the last_active update fails', async () => {
    mockedGetState.mockReturnValue(authState('user-1'))
    eqProfiles.mockResolvedValue({ error: { message: 'boom' } })
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    expect(() => recordObjectiveOutcome({ pointId: 6, outcome: 'failed', scoreDelta: -10 })).not.toThrow()
    await Promise.resolve()
    await Promise.resolve()

    expect(errSpy).toHaveBeenCalledWith('[analytics] last_active update failed', { message: 'boom' })
    errSpy.mockRestore()
  })
})
