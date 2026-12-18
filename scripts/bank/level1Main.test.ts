// L1-RESET: Level 1 = main's six live attacks for every role, in main's order, through the v2 pack shape.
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
