// Task A6: the player and org-admin dashboards show the server's Level 1 score, band and per-family skill.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Level1ResultSummary } from './Level1ResultSummary';
import { summarizeLevel1 } from '@/store/level1Summary';

afterEach(cleanup);

const session = summarizeLevel1([{ score: 730, completed_at: '2026-12-11T00:00:00Z', details: { version: 2, band: 'Proficient', events: [] } }]);
const legacy = summarizeLevel1([{ score: 940, completed_at: '2026-12-01T00:00:00Z', details: { version: 1, legacy: true, status: 'completed' } }]);

describe('Level1ResultSummary', () => {
  it('renders "730 / 1000 · Proficient" for a server session', () => {
    render(<Level1ResultSummary summary={session} skills={[]} />);
    expect(screen.getByTestId('level1-score').textContent).toBe('730 / 1000 · Proficient');
  });

  it('renders a v1 row (940) as the old version, not as a percentage of 1290', () => {
    const { container } = render(<Level1ResultSummary summary={legacy} skills={[]} />);
    expect(screen.getByTestId('level1-score').textContent).toContain('Level 1 (old version)');
    expect(container.textContent).not.toMatch(/%|1290|73|\/ ?1000/);
  });

  it('lists per-family accuracy, weakest first, only when there is any', () => {
    const skills = [
      { family: 'Removable media', correct: 0, total: 1, accuracy: 0 },
      { family: 'Payment fraud', correct: 2, total: 3, accuracy: 67 },
    ];
    render(<Level1ResultSummary summary={session} skills={skills} />);
    const rows = screen.getAllByTestId('family-row').map((r) => r.textContent);
    expect(rows).toEqual(['Removable media0 / 1 · 0%', 'Payment fraud2 / 3 · 67%']);
    cleanup();
    render(<Level1ResultSummary summary={session} skills={[]} />);
    expect(screen.queryByTestId('family-row')).toBeNull();
  });

  it('says Level 1 has not been played when there is no result', () => {
    render(<Level1ResultSummary summary={null} skills={[]} />);
    expect(screen.getByTestId('level1-score').textContent).toBe('Not played yet');
  });
});
