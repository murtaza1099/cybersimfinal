// Task B1: attack bank validator. One fixture per rule, each asserting its exact message.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateBank, validateRecords, type Entry } from './validate';
import { schemaErrors, HOSTS, LEVERS, STATUSES, LEVEL1_SLOTS, PAGE_TEMPLATES, GRADES } from '../../content/attack-bank/schema';

const BANK = 'content/attack-bank';
const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const clone = <T>(x: T): T => structuredClone(x);
type Rec = any;

const gold: Rec = read(`${BANK}/examples/gold.json`);
const G = gold.id as string;
const ATTACK: Rec = read(`${BANK}/records/universal-shared-plan-session-theft.json`);
const TWIN: Rec = read(`${BANK}/records/universal-shared-plan-session-theft-twin.json`);
const T = TWIN.id as string;

/** Single-record rules only: gold sits under examples/, so cross-reference rules are skipped. */
const one = (r: Rec) => validateRecords([{ file: `${BANK}/examples/${r.id}.json`, record: r }], { final: false }).errors;
/** A pair under records/: cross-reference rules apply. */
const pair = (a: Rec, t: Rec) =>
  validateRecords([{ file: `${BANK}/records/${a.id}.json`, record: a }, { file: `${BANK}/records/${t.id}.json`, record: t }], { final: false }).errors;
const withGold = (edit: (r: Rec) => void) => { const r = clone(gold); edit(r); return one(r); };

describe('the real bank', () => {
  it('all 200 approved records pass every rule, including --final', () => {
    const { errors, stats } = validateBank(`${BANK}/records`, { final: true });
    expect(errors).toEqual([]);
    expect(stats).toMatchObject({ records: 200, attacks: 100, twins: 100, approved: 200 });
  });

  it('gold.json passes every single-record rule (cross-references skipped under examples/)', () => {
    expect(validateBank(`${BANK}/examples`, { final: false }).errors).toEqual([]);
  });

  it('the Unity build ships exactly the bank packs minus its exclusions, and every scenario loads against the schema', () => {
    const dir = 'public/level2/StreamingAssets/Packs';
    const gate = read(`${BANK}/unity-gate.json`).roles as Record<string, { excluded: string[] }>;
    const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
    expect(files.map((f) => f.replace('.json', '')).sort()).toEqual(Object.keys(gate).sort());
    const scenarios = files.flatMap((f) => {
      const role = f.replace('.json', '');
      const shipped = read(join(dir, f)).scenarios as Rec[];
      // Proposed CAPTCHA records are Unity-only until they are approved into the bank (unityGate.ts).
      const proposed = (id: string) => id.startsWith(`${role}-captcha-`) || id.startsWith(`${role}-u-captcha-`);
      const bank = (read(`${BANK}/build/level2/${f}`).scenarios as Rec[]).map((r) => r.id).filter((id) => !gate[role].excluded.includes(id));
      expect(shipped.map((r) => r.id).filter((id) => !proposed(id)).sort(), role).toEqual(bank.sort());
      return shipped;
    });
    const stub = {
      status: 'draft', scope: 'universal', difficulty: 'low', lever: 'none', family: 'imported', channels: ['pc.mail'],
      references: [{ label: 'stub', url: 'https://example.com/a', primary: true }, { label: 'stub', url: 'https://example.com/b', primary: false }],
      whyThisRole: '',
    };
    const failures = scenarios.flatMap((s) => schemaErrors({ ...s, bank: stub }).map((e) => `${s.id}: ${e}`));
    expect(failures).toEqual([]);
  });
});

