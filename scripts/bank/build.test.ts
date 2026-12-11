// Task B4: build Level 1 / Level 2 packs, families.json and answer keys from the approved bank.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { validateRoleTemplate } from '../../src/pages/Level2/level2Contract';
import { BLUEPRINT_PATH, RECORDS_DIR, buildBank, loadBlueprint, loadRecords, type Blueprint, type BuildResult, type Rec } from './build';
import { ROLES } from './validate';

const ROOT = join(__dirname, '..', '..');
const SLOTS = ['A1', 'A2', 'A3', 'A4', 'A5', 'B', 'C', 'D', 'E', 'F'];
const UNIVERSAL = ['A1', 'A3', 'A5', 'D', 'E'];

let records: Rec[];
let blueprint: Blueprint;
let out: BuildResult;
const byId = (id: string) => records.find((r) => r.id === id)!;
const fullyUnsafe = (r: Rec) => r.beats[0].choices.filter((c: Rec) => c.grade === 'unsafe' && !c.halfRight).map((c: Rec) => c.key);
const slotRecord = (role: string, slot: string) =>
  records.find((r) => r.isAttack && r.bank.level1Slot === slot && (r.bank.scope === 'universal' || r.bank.roles.includes(role)))!;

beforeAll(() => {
  records = loadRecords(RECORDS_DIR);
  blueprint = loadBlueprint(BLUEPRINT_PATH);
  out = buildBank(records, blueprint);
});

describe('build: whole bank', () => {
  it('builds the approved bank without errors', () => {
    expect(out.errors).toEqual([]);
  });

  it('answer keys: one row per choice of every beat of every approved record, unique, bank partial → partial', () => {
    const total = records.reduce((n, r) => n + r.beats.reduce((m: number, b: Rec) => m + b.choices.length, 0), 0);
    expect(out.answerKeys).toHaveLength(total);
    expect(new Set(out.answerKeys.map((k) => `${k.attack_id}#${k.beat}#${k.choice_key}`)).size).toBe(total);
    const half = out.answerKeys.find((k) => k.attack_id === 'it-admin-pc-alert' && k.beat === 0 && k.choice_key === 'c');
    expect(half?.grade).toBe('partial');
    expect(out.answerKeys.every((k) => ['safe', 'partial', 'unsafe', 'overcautious'].includes(k.grade))).toBe(true);
  });
});

