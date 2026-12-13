import { describe, expect, it } from 'vitest';
import { answerKeysSql } from './answer-keys-sql';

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
