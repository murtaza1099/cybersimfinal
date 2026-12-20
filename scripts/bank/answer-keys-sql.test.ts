import { describe, expect, it } from 'vitest';
import { answerKeysSql, releaseAnswerKeys } from './answer-keys-sql';
import serverLevel1 from '../../supabase/functions/_shared/level1-packs.json';
import serverLevel2 from '../../supabase/functions/_shared/level2-packs.json';

describe('answerKeysSql (release runbook seed file)', () => {
  const sql = answerKeysSql([
    { attack_id: 'a-1', beat: 0, choice_key: 'a', grade: 'safe', outcome: "It's fine; 'quoted'" },
    { attack_id: 'a-1', beat: 1, choice_key: 'b', grade: 'unsafe', outcome: '' },
  ]);

  it('replaces every row in one transaction and checks the count', () => {
    expect(sql).toMatch(/^-- Generated/);
    expect(sql).toContain('begin;\ndelete from public.attack_answer_keys;');
    expect(sql).toContain("if n <> 2 then raise exception");
    expect(sql.trimEnd().endsWith('commit;')).toBe(true);
  });

  it('escapes single quotes and keeps beats as numbers', () => {
    expect(sql).toContain("('a-1', 0, 'a', 'safe', 'It''s fine; ''quoted''')");
    expect(sql).toContain("('a-1', 1, 'b', 'unsafe', '')");
  });
});

describe('releaseAnswerKeys (the rows W7 loads into production)', () => {
  const rows = releaseAnswerKeys();
  const ids = new Set(rows.map((r) => r.attack_id));

  it('has a key for every Level 1 event the server serves (l1-reset: main\'s six attacks)', () => {
    const roles = (serverLevel1 as { roles: Record<string, { events: { record: { id: string } }[] }> }).roles;
    for (const [role, pack] of Object.entries(roles)) {
      for (const e of pack.events) expect(ids.has(e.record.id), `${role}: ${e.record.id}`).toBe(true);
    }
  });

  it('has a key for every Level 2 scenario the server can compose (bank id)', () => {
    const roles = (serverLevel2 as unknown as { roles: Record<string, { scenarios: { bank: { bankId: string } }[] }> }).roles;
    for (const [role, pack] of Object.entries(roles)) {
      for (const s of pack.scenarios) expect(ids.has(s.bank.bankId), `${role}: ${s.bank.bankId}`).toBe(true);
    }
  });
});