describe('build: Level 1', () => {
  it('every role has slots A1–F exactly once', () => {
    for (const role of ROLES) {
      const slots = out.level1[role].events.map((e) => e.slot).filter(Boolean);
      expect([...slots].sort()).toEqual([...SLOTS].sort());
    }
  });

  it('universal slots are identical across roles', () => {
    for (const slot of UNIVERSAL) {
      const ids = ROLES.map((role) => out.level1[role].events.find((e) => e.slot === slot)!.record.id);
      expect(new Set(ids).size).toBe(1);
    }
  });

  it('difficulty per role is 4 low · 4 medium · 2 high', () => {
    for (const role of ROLES) {
      const d = out.level1[role].events.filter((e) => e.slot).map((e) => e.record.difficulty);
      expect(d.filter((x) => x === 'low')).toHaveLength(4);
      expect(d.filter((x) => x === 'medium')).toHaveLength(4);
      expect(d.filter((x) => x === 'high')).toHaveLength(2);
    }
  });

  it('has no grade, outcome or halfRight anywhere', () => {
    const text = JSON.stringify(out.level1);
    expect(text).not.toMatch(/"(grade|outcome|halfRight)"/);
  });

  it('keeps world tokens unresolved and drops the bank block', () => {
    const text = JSON.stringify(out.level1.finance);
    expect(text).toContain('{{org.name}}');
    expect(text).not.toContain('"bank"');
  });

  it('chain beats get condition { after: previous } from the previous beat\'s endsChain:false choices', () => {
    const e = out.level1.general.events.find((x) => x.slot === 'E')!;
    expect(e.record.beats[0].condition).toBeUndefined();
    expect(e.record.beats[1].condition).toEqual({ after: 'previous', choiceKeys: ['b'] });
    const c = out.level1.general.events.find((x) => x.slot === 'C')!;
    expect(c.record.beats[1].condition).toEqual({ after: 'previous', choiceKeys: ['a', 'b', 'c'] });
  });

  it('slot F: beat 0 after A4, beat 1 after D, each on that slot\'s fully unsafe choices; the twin is `otherwise`', () => {
    const d = fullyUnsafe(slotRecord('general', 'D'));
    for (const role of ROLES) {
      const f = out.level1[role].events.find((x) => x.slot === 'F')!;
      const a4 = fullyUnsafe(slotRecord(role, 'A4'));
      expect(a4.length).toBeGreaterThan(0);
      expect(f.record.beats[0].condition).toEqual({ after: 'A4', choiceKeys: a4 });
      expect(f.record.beats[1].condition).toEqual({ after: 'D', choiceKeys: d });
      expect(f.otherwise?.id).toBe(`${f.record.id}-twin`);
      expect(f.otherwise?.isAttack).toBe(false);
    }
  });

  it('it slot F triggers on A4 = b (ran the script), not a', () => {
    const f = out.level1.it.events.find((x) => x.slot === 'F')!;
    expect(f.record.beats[0].condition).toEqual({ after: 'A4', choiceKeys: ['b'] });
  });

  it('each role has 4–6 legit events: approved twins of attacks NOT in that role\'s Level 1 slots, so no item appears twice', () => {
    for (const role of ROLES) {
      const slotIds = new Set(out.level1[role].events.filter((e) => e.slot).flatMap((e) => [e.record.id, e.otherwise?.id]));
      const legit = out.level1[role].events.filter((e) => e.slot === null);
      expect(legit.length).toBeGreaterThanOrEqual(4);
      expect(legit.length).toBeLessThanOrEqual(6);
      // Slot F's `otherwise` is the F attack's own twin and plays instead of it, so each event counts once.
      const pairs = out.level1[role].events.map((e) => e.record.id.replace(/-twin$/, ''));
      expect(new Set(pairs).size, `${role}: an attack/twin pair appears twice`).toBe(pairs.length);
      for (const e of legit) {
        const twin = byId(e.record.id);
        expect(twin.isAttack).toBe(false);
        expect(twin.bank.status).toBe('approved');
        expect(slotIds.has(twin.bank.twinOf), `${role}: ${twin.id} is a twin of a slot attack`).toBe(false);
        expect(twin.bank.scope === 'universal' || twin.bank.roles.includes(role)).toBe(true);
        expect(e.eventId).toBe(twin.id);
      }
    }
  });

  it('legit twins play on their own channel, which is a Level 1 place', () => {
    for (const role of ROLES) {
      const places = new Set(out.level1[role].events.filter((e) => e.slot).flatMap((e) => e.record.beats.map((b) => b.host)));
      for (const e of out.level1[role].events.filter((x) => x.slot === null)) {
        e.record.beats.forEach((b, i) => {
          expect(b.host).toBe(byId(e.record.id).beats[i].host);
          expect(places.has(b.host), `${role}: ${e.eventId} on ${b.host}`).toBe(true);
        });
      }
    }
  });

  it('a legit twin of a slot attack is a build error', () => {
    const bp = structuredClone(blueprint);
    bp.roles.finance.legit[0] = { twin: 'finance-card-fraud-text-twin', at: '09:30' };
    expect(buildBank(records, bp).errors).toContain('Level 1 finance legit: finance-card-fraud-text-twin is a twin of slot attack finance-card-fraud-text');
  });

  it('events are in time order, at distinct times, all before 12:00', () => {
    for (const role of ROLES) {
      const times = out.level1[role].events.map((e) => e.record.beats[0].when!);
      expect(times).toEqual([...times].sort());
      expect(new Set(times).size).toBe(times.length);
      expect(times.every((t) => /^(0\d|1[01]):[0-5]\d$/.test(t))).toBe(true);
    }
  });

  it('a retimed twin moves its recent in-text times with it (setting and beats)', () => {
    // universal-password-expiry-notice-twin: 16:50 → 09:30 (−440 min).
    const e = out.level1.finance.events.find((x) => x.eventId === 'universal-password-expiry-notice-twin')!;
    expect(e.record.beats[0].when).toBe('09:30');
    expect(e.record.setting).toContain('09:30');
    expect(JSON.stringify(e.record)).not.toContain('16:50');
    // Times up to 1 h after move too: "expires today at 17:00" (10 min after) becomes 09:40.
    expect(JSON.stringify(e.record)).toContain('expires today at 09:40');
    // A meeting "in five minutes" keeps its start and end: 14:00–14:20 at 13:55 → 11:35–11:55 at 11:30.
    const cal = JSON.stringify(out.level1.hr.events.find((x) => x.eventId === 'universal-calendar-invite-lure-twin')!.record);
    expect(cal).toContain('briefing (confidential), 11:35');
    expect(cal).not.toMatch(/14:00|14:20/);
  });

  it('_shared/level1-packs.json equals content/build/level1/<role>.json and the fresh build', () => {
    const shared = JSON.parse(readFileSync(join(ROOT, 'supabase/functions/_shared/level1-packs.json'), 'utf8'));
    expect(Object.keys(shared.roles).sort()).toEqual([...ROLES].sort());
    for (const role of ROLES) {
      const file = JSON.parse(readFileSync(join(ROOT, `content/build/level1/${role}.json`), 'utf8'));
      expect(shared.roles[role]).toEqual(file);
      expect(file).toEqual(JSON.parse(JSON.stringify(out.level1[role])));
    }
  });
});

