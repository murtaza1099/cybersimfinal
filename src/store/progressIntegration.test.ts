import { describe, expect, it, beforeEach } from 'vitest';
import { BADGES } from '@/data/mockData';
import { assembleEmployee, deriveLevel1Progress } from './dataStore';
import { LEGACY_LABEL, familyAccuracy, formatSessionScore, summarizeLevel1, type FamilyMap } from './level1Summary';
import { useSimulationStore } from './simulationStore';

describe('deriveLevel1Progress (pure)', () => {
  it('clamps counts and derives badges', () => {
    const d = deriveLevel1Progress({ score: 760, completedAttacks: 6, failedAttacks: 2 });
    expect(d.completedCount).toBe(6);
    expect(d.failedCount).toBe(2);
    // A6: no client-side percentage of a v1 score (v1 divided by 940 while its maximum was 1290).
    expect(d).not.toHaveProperty('normalizedScore');
    expect(d.earnedBadgeIds).toHaveLength(6);
    expect(d.earnedBadgeIds.every((id) => BADGES.some((b) => b.id === id))).toBe(true);
  });

  it('clamps completed attacks to the number of modules and floors negatives', () => {
    const d = deriveLevel1Progress({ score: -50, completedAttacks: 99, failedAttacks: -3 });
    expect(d.completedCount).toBe(7);
    expect(d.failedCount).toBe(0);
    expect(d.earnedBadgeIds).toHaveLength(7);
  });
});

describe('Level 1 session summary', () => {
  beforeEach(() => {
    useSimulationStore.setState({
      currentLevel: 1,
      modulesCleared: [],
      xp: 0,
    });
  });

  it('updates the session-level simulation summary without duplicating modules', () => {
    useSimulationStore.getState().completeLevel1({
      score: 500,
      status: 'completed',
      completedAttacks: 3,
      failedAttacks: 5,
    });
    useSimulationStore.getState().completeLevel1({
      score: 500,
      status: 'completed',
      completedAttacks: 3,
      failedAttacks: 5,
    });

    expect(useSimulationStore.getState().modulesCleared).toHaveLength(3);
    expect(useSimulationStore.getState().xp).toBe(500);
  });
});

// ── Task A6: dashboards read server results ───────────────────────────────────────────────────────
const v2 = (score: number, band: string, completed_at: string, events: { attackId: string; correct: boolean }[] = []) => ({
  score,
  completed_at,
  details: { version: 2, sessionId: 's-' + completed_at, role: 'finance', band, totalSeconds: 600, events: events.map((e, i) => ({ eventId: 'e' + i, grade: e.correct ? 'safe' : 'unsafe', points: 0, ...e })) },
});
const legacy = (score: number, completed_at: string) => ({
  score,
  completed_at,
  details: { version: 1, legacy: true, status: 'completed', completedAttacks: 7, failedAttacks: 0 },
});
const families: FamilyMap = {
  version: 1,
  ids: {
    'finance-ceo-wire': { bankId: 'finance-ceo-wire', family: 'Payment fraud' },
    'finance-u-usb-drop': { bankId: 'universal-usb-drop', family: 'Removable media' },
    'finance-u-courier': { bankId: 'universal-courier', family: 'Physical access' },
    'finance-u-tailgate': { bankId: 'universal-tailgate', family: 'Physical access' },
  },
};

describe('Level 1 summary from server results (A6)', () => {
  it('shows a session score out of 1000 with its band', () => {
    expect(formatSessionScore(730, 'Proficient')).toBe('730 / 1000 · Proficient');
    const s = summarizeLevel1([v2(730, 'Proficient', '2026-12-11T10:00:00Z')]);
    expect(s).toMatchObject({ kind: 'session', score: 730, band: 'Proficient', text: '730 / 1000 · Proficient' });
  });

  it('shows a v1 row as the old version, never as a percentage', () => {
    const s = summarizeLevel1([legacy(940, '2026-12-01T10:00:00Z')]);
    expect(s).toMatchObject({ kind: 'legacy', score: 940 });
    expect(s!.text).toContain(LEGACY_LABEL);
    expect(s!.text).toContain('940');
    expect(s!.text).not.toMatch(/%|\/ ?1290|\/ ?940|\/ ?1000/);
  });

  it('prefers the latest server session over any legacy row, and returns null with no results', () => {
    const rows = [legacy(940, '2026-12-12T00:00:00Z'), v2(410, 'Developing', '2026-12-10T00:00:00Z'), v2(820, 'Advanced', '2026-12-11T00:00:00Z')];
    expect(summarizeLevel1(rows)).toMatchObject({ kind: 'session', score: 820, band: 'Advanced' });
    expect(summarizeLevel1([])).toBeNull();
  });

  it('ignores a v2 row whose band is not a server band', () => {
    const s = summarizeLevel1([v2(730, 'Expert', '2026-12-11T00:00:00Z'), legacy(500, '2026-12-01T00:00:00Z')]);
    expect(s).toMatchObject({ kind: 'legacy', score: 500 });
  });

  it('joins per-event results to families.json for per-family accuracy (weakest first)', () => {
    const events = [
      { attackId: 'finance-ceo-wire', correct: true },
      { attackId: 'finance-u-usb-drop', correct: false },
      { attackId: 'finance-u-courier', correct: true },
      { attackId: 'finance-u-tailgate', correct: false },
      { attackId: 'unknown-id', correct: false },
    ];
    expect(familyAccuracy(events, families)).toEqual([
      { family: 'Removable media', correct: 0, total: 1, accuracy: 0 },
      { family: 'Physical access', correct: 1, total: 2, accuracy: 50 },
      { family: 'Payment fraud', correct: 1, total: 1, accuracy: 100 },
    ]);
    expect(familyAccuracy(events, { version: 0, ids: {} })).toEqual([]);
  });

  it('assembles an employee with the server summary and per-family skill of the latest session', () => {
    const emp = assembleEmployee(
      {
        id: 'u1', full_name: 'Zara Malik', email: null, org_id: 'o1', job_role: 'Accountant', age: null, gender: null,
        level: 2, xp: 730, status: 'active', last_active: null, access_key: null, module_progress: [], badges_earned: [],
        level1_results: [legacy(900, '2026-12-01T00:00:00Z'), v2(730, 'Proficient', '2026-12-11T00:00:00Z', [
          { attackId: 'finance-ceo-wire', correct: true }, { attackId: 'finance-u-usb-drop', correct: false },
        ])],
      },
      families,
    );
    expect(emp.level1Summary).toMatchObject({ kind: 'session', text: '730 / 1000 · Proficient' });
    expect(emp.skillByFamily.map((f) => f.family)).toEqual(['Removable media', 'Payment fraud']);
  });
});