describe('schema mirror', () => {
  const json = read(`${BANK}/attack.schema.json`);
  it('uses the JSON schema enums and required lists', () => {
    expect([...HOSTS]).toEqual(json.$defs.host.enum);
    expect([...LEVERS]).toEqual(json.$defs.bank.properties.lever.enum);
    expect([...STATUSES]).toEqual(json.$defs.bank.properties.status.enum);
    expect([...LEVEL1_SLOTS]).toEqual(json.$defs.bank.properties.level1Slot.enum.filter((x: unknown) => x !== null));
    expect([...PAGE_TEMPLATES]).toEqual(json.$defs.beat.properties.page.properties.template.enum);
    expect([...GRADES]).toEqual(json.$defs.beat.properties.choices.items.properties.grade.enum);
  });

  it('reports a schema error with its path', () => {
    const errs = withGold((r) => { r.beats[0].host = 'fax'; });
    expect(errs.some((e) => e.startsWith(`${G}: schema: beats.0.host: `))).toBe(true);
  });

  it('rejects unknown bank fields and a role scope without roles', () => {
    expect(withGold((r) => { r.bank.colour = 'red'; }).some((e) => e.startsWith(`${G}: schema: bank: Unrecognized key(s) in object: 'colour'`))).toBe(true);
    expect(withGold((r) => { r.bank.scope = 'role'; }).some((e) => e.startsWith(`${G}: schema: bank.roles: `))).toBe(true);
  });
});

