import { describe, expect, it } from 'vitest';
import { hasLevel2Access } from './level2Access';

describe('hasLevel2Access', () => {
  it('unlocks a completed Level 1 run even when one threat was missed', () => {
    const completedWithMiss = { status: 'completed', failedAttacks: 1 };
    expect(hasLevel2Access({ level: 1, level1Result: completedWithMiss })).toBe(true);
  });

  it('accepts an already promoted profile', () => {
    expect(hasLevel2Access({ level: 2 })).toBe(true);
  });

  it('keeps unfinished and failed runs locked', () => {
    expect(hasLevel2Access({ level: 1, level1Result: { status: 'failed' } })).toBe(false);
    expect(hasLevel2Access({ level: 1, level1Result: { status: 'in-progress' } })).toBe(false);
    expect(hasLevel2Access({ level: 1 })).toBe(false);
    expect(hasLevel2Access()).toBe(false);
  });
});
