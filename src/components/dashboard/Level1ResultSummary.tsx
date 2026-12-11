import type { FamilyAccuracy, Level1Summary } from '@/store/level1Summary';

/**
 * Task A6: Level 1 result as the server recorded it — "730 / 1000 · Proficient" for a server session,
 * "Level 1 (old version) · 940 points" for a v1 row — plus per-family accuracy of the latest session.
 */
export function Level1ResultSummary({ summary, skills }: { summary: Level1Summary | null; skills: FamilyAccuracy[] }) {
  return (
    <div className="space-y-3 max-w-md">
      <div>
        <span className="block font-display text-sm tracking-wider text-text-muted">LEVEL 1 RESULT</span>
        <p
          data-testid="level1-score"
          className={`font-mono text-sm ${summary?.kind === 'session' ? 'text-cyan' : 'text-text-secondary'}`}
        >
          {summary ? summary.text : 'Not played yet'}
        </p>
      </div>
      {skills.length > 0 && (
        <div>
          <span className="block font-display text-sm tracking-wider text-text-muted mb-1.5">SKILL BY ATTACK TYPE</span>
          <ul className="space-y-1.5">
            {skills.map((s) => (
              <li key={s.family} data-testid="family-row" className="flex items-center gap-3 text-sm">
                <span className="flex-1 text-text-primary">{s.family}</span>
                <span className={`font-mono ${s.accuracy >= 70 ? 'text-green' : s.accuracy >= 40 ? 'text-amber' : 'text-red'}`}>
                  {s.correct} / {s.total} · {s.accuracy}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
