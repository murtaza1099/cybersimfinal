// L1-RESET: Level 1 = main's six live attacks for every role, in main's order, through the v2 pack shape.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { conditionRefs, parseCondition } from '../../supabase/functions/_shared/conditions';
import { MAIN_LEVEL1, mainAnswerKeys, mainLevel1Pack } from './level1Main';
import { ROLES } from './validate';

const ROOT = join(__dirname, '..', '..');
const MAIN_ORDER = ['l1main-workstation', 'l1main-bank-text', 'l1main-helpdesk-call', 'l1main-usb-washroom', 'l1main-courier-door', 'l1main-admin-process'];

describe('Level 1 (main restore)', () => {
  it('every role gets the same six attacks in main\'s order', () => {
    for (const role of ROLES) {
      const pack = mainLevel1Pack(role);
      expect(pack.events.map((e) => e.eventId)).toEqual(MAIN_ORDER);
      expect(pack.events.every((e) => e.record.isAttack)).toBe(true);
      expect(pack.events.map((e) => e.slot)).toEqual(['A1', 'B', 'C', 'D', 'E', 'F']);
    }
  });

  it('the shipped packs are main\'s six for all six roles', () => {
    const shared = JSON.parse(readFileSync(join(ROOT, 'supabase/functions/_shared/level1-packs.json'), 'utf8'));
    expect(Object.keys(shared.roles).sort()).toEqual([...ROLES].sort());
    for (const role of ROLES) expect(shared.roles[role].events.map((e: { eventId: string }) => e.eventId)).toEqual(MAIN_ORDER);
  });

  it('has an answer key for every choice of every beat, and every action points at a choice', () => {
    const keys = mainAnswerKeys();
    for (const r of MAIN_LEVEL1) {
      r.beats.forEach((b, beat) => {
        for (const c of b.choices) expect(keys.find((k) => k.attack_id === r.id && k.beat === beat && k.choice_key === c.key)?.grade).toBeTruthy();
        for (const a of b.actions) expect(b.choices.map((c) => c.key)).toContain(a.choiceKey);
      });
    }
  });

  it('every attack has a safe path and an unsafe path', () => {
    for (const r of MAIN_LEVEL1) {
      expect(r.grades.flatMap((g) => Object.values(g))).toContain('safe');
      expect(r.grades.flatMap((g) => Object.values(g))).toContain('unsafe');
    }
  });

  it('chains continue on every key of the previous beat; dialogue replies name real actions', () => {
    for (const r of MAIN_LEVEL1) {
      r.beats.forEach((b, i) => {
        if (i > 0) {
          const refs = conditionRefs(parseCondition(b.condition!));
          expect(refs.every((a) => a.kind === 'beat')).toBe(true);
        }
        for (const n of b.dialogue?.nodes ?? []) for (const rep of n.replies) if (rep.action) expect(b.actions.map((a) => a.id)).toContain(rep.action);
      });
    }
  });

  it('no "TechCorp": the company comes from the session (org tokens)', () => {
    const text = JSON.stringify(MAIN_LEVEL1);
    expect(text).not.toMatch(/techcorp|techc0rp/i);
    expect(text).toContain('{{org.domain}}');
    expect(text).toContain('{{org.name}}');
  });
});

describe('attack text identical to main', () => {
  // main's Level 1 sources (branch main). Org tokens map back to main's hard-coded company for the comparison only.
  const FILES = ['config/attacks.ts', 'components/windows/apps/OutlookApp.tsx', 'components/windows/apps/BrowserApp.tsx', 'components/windows/apps/FakeDefenderApp.tsx',
    'components/windows/apps/FileExplorerApp.tsx', 'components/android/apps/MessagesApp.tsx', 'components/android/apps/DialerApp.tsx', 'App.tsx']
  let main = '';
  try {
    main = FILES.map((f) => execSync(`git show main:src/pages/Level1/${f}`, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })).join('\n')
      + execSync('git show main:src/pages/Level1/config/attacks.ts', { cwd: ROOT, encoding: 'utf8' });
  } catch { /* no git history: skipped below */ }
  const back = (t: string) => t.replace(/\{\{org\.lookalike_domain\}\}/g, 'techc0rp-hq.com').replace(/\{\{org\.domain\}\}/g, 'techcorp.com').replace(/\{\{org\.name\}\}/g, 'TechCorp');
  const norm = (t: string) => t.replace(/\\'/g, "'").replace(/&amp;/g, '&').replace(/<\/?b>/g, '').replace(/\s+/g, ' ').trim();
  // The v2 PC's and phone's own button names (interface, kept from v2), not scenario text.
  const INTERFACE = new Set(['Junk', 'Block sender', 'Delete', 'Archive', 'Report', 'Close', 'Close tab', 'Send to IT Service Desk', 'Thanks, received.', 'Block number']);
  // Lines put together from main's separate on-screen pieces (same words, one line on the v2 screen).
  const COMPOSED = new Set([
    'Premium Protection · $29.99 / year',
    'Courier · DHL Express', 'DHL Express Delivery · Server Components — Handle with care',
  ]);

  it.skipIf(!main)('every line the player reads or hears comes from main', () => {
    const missing: string[] = [];
    const source = norm(main);
    for (const r of MAIN_LEVEL1) {
      const texts = [r.setting, r.message, ...r.beats.flatMap((b) => {
        const a = b.artifact as Record<string, string>;
        const labels = b.actions.map((x) => x.label).filter((l) => !INTERFACE.has(l) && !(/^Open /.test(l)));
        return [a.subject, a.body, a.finePrint, ...(b.dialogue?.nodes ?? []).flatMap((n) => [n.text, ...n.replies.map((x) => x.text)]), ...labels];
      })];
      for (const t of texts) for (const line of (t ?? '').split('\n')) {
        const l = norm(back(line));
        if (!l || COMPOSED.has(l) || source.includes(l)) continue;
        // a Task Manager row is main's process table, one row per line
        if (r.id === 'l1main-admin-process' && /^[\w.]+\.exe · PID \d+/.test(l)) continue;
        missing.push(`${r.id}: ${l}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
