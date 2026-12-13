// Task A6 (and the A1 rule): the browser never writes results, points, progress or badges. Every write
// goes through an Edge Function with the service role (level2_results / level2_sessions: level2-shift, Task D3).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const PROTECTED = ['points_ledger', 'level1_results', 'module_progress', 'badges_earned', 'events', 'level2_results', 'level2_sessions'];
const WRITE = new RegExp(String.raw`from\(\s*['"\x60](${PROTECTED.join('|')})['"\x60]\s*\)\s*\.(insert|upsert|update|delete)\(`, 'g');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe('no client writes to server-owned tables', () => {
  it('the pattern catches a write split over lines', () => {
    expect("supabase\n  .from('points_ledger')\n  .insert(row)".match(WRITE)).toHaveLength(1);
    expect("supabase.from('points_ledger').select('delta')".match(WRITE)).toBeNull();
  });

  it('no file under src/ inserts, upserts, updates or deletes them', () => {
    const hits = sources('src').flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(WRITE)].map((m) => `${file}: ${m[1]}.${m[2]}`),
    );
    expect(hits).toEqual([]);
  });
});