describe('build: Level 2', () => {
  it('every role pack passes validateRoleTemplate and keeps tokens', () => {
    for (const role of ROLES) {
      expect(validateRoleTemplate(out.level2[role], role)).toBeNull();
      expect(JSON.stringify(out.level2[role])).toContain('{{');
    }
  });

  it('universal records are emitted as <role>-u-<slug>; role records keep their id', () => {
    const ids = out.level2.hr.scenarios.map((s) => s.id);
    expect(ids).toContain('hr-u-glass-door-tailgate');
    expect(ids).toContain('hr-u-glass-door-tailgate-twin');
    expect(ids).toContain('hr-friday-deposit-change');
    expect(ids.some((id) => id.startsWith('universal-'))).toBe(false);
    expect(ids.some((id) => id.startsWith('finance-'))).toBe(false);
  });

  it('bank references point at emitted ids in the same pack; the bank block stays (status, spoofedCallerId)', () => {
    const s = out.level2.hr.scenarios.find((x) => x.id === 'hr-u-glass-door-tailgate')!;
    expect(s.bank.status).toBe('approved');
    expect(s.bank.bankId).toBe('universal-glass-door-tailgate');
    expect(s.bank.twinId).toBe('hr-u-glass-door-tailgate-twin');
    expect(s.bank.reviewNotes).toBeUndefined();
    const ids = new Set(out.level2.hr.scenarios.map((x) => x.id));
    for (const x of out.level2.hr.scenarios) {
      for (const f of ['twinId', 'twinOf', 'onWrong', 'onRight', 'onWrongFallback', 'onRightFallback'] as const) {
        const v = x.bank[f];
        if (!v) continue;
        // A reference into the pack uses the emitted id; one to a Level-1-only record (pc.popup) keeps its bank id
        // and is reported.
        if (!ids.has(v)) expect(out.flags).toContain(`Level 2 hr: ${x.id} bank.${f} = ${v} is Level 1 only (not in the pack); the composer uses the fallback`);
      }
    }
  });

  it('families.json maps every emitted id (Level 1 and Level 2) back to its bank id and family', () => {
    const emitted = [
      ...ROLES.flatMap((r) => out.level1[r].events.flatMap((e) => [e.record.id, e.otherwise?.id].filter(Boolean) as string[])),
      ...ROLES.flatMap((r) => out.level2[r].scenarios.map((s) => s.id)),
    ];
    for (const id of emitted) {
      const f = out.families.ids[id];
      expect(f, id).toBeDefined();
      expect(byId(f.bankId)).toBeDefined();
      expect(f.family).toBe(byId(f.bankId).familyLabel);
    }
    expect(out.families.ids['exec-u-found-usb-lift']).toMatchObject({ bankId: 'universal-found-usb-lift' });
    const disk = JSON.parse(readFileSync(join(ROOT, 'content/build/families.json'), 'utf8'));
    expect(disk).toEqual(JSON.parse(JSON.stringify(out.families)));
  });

  it('Level-1-only host pc.popup never appears in a Level 2 pack', () => {
    for (const role of ROLES) expect(JSON.stringify(out.level2[role])).not.toContain('pc.popup');
  });

  it('tier and int difficulty come from bank difficulty: low→1, medium→2, high→4', () => {
    const want: Record<string, number> = { low: 1, medium: 2, high: 4 };
    for (const s of out.level2.it.scenarios) {
      expect(s.tier).toBe(want[s.bank.difficulty]);
      expect(s.difficulty).toBe(want[s.bank.difficulty]);
    }
  });

  it('flat medium/trigger/choices mirror beat 0, and legit scenarios carry no lever', () => {
    for (const s of out.level2.finance.scenarios) {
      expect(s.medium).toBe(s.beats[0].medium);
      expect(s.trigger).toBe(s.beats[0].trigger);
      expect(s.choices).toEqual(s.beats[0].choices);
      if (!s.isAttack) { expect(s.leverTag).toBe(''); expect(s.leverLine).toBe(''); }
    }
  });

  it('a bank partial choice is emitted as grade unsafe + halfRight', () => {
    const recs = structuredClone(records);
    const r = recs.find((x) => x.id === 'universal-glass-door-tailgate')!;
    const c = r.beats[0].choices.find((x: Rec) => x.grade === 'unsafe')!;
    c.grade = 'partial'; c.halfRight = false;
    const res = buildBank(recs, blueprint);
    const s = res.level2.it.scenarios.find((x) => x.id === 'it-u-glass-door-tailgate')!;
    const e = s.beats[0].choices.find((x: Rec) => x.key === c.key)!;
    expect(e).toMatchObject({ grade: 'unsafe', halfRight: true });
    expect(res.answerKeys.find((k) => k.attack_id === r.id && k.beat === 0 && k.choice_key === c.key)?.grade).toBe('partial');
  });

  it('matches the files on disk', () => {
    for (const role of ROLES) {
      const disk = JSON.parse(readFileSync(join(ROOT, `content/attack-bank/build/level2/${role}.json`), 'utf8'));
      expect(disk).toEqual(JSON.parse(JSON.stringify(out.level2[role])));
    }
  });
});

