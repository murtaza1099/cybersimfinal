// Task A5: after A1 the browser may not write Level 1 results. v1 hands its final result to the
// level1-session/legacy-result Edge Function, which re-checks it and writes with the service role.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { invoke, from } = vi.hoisted(() => ({ invoke: vi.fn(), from: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { functions: { invoke }, from } }));

import { useDataStore } from './dataStore';

describe('completeLevel1 (v1)', () => {
  beforeEach(() => {
    invoke.mockReset();
    from.mockReset();
    useDataStore.setState({ refreshEmployee: vi.fn(async () => {}) } as never);
  });

  it('sends the result to legacy-result and writes no table itself', async () => {
    invoke.mockResolvedValue({ data: { ok: true }, error: null });
    const result = { score: 620, status: 'completed' as const, completedAttacks: 5, failedAttacks: 1, completedAt: '2026-12-11T10:00:00.000Z' };
    await useDataStore.getState().completeLevel1('emp-1', result);
    expect(invoke).toHaveBeenCalledWith('level1-session/legacy-result', { method: 'POST', body: result });
    expect(from).not.toHaveBeenCalled();
    expect(useDataStore.getState().refreshEmployee).toHaveBeenCalledWith('emp-1');
  });

  it('throws when the server refuses, so the route shows "could not be saved"', async () => {
    invoke.mockResolvedValue({ data: null, error: new Error('Edge Function returned a non-2xx status code') });
    await expect(useDataStore.getState().completeLevel1('emp-1', { score: 1, status: 'failed' })).rejects.toThrow();
  });
});

describe('legacy-result rules match the v1 client', () => {
  it('uses the same module order and badges as mockData', async () => {
    const { V1_MODULES, V1_BADGES } = await import('../../supabase/functions/level1-session/handlers');
    const { ATTACK_MODULES, BADGES } = await import('@/data/mockData');
    expect([...V1_MODULES]).toEqual(ATTACK_MODULES.map((m) => m.id));
    expect([...V1_BADGES]).toEqual(ATTACK_MODULES.map((m) => BADGES.find((b) => b.module === m.id)!.id));
  });
});