describe('single-record rules', () => {
  it('exactly one safe choice per beat', () => {
    expect(withGold((r) => { r.beats[0].choices[0].grade = 'safe'; })).toContain(`${G}: beat 0: 2 safe choices (exactly one required)`);
  });

  it('every choice key is bound by an action or dialogue reply', () => {
    expect(withGold((r) => { r.beats[0].actions = r.beats[0].actions.filter((a: Rec) => a.choiceKey !== 'b'); r.beats[0].actions.push({ ...r.beats[0].actions[0], id: 'x' }); }))
      .toContain(`${G}: beat 0: choice b is bound by no action or dialogue reply`);
    expect(withGold((r) => { r.beats[0].actions[0].choiceKey = 'd'; })).toContain(`${G}: beat 0: action open-link binds d, which is not a choice`);
  });

  it('controls come from the action vocabulary', () => {
    expect(withGold((r) => { r.beats[0].actions[0].control = 'mail.burn'; })).toContain(`${G}: beat 0: control mail.burn is not in the action vocabulary`);
  });

  it('checks never decide: a neutral control or an official-line dial may not be bound', () => {
    expect(withGold((r) => { r.beats[0].actions[0].control = 'mail.headers'; })).toContain(`${G}: beat 0: neutral control mail.headers decides choice a`);
    expect(withGold((r) => { Object.assign(r.beats[0].actions[0], { control: 'phone.dial', arg: '5550141' }); }))
      .toContain(`${G}: beat 0: neutral control phone.dial 5550141 decides choice a`);
  });

  it('the safe path has at least 2 distinct acts', () => {
    expect(withGold((r) => { r.beats[0].actions = r.beats[0].actions.filter((a: Rec) => a.id !== 'block'); }))
      .toContain(`${G}: beat 0: safe path has 1 distinct act (needs 2)`);
  });

  it('length is no tell: the safe choice text and the safe action label are never the single longest', () => {
    expect(withGold((r) => { r.beats[0].choices[2].text = 'x'.repeat(70); })).toContain(`${G}: beat 0: safe choice text is the single longest`);
    expect(withGold((r) => { r.beats[0].actions[2].label = 'x'.repeat(80); })).toContain(`${G}: beat 0: safe action label is the single longest`);
  });

  it('dialogue replies are at most 90 characters and point at real nodes and actions', () => {
    const dlg = (replies: Rec[]) => (r: Rec) => { r.beats[0].dialogue = { start: 'n1', nodes: [{ id: 'n1', speaker: 'Sam', text: 'Hi', replies }] }; };
    // 90 characters as written (schema-valid), 94 once {{org.domain}} is filled in.
    const long = `${'y'.repeat(76)}{{org.domain}}`;
    expect(withGold(dlg([{ text: long, action: 'report' }]))).toContain(`${G}: beat 0: dialogue reply longer than 90 characters: "${'y'.repeat(40)}…"`);
    expect(withGold(dlg([{ text: 'y'.repeat(91), action: 'report' }])).some((e) => e.startsWith(`${G}: schema: beats.0.dialogue.nodes.0.replies.0.text: `))).toBe(true);
    expect(withGold(dlg([{ text: 'ok', action: 'ghost' }]))).toContain(`${G}: beat 0: dialogue reply action ghost does not exist`);
    expect(withGold(dlg([{ text: 'ok', next: 'zz' }]))).toContain(`${G}: beat 0: dialogue reply next zz is not a node`);
  });

  it('every browser.page.action has a button on the page', () => {
    expect(withGold((r) => { Object.assign(r.beats[0].actions[0], { control: 'browser.page.action', arg: 'install', label: 'Install' }); }))
      .toContain(`${G}: beat 0: browser.page.action install has no page button (actionId or caption "Install")`);
  });

  it('every work.action names a record and one of its buttons', () => {
    expect(withGold((r) => { Object.assign(r.beats[0].actions[0], { control: 'work.action', arg: 'PO-1.pay' }); }))
      .toContain(`${G}: beat 0: work.action PO-1.pay: no record PO-1`);
    expect(withGold((r) => { Object.assign(r.beats[0].actions[0], { control: 'work.action', arg: 'shared-drive.pay' }); }))
      .toContain(`${G}: beat 0: work.action shared-drive.pay: record shared-drive has no "pay" button`);
  });

  it('at least 2 references, at least 1 primary', () => {
    expect(withGold((r) => { r.bank.references.forEach((x: Rec) => { x.primary = false; }); }))
      .toContain(`${G}: needs at least 2 references with at least 1 primary`);
  });

  it('no forbidden words in player-visible text', () => {
    expect(withGold((r) => { r.beats[0].artifact.body = 'This is not a scam.'; })).toContain(`${G}: forbidden word "scam" in beats.0.artifact.body`);
    expect(withGold((r) => { r.setting = 'URGENT: read now'; })).toContain(`${G}: forbidden word "URGENT" in setting`);
    expect(withGold((r) => { r.beats[0].notification = 'Dear customer, hello'; })).toContain(`${G}: forbidden word "Dear customer" in beats.0.notification`);
    // Lower-case "urgent" is ordinary text; internal fields (familyId, debrief) are not checked.
    expect(withGold((r) => { r.setting = 'an urgent request'; r.familyLabel = 'phishing'; })).toEqual([]);
  });

  it('tokens only from the world bible list; never single-brace', () => {
    expect(withGold((r) => { r.setting = 'Hi {{org.ceo}}'; })).toContain(`${G}: unknown token {{org.ceo}}`);
    expect(withGold((r) => { r.setting = 'Hi {org.name}'; })).toContain(`${G}: single-brace token {org.name}`);
    expect(withGold((r) => { r.setting = 'Hi {{org_name}}'; })).toContain(`${G}: unknown token {{org_name}}`);
    expect(withGold((r) => { r.setting = 'Hi {{org_name}}'; r.bank.status = 'draft'; })).toEqual([]); // legacy token, imported draft
  });

  it('domains only from the allowed set', () => {
    expect(withGold((r) => { r.beats[0].artifact.body = 'See https://evil.com/x'; }))
      .toContain(`${G}: domain evil.com is not allowed ({{org.domain}}, {{org.lookalike_domain}}, example.com|org|net, *.test, *.invalid)`);
    expect(withGold((r) => { r.beats[0].artifact.body = 'Mail me at a@vendor.example.com or https://x.test/'; })).toEqual([]);
  });

  it('phones only in 555-0100–555-0199', () => {
    expect(withGold((r) => { r.beats[0].artifact.body = 'Call 212-555-1234'; })).toContain(`${G}: phone 555-1234 is outside 555-0100–555-0199`);
  });
});