describe('build: rules', () => {
  it('a role without a blueprint throws', () => {
    const bp = structuredClone(blueprint);
    delete bp.roles.hr;
    expect(() => buildBank(records, bp)).toThrow('Missing Level 1 blueprint for role "hr"');
  });

  it('only approved records are built', () => {
    const recs = structuredClone(records);
    recs.find((x) => x.id === 'universal-glass-door-tailgate')!.bank.status = 'draft';
    const res = buildBank(recs, blueprint);
    expect(res.level2.hr.scenarios.map((s) => s.id)).not.toContain('hr-u-glass-door-tailgate');
    expect(res.answerKeys.some((k) => k.attack_id === 'universal-glass-door-tailgate')).toBe(false);
  });

  it('an F review note that names a different A4 choice than the data is an error', () => {
    const recs = structuredClone(records);
    const f = recs.find((x) => x.id === 'finance-admin-pc-alert')!;
    f.bank.reviewNotes = f.bank.reviewNotes.map((n: string) => n.replace('A4 was a', 'A4 was c'));
    expect(buildBank(recs, blueprint).errors).toContain('F condition differs from reviewNotes: finance-admin-pc-alert says A4 = c, data says a');
  });

  it('a beat whose condition exists only in reviewNotes is an error unless the blueprint accepts the gap', () => {
    const recs = structuredClone(records);
    const r = recs.find((x) => x.id === 'universal-glass-door-tailgate')!;
    for (const c of r.beats[0].choices) c.endsChain = true;
    const bp = structuredClone(blueprint);
    bp.acceptedConditionGaps = {};
    expect(buildBank(recs, bp).errors).toContain('Condition only in reviewNotes: universal-glass-door-tailgate');
    bp.acceptedConditionGaps['universal-glass-door-tailgate'] = 'test';
    const res = buildBank(recs, bp);
    expect(res.errors).not.toContain('Condition only in reviewNotes: universal-glass-door-tailgate');
    expect(res.flags.some((f) => f.startsWith('Condition only in reviewNotes (accepted): universal-glass-door-tailgate'))).toBe(true);
  });

  it('supportingData trigger.condition becomes a condition and never reaches the player', () => {
    const recs = structuredClone(records);
    const f = recs.find((x) => x.id === 'hr-admin-pc-alert')!;
    f.beats[1].supportingData.push({ key: 'trigger.condition', label: '', value: 'D:a,b' });
    const res = buildBank(recs, blueprint);
    const e = res.level1.hr.events.find((x) => x.slot === 'F')!;
    expect(e.record.beats[1].condition).toEqual({ after: 'D', choiceKeys: ['a', 'b'] });
    expect(JSON.stringify(res.level1.hr)).not.toContain('trigger.condition');
  });
});