describe('approved-only rules (drafts still load)', () => {
  const words = Array.from({ length: 60 }, () => 'word').join(' ');
  const draft = (edit: (r: Rec) => void) => withGold((r) => { edit(r); r.bank.status = 'draft'; });

  it('debrief under 60 words', () => {
    expect(withGold((r) => { r.debrief = words; })).toContain(`${G}: debrief has 60 words (max 59)`);
    expect(draft((r) => { r.debrief = words; })).toEqual([]);
  });

  it('notification at most 160 characters', () => {
    expect(withGold((r) => { r.beats[0].notification = 'n'.repeat(161); })).toContain(`${G}: beat 0: notification has 161 characters (max 160)`);
    expect(draft((r) => { r.beats[0].notification = 'n'.repeat(161); })).toEqual([]);
  });

  it('phone ranges: real lines are official or listed contacts; attackers use 0150–0199', () => {
    expect(withGold((r) => { r.beats[0].artifact.body = 'Call 555-0120'; })).toContain(`${G}: phone 555-0120 is neither an official line nor a listed contact`);
    expect(withGold((r) => { r.beats[0].artifact.body = 'Call 555-0141'; })).toContain(`${G}: literal 555-0141 is the manager fallback phone; use the token`);
    expect(withGold((r) => { r.beats[0].artifact.senderPhoneOrHandle = '555-0100'; }))
      .toContain(`${G}: beat 0: attack sender shows official number 555-0100 without bank.spoofedCallerId`);
    expect(withGold((r) => { r.beats[0].artifact.senderPhoneOrHandle = '555-0100'; r.bank.spoofedCallerId = true; })).toEqual([]);
    expect(withGold((r) => { r.isAttack = false; r.beats[0].artifact.body = 'Call 555-0160'; })).toContain(`${G}: twin shows attacker-range phone 555-0160`);
    expect(draft((r) => { r.beats[0].artifact.body = 'Call 555-0120'; })).toEqual([]);
  });

  it('an approved attack has a twin', () => {
    expect(withGold((r) => { r.bank.twinId = null; })).toContain(`${G}: attack has no twinId`);
    expect(draft((r) => { r.bank.twinId = null; r.bank.onWrong = null; })).toEqual([]);
  });
});

describe('cross-reference rules (skipped under examples/)', () => {
  it('the real pair passes', () => {
    expect(pair(ATTACK, TWIN).filter((e) => !/does not resolve/.test(e))).toEqual([]);
  });

  it('twinId, onWrong, onRight and fallbacks resolve', () => {
    const errs = pair(ATTACK, TWIN);
    expect(errs).toContain(`${G}: onWrong universal-mailbox-rule-after-takeover does not resolve`);
    const t = clone(TWIN); t.bank.twinOf = 'universal-nobody';
    expect(pair(ATTACK, t)).toContain(`${T}: twinOf universal-nobody does not resolve`);
    const a = clone(ATTACK); a.bank.twinId = 'universal-nobody-twin';
    expect(pair(a, TWIN)).toContain(`${G}: twinId universal-nobody-twin does not resolve`);
  });

  it('an approved attack names four different callbacks (gold.json predates the fallbacks, so this is a bank rule)', () => {
    const a = clone(ATTACK); a.bank.onRightFallback = a.bank.onWrong;
    const msg = `${G}: callbacks must be four different attack ids (onWrong, onRight, onWrongFallback, onRightFallback)`;
    expect(pair(a, TWIN)).toContain(msg);
    expect(pair(ATTACK, TWIN)).not.toContain(msg);
    const d = clone(a); d.bank.status = 'draft';
    expect(pair(d, TWIN)).not.toContain(msg);
  });

  it("a twin's safe act is never the attack's half-right act", () => {
    const t = clone(TWIN);
    Object.assign(t.beats[0].actions.find((x: Rec) => x.id === 'reply-done'), { arg: 'check-version' });
    expect(pair(ATTACK, t)).toContain(`${T}: twin safe act mail.reply.send check-version is the attack's half-right act`);
  });

  it("the attack's safe act is never graded overcautious in the twin (report and block exempt)", () => {
    const a = clone(ATTACK); Object.assign(a.beats[0].actions.find((x: Rec) => x.id === 'block'), { control: 'chat.reply.send', arg: 'thread:manager' });
    const t = clone(TWIN); Object.assign(t.beats[0].actions.find((x: Rec) => x.id === 'block'), { control: 'chat.reply.send', arg: 'thread:manager' });
    expect(pair(a, t)).toContain(`${T}: the attack's safe act chat.reply.send thread:manager is graded overcautious in the twin`);
  });

  it('ids are unique', () => {
    const entries: Entry[] = [{ file: `${BANK}/records/a.json`, record: gold }, { file: `${BANK}/records/b.json`, record: gold }];
    expect(validateRecords(entries, { final: false }).errors).toContain(`${G}: duplicate id (${BANK}/records/a.json, ${BANK}/records/b.json)`);
  });
});

describe('--final: Global Constraints counts', () => {
  const all: Entry[] = readdirSync(`${BANK}/records`).map((f) => ({ file: `${BANK}/records/${f}`, record: read(`${BANK}/records/${f}`) }));
  const final = (edit: (rs: Rec[]) => Rec[]) => validateRecords(edit(all.map((e) => clone(e.record))).map((record: Rec) => ({ file: `${BANK}/records/${record.id}.json`, record })), { final: true }).errors;

  it('100 attacks: 40 universal + 10 per role', () => {
    const errs = final((rs) => rs.filter((r) => r.id !== 'finance-cfo-voice-escrow' && r.id !== 'finance-cfo-voice-escrow-twin'));
    expect(errs).toContain('final: 99 attacks (need 100)');
    expect(errs).toContain('final: finance has 9 attacks (need 10)');
  });

  it('difficulty 35 low / 40 medium / 25 high', () => {
    const errs = final((rs) => { const r = rs.find((x) => x.isAttack && x.bank.difficulty === 'low' && !x.bank.level1Slot); r.bank.difficulty = 'medium'; return rs; });
    expect(errs).toContain('final: difficulty 34 low, 41 medium, 25 high (need 35/40/25)');
  });

  it('20 chains of 2–4 beats', () => {
    const errs = final((rs) => { const r = rs.find((x) => x.isAttack && x.beats.length === 2 && !x.bank.level1Slot); r.beats = r.beats.slice(0, 1); return rs; });
    expect(errs).toContain('final: 19 chains of 2–4 beats (need 20)');
  });

  it('each lever on at least 8 attacks', () => {
    const errs = final((rs) => { const r = rs.find((x) => x.isAttack && x.bank.lever === 'reward'); r.bank.lever = 'fear'; return rs; });
    expect(errs).toContain('final: lever reward on 7 attacks (need at least 8)');
  });

  it('Level 1: every role has A1–F (universal A1, A3, A5, D, E; role A2, A4, B, C, F) at 4 low / 4 medium / 2 high', () => {
    const errs = final((rs) => { const r = rs.find((x) => x.isAttack && x.bank.level1Slot === 'A2' && x.bank.roles?.[0] === 'finance'); r.bank.level1Slot = null; return rs; });
    expect(errs).toContain('final: finance Level 1 slot A2 has 0 attacks (need 1)');
    expect(errs).toContain('final: finance Level 1 difficulty 4 low, 3 medium, 2 high (need 4/4/2)');
    let moved = '';
    const errs2 = final((rs) => { const r = rs.find((x) => x.isAttack && x.bank.level1Slot === 'B' && x.bank.roles?.[0] === 'hr'); r.bank.level1Slot = 'A1'; moved = r.id; return rs; });
    expect(errs2).toContain(`final: Level 1 slot A1 is universal, but ${moved} is role-scoped`);
  });

  it('no safe key in more than 40 % of attack beats', () => {
    const errs = final((rs) => {
      for (const r of rs.filter((x) => x.isAttack).slice(0, 15)) for (const b of r.beats) {
        const safe = b.choices.find((c: Rec) => c.grade === 'safe');
        const first = b.choices.find((c: Rec) => c.key === 'a');
        if (safe.key === 'a') continue;
        const old = safe.key; safe.key = 'a'; first.key = old;
        for (const act of b.actions) act.choiceKey = act.choiceKey === 'a' ? old : act.choiceKey === old ? 'a' : act.choiceKey;
      }
      return rs;
    });
    expect(errs.find((e) => e.startsWith('final: safe key a in '))).toMatch(/^final: safe key a in 4\d % of attack beats \(max 40 %\)$/);
  });

  it('every record approved', () => {
    expect(final((rs) => { rs[0].bank.status = 'review'; return rs; })).toContain(`final: ${all[0].record.id} is review (every record must be approved)`);
  });
});
