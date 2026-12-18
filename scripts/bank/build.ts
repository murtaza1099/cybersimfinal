// Task B4: turn the approved attack bank into
//   - Level 1 role packs (docs/contracts/level1-pack.md): content/build/level1/<role>.json and the Edge Function copy
//     supabase/functions/_shared/level1-packs.json;
//   - Level 2 role packs for Unity (PackScenario v2 + bank block): content/attack-bank/build/level2/<role>.json and the
//     Edge Function copy supabase/functions/_shared/level2-packs.json (one line, Task D3);
//   - content/build/families.json (docs/contracts/families.md);
//   - answer-key rows for attack_answer_keys (seeded by scripts/bank/seed-answer-keys.ts);
//   - content/attack-bank/build/REPORT.md (conditions, retimed twins, Unity compatibility findings).
// CLI: npm run bank:build
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { ContentBeat, ContentEvent, ContentRecord, KeyGrade, Level1RolePack } from '../../supabase/functions/level1-session/handlers';
import { conditionRefs, parseCondition, type Condition, type ConditionAtom } from '../../supabase/functions/_shared/conditions';
import { applyUnityGate, loadUnityGate } from './unityGate';
import { MAIN_LEVEL1, mainAnswerKeys, mainLevel1Pack } from './level1Main';
import { NEUTRAL, ROLES, VOCAB, validateRecords } from './validate';

export type Rec = any;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const RECORDS_DIR = join(ROOT, 'content/attack-bank/records');
export const BLUEPRINT_PATH = join(ROOT, 'content/attack-bank/blueprints/level1.json');

type Slot = 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'B' | 'C' | 'D' | 'E' | 'F';
export interface Blueprint {
  version: number;
  slots: Record<Slot, { scope: 'universal' | 'role'; difficulty: 'low' | 'medium' | 'high' }>;
  F: { conditions: { beat: number; after: Slot; grade: 'unsafe' }[] };
  roles: Record<string, { legit: { twin: string; at: string; as?: string }[] }>;
  acceptedConditionGaps: Record<string, string>;
}

export interface AnswerKeyRow { attack_id: string; beat: number; choice_key: string; grade: KeyGrade; outcome: string }
export interface FamilyMap { version: 1; ids: Record<string, { bankId: string; family: string; familyId: string }> }
export interface Level2Pack {
  contractVersion: 1; sessionId: string; level: 2; packVersion: string; saveKey: string;
  player: { displayName: string; firstName: string; email: string; roleKey: string; roleLabel: string };
  org: Record<string, unknown>; settings: Record<string, number>; scenarios: Rec[];
}
export interface BuildResult {
  level1: Record<string, Level1RolePack>;
  level2: Record<string, Level2Pack>;
  families: FamilyMap;
  answerKeys: AnswerKeyRow[];
  /** Fatal: the CLI writes nothing when there is one. */
  errors: string[];
  /** Conditions and retimed twins, for REPORT.md. */
  flags: string[];
  /** Level 2 scenarios that Unity's PackValidator (CyberSimPack.cs, feat/level2-v2) would reject today. */
  unity: string[];
}

const SLOT_ORDER: Slot[] = ['A1', 'A2', 'A3', 'A4', 'A5', 'B', 'C', 'D', 'E', 'F'];
const TIER: Record<string, number> = { low: 1, medium: 2, high: 4 };
const ROLE_LABEL: Record<string, string> = {
  general: 'General Employee', finance: 'Finance Manager', hr: 'HR Manager', it: 'IT Support',
  'software-engineer': 'Software Engineer', exec: 'C-Level Executive',
};
const LEVEL1_ONLY_HOSTS = new Set(['pc.popup']);
const REF_FIELDS = ['twinId', 'twinOf', 'onWrong', 'onRight', 'onWrongFallback', 'onRightFallback'] as const;
/** Beat fields that reach the Level 1 content (docs/contracts/level1-pack.md, plus `page` for browser beats). */
const L1_BEAT_FIELDS = ['when', 'host', 'medium', 'trigger', 'notification', 'artifact', 'npc', 'supportingData', 'inspect',
  'records', 'contacts', 'files', 'page', 'dialogue', 'verify', 'actions'] as const;

const clone = <T>(v: T): T => structuredClone(v);
const isTrigger = (row: Rec) => typeof row?.key === 'string' && row.key.startsWith('trigger.');

export function loadRecords(dir = RECORDS_DIR): Rec[] {
  return readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
    .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')));
}
export function loadBlueprint(path = BLUEPRINT_PATH): Blueprint {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function emittedId(role: string, bankId: string): string {
  return bankId.startsWith('universal-') ? `${role}-u-${bankId.slice('universal-'.length)}` : bankId;
}

/** Bank grade → answer-key grade: an unsafe choice with the right instinct (halfRight) is `partial`. */
function keyGrade(c: Rec): KeyGrade {
  if (c.grade === 'partial' || (c.grade === 'unsafe' && c.halfRight)) return 'partial';
  return c.grade;
}

const fullyUnsafe = (beat: Rec): string[] => beat.choices.filter((c: Rec) => keyGrade(c) === 'unsafe').map((c: Rec) => c.key);

// ── Conditions (docs/contracts/conditions.md; one parser with level1-session) ─────────────────────────────

const tryParse = (src: unknown): Condition | null => { try { return parseCondition(String(src)); } catch { return null; } };
const atomsOf = (src: string | undefined): ConditionAtom[] => (src ? conditionRefs(tryParse(src) ?? { source: '', any: [] }) : []);
/** Keys k of every `l1.<slot> == k` in a condition. */
const slotKeys = (src: string | undefined, slot: string): string[] =>
  [...new Set(atomsOf(src).flatMap((a) => (a.kind === 'slot' && a.slot === slot && a.op === '==' ? [a.key] : [])))].sort();

/** Syntax and references of one record's conditions: beats before the current one, their choice keys, known controls,
 *  and Level 1 slots before the record's own. Slot keys depend on the role: checked in buildLevel1. */
export function conditionProblems(r: Rec): string[] {
  const out: string[] = [];
  const check = (src: unknown, i: number, where: string, beatCondition: boolean) => {
    let c: Condition;
    try { c = parseCondition(String(src)); } catch (e) { out.push(`${r.id} ${where}: ${(e as Error).message}`); return; }
    const say = (msg: string) => out.push(`${r.id} ${where}: "${c.source}" ${msg}`);
    for (const a of conditionRefs(c)) {
      if (a.kind === 'slot') {
        const own = r.bank?.level1Slot as Slot | undefined;
        if (!beatCondition) say(`uses l1.${a.slot}; evidence rows may refer to earlier beats only`);
        else if (!own || SLOT_ORDER.indexOf(a.slot as Slot) >= SLOT_ORDER.indexOf(own)) say(`refers to l1.${a.slot}, but the record plays in no Level 1 slot after ${a.slot}`);
        continue;
      }
      if (a.beat > i) { say(`refers to beat${a.beat}, which does not come before beat ${i + 1}`); continue; }
      if (a.kind === 'beat' && !r.beats[a.beat - 1].choices.some((ch: Rec) => ch.key === a.key)) say(`refers to beat${a.beat} choice ${a.key}, which does not exist`);
      if (a.kind === 'done' && !VOCAB.has(a.control) && !NEUTRAL.has(a.control)) say(`uses an unknown control ${a.control}`);
    }
  };
  r.beats.forEach((b: Rec, i: number) => {
    if (b.condition !== undefined) check(b.condition, i, `beat ${i + 1}`, true);
    for (const row of b.supportingData ?? []) {
      if (row.key === 'trigger.condition') out.push(`${r.id} beat ${i + 1}: trigger.condition is replaced by "condition" (docs/contracts/conditions.md)`);
      if (row.condition !== undefined) check(row.condition, i, `beat ${i + 1} ${row.key}`, false);
    }
  });
  return out;
}

// ── Times (Level 1 legit events are twins moved to a free time) ────────────────────────────────────────────

const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const toHhmm = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
const BEFORE_WINDOW = 120; // minutes before the twin's own time
const AFTER_WINDOW = 60; // and after it ("starts in five minutes", "expires at 17:00")

/** Moves every hh:mm in the strings of `v` from 2 h before to 1 h after `from` by (to − from). */
function retime<T>(v: T, from: string, to: string, moved: Set<string>): T {
  const f = toMin(from), delta = toMin(to) - f;
  const walk = (x: unknown): unknown => {
    if (typeof x === 'string') {
      return x.replace(/\b([01]\d|2[0-3]):([0-5]\d)\b/g, (s) => {
        const t = toMin(s);
        if (t - f > AFTER_WINDOW || f - t > BEFORE_WINDOW) return s;
        moved.add(`${s}→${toHhmm(t + delta)}`);
        return toHhmm(t + delta);
      });
    }
    if (Array.isArray(x)) return x.map(walk);
    if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, walk(y)]));
    return x;
  };
  return walk(v) as T;
}

// ── Level 1 ─────────────────────────────────────────────────────────────────────────────────────────────────

function l1Beat(beat: Rec, condition: string | undefined): ContentBeat {
  const out: Record<string, unknown> = {};
  for (const k of L1_BEAT_FIELDS) if (beat[k] !== undefined) out[k] = clone(beat[k]);
  out.supportingData = (beat.supportingData ?? []).filter((r: Rec) => !isTrigger(r)).map(clone);
  out.choices = beat.choices.map((c: Rec) => ({ key: c.key, text: c.text, reaction: c.reaction ?? '' }));
  if (condition) out.condition = condition;
  return out as unknown as ContentBeat;
}

function l1Record(r: Rec, conditions: (string | undefined)[]): ContentRecord {
  return {
    id: r.id, isAttack: r.isAttack, difficulty: r.bank.difficulty, title: r.title, debrief: r.debrief,
    family: r.bank.family, familyLabel: r.familyLabel,
    setting: r.setting ?? '', message: r.message ?? '',
    beats: r.beats.map((b: Rec, i: number) => l1Beat(b, conditions[i])),
  };
}

/** Conditions of every beat: the beat's own `condition`, else (beat 2+) the previous beat's endsChain:false choices.
 *  Slot F attacks must carry their own (the blueprint F rule is a cross-check, see checkFBlueprint). */
function conditionsOf(r: Rec, bp: Blueprint, errors: string[]): (string | undefined)[] {
  return r.beats.map((beat: Rec, i: number) => {
    if (typeof beat.condition === 'string') return beat.condition.trim();
    if (r.isAttack && r.bank.level1Slot === 'F' && bp.F.conditions.some((c) => c.beat === i)) {
      errors.push(`Slot F ${r.id} beat ${i + 1}: no condition (docs/contracts/conditions.md)`);
      return undefined;
    }
    if (i === 0) return undefined;
    const keys = r.beats[i - 1].choices.filter((c: Rec) => c.endsChain === false).map((c: Rec) => c.key);
    return keys.length ? keys.map((k: string) => `beat${i} == ${k}`).join(' || ') : undefined;
  });
}

/** The blueprint F rule: beat `rule.beat` plays on the fully unsafe choices of slot `rule.after`. */
function checkFBlueprint(role: string, f: Rec, conds: (string | undefined)[], bp: Blueprint, slotRecords: Partial<Record<Slot, Rec>>, errors: string[]): void {
  for (const rule of bp.F.conditions) {
    const src = slotRecords[rule.after];
    if (!conds[rule.beat] || !src) continue;
    const said = slotKeys(conds[rule.beat], rule.after);
    const want = [...fullyUnsafe(src.beats[0])].sort();
    if (said.join(',') !== want.join(',')) {
      errors.push(`F condition differs from blueprint: ${role} ${f.id} beat ${rule.beat + 1} plays on l1.${rule.after} == ${said.join(',') || '-'}, the fully unsafe choices of ${src.id} are ${want.join(',')}`);
    }
  }
}

/** Per role: every `l1.<slot> == k` names a choice of that role's slot record; no .open/.done (no server support yet). */
function checkLevel1Conditions(role: string, r: Rec, conds: (string | undefined)[], slotRecords: Partial<Record<Slot, Rec>>, errors: string[]): void {
  r.beats.forEach((b: Rec, i: number) => {
    const srcs = [conds[i], ...(b.supportingData ?? []).map((x: Rec) => x.condition)].filter((x): x is string => typeof x === 'string');
    const atoms = srcs.flatMap(atomsOf);
    if (atoms.some((a) => a.kind === 'open' || a.kind === 'done')) {
      errors.push(`Level 1 ${role}: ${r.id} beat ${i + 1} uses .open/.done, which the Level 1 server cannot answer`);
    }
    for (const a of atoms) {
      if (a.kind !== 'slot') continue;
      const at = slotRecords[a.slot as Slot];
      if (at && !at.beats.some((x: Rec) => x.choices.some((c: Rec) => c.key === a.key))) {
        errors.push(`Level 1 ${role}: ${r.id} beat ${i + 1} refers to l1.${a.slot} choice ${a.key}, which ${at.id} does not have`);
      }
    }
  });
}

/** Checks the reviewNotes of an F record (and its twin) against the computed conditions. */
function checkFNotes(f: Rec, twin: Rec | undefined, conds: (string | undefined)[], errors: string[]): void {
  const say = (id: string, slot: string, said: string, keys: string[] | undefined) => {
    if (keys && !(keys.length === 1 && keys[0] === said)) {
      errors.push(`F condition differs from reviewNotes: ${id} says ${slot} = ${said}, data says ${keys.join(',')}`);
    }
  };
  const byAfter = (slot: string) => { const keys = [...new Set(conds.flatMap((c) => slotKeys(c, slot)))]; return keys.length ? keys : undefined; };
  for (const n of f.bank.reviewNotes ?? []) {
    const a4 = /plays only if A4 was ([a-c])\b/.exec(n); if (a4) say(f.id, 'A4', a4[1], byAfter('A4'));
    const d = /only if D was ([a-c])\b/.exec(n); if (d) say(f.id, 'D', d[1], byAfter('D'));
  }
  for (const n of twin?.bank.reviewNotes ?? []) {
    const m = /neither A4 = ([a-c]) nor D = ([a-c])/.exec(n);
    if (m) { say(twin.id, 'A4', m[1], byAfter('A4')); say(twin.id, 'D', m[2], byAfter('D')); }
  }
}

function buildLevel1(role: string, approved: Map<string, Rec>, bp: Blueprint, errors: string[], flags: string[]): Level1RolePack {
  const plan = bp.roles[role];
  if (!plan) throw new Error(`Missing Level 1 blueprint for role "${role}"`);
  const slotRecords: Partial<Record<Slot, Rec>> = {};
  for (const slot of SLOT_ORDER) {
    const spec = bp.slots[slot];
    const found = [...approved.values()].filter((r) => r.isAttack && r.bank.level1Slot === slot
      && (spec.scope === 'universal' ? r.bank.scope === 'universal' : r.bank.scope === 'role' && r.bank.roles?.includes(role)));
    if (found.length !== 1) { errors.push(`Level 1 ${role} slot ${slot}: ${found.length} approved attacks (need 1)`); continue; }
    if (found[0].bank.difficulty !== spec.difficulty) {
      errors.push(`Level 1 ${role} slot ${slot}: ${found[0].id} is ${found[0].bank.difficulty}, blueprint says ${spec.difficulty}`);
    }
    slotRecords[slot] = found[0];
  }

  const events: ContentEvent[] = [];
  for (const slot of SLOT_ORDER) {
    const r = slotRecords[slot];
    if (!r) continue;
    const conds = conditionsOf(r, bp, errors);
    checkLevel1Conditions(role, r, conds, slotRecords, errors);
    const event: ContentEvent = { eventId: r.id, slot, record: l1Record(r, conds) };
    if (slot === 'F') {
      const twin = approved.get(r.bank.twinId);
      if (!twin) errors.push(`Level 1 ${role} slot F: twin ${r.bank.twinId} of ${r.id} is not approved`);
      else {
        const tc = conditionsOf(twin, bp, errors);
        checkLevel1Conditions(role, twin, tc, slotRecords, errors);
        event.otherwise = l1Record(twin, tc);
      }
      checkFBlueprint(role, r, conds, bp, slotRecords, errors);
      checkFNotes(r, twin, conds, errors);
    }
    events.push(event);
  }

  const slotIds = new Set(Object.values(slotRecords).map((r) => r.id));
  const places = new Set(Object.values(slotRecords).flatMap((r) => r.beats.map((b: Rec) => b.host)));
  for (const legit of plan.legit) {
    const twin = approved.get(legit.twin);
    const where = `Level 1 ${role} legit`;
    if (!twin || twin.isAttack) { errors.push(`${where}: ${legit.twin} is not an approved twin`); continue; }
    if (slotIds.has(twin.bank.twinOf)) { errors.push(`${where}: ${twin.id} is a twin of slot attack ${twin.bank.twinOf}`); continue; }
    if (!(twin.bank.scope === 'universal' || twin.bank.roles?.includes(role))) { errors.push(`${where}: ${twin.id} is not universal or ${role}`); continue; }
    const off = twin.beats.map((b: Rec) => b.host).filter((h: string) => !places.has(h));
    if (off.length) { errors.push(`${where}: ${twin.id} plays on ${off.join(', ')}, not a Level 1 place`); continue; }
    const from = twin.beats[0].when;
    const moved = new Set<string>();
    const tc = conditionsOf(twin, bp, errors);
    checkLevel1Conditions(role, twin, tc, slotRecords, errors);
    const record = retime(l1Record(twin, tc), from, legit.at, moved);
    flags.push(`Retimed ${role} legit ${twin.id}: ${[...moved].join(', ')}`);
    events.push({ eventId: twin.id, slot: null, record });
  }
  const pairs = events.map((e) => e.record.id.replace(/-twin$/, '')); // F's `otherwise` plays instead of F
  if (new Set(pairs).size !== pairs.length) errors.push(`Level 1 ${role}: an attack/twin pair appears twice`);

  const legitCount = events.filter((e) => e.slot === null).length;
  if (legitCount < 4 || legitCount > 6) errors.push(`Level 1 ${role}: ${legitCount} legit events (need 4–6)`);
  events.sort((a, b) => toMin(a.record.beats[0].when!) - toMin(b.record.beats[0].when!));
  const times = events.map((e) => e.record.beats[0].when!);
  if (new Set(times).size !== times.length) errors.push(`Level 1 ${role}: two events at the same time (${times.join(' ')})`);
  return { role, events };
}

// ── Conditions that exist only in reviewNotes ───────────────────────────────────────────────────────────────

function conditionGaps(approved: Map<string, Rec>, bp: Blueprint, errors: string[], flags: string[]): void {
  const fTwins = new Set([...approved.values()].filter((r) => r.bank.level1Slot === 'F' && r.isAttack).map((r) => r.bank.twinId));
  for (const r of approved.values()) {
    const conds = conditionsOf(r, bp, []);
    const isF = r.bank.level1Slot === 'F' && r.isAttack;
    const gaps: string[] = [];
    for (const n of r.bank.reviewNotes ?? []) {
      if (/\binstead of\b/i.test(n) && /\bwhen\b/i.test(n)) { gaps.push(n); continue; }
      const m = /\bbeat (\d+) plays\b/i.exec(n);
      if (m && !isF) {
        const i = Number(m[1]) - 1;
        if (i > 0 && i < r.beats.length && !conds[i]) gaps.push(n);
      }
      if (/plays in slot F when/i.test(n) && !fTwins.has(r.id)) gaps.push(n);
    }
    r.beats.forEach((_: Rec, i: number) => {
      if (i > 0 && !isF && !conds[i] && !gaps.length) errors.push(`Unreachable beat ${i + 1}: ${r.id}`);
    });
    if (!gaps.length) continue;
    const accepted = bp.acceptedConditionGaps?.[r.id];
    if (accepted) flags.push(`Condition only in reviewNotes (accepted): ${r.id}: ${accepted}`);
    else errors.push(`Condition only in reviewNotes: ${r.id}`);
  }
}

// ── Level 2 ─────────────────────────────────────────────────────────────────────────────────────────────────

function l2Choice(c: Rec): Rec {
  const out = clone(c);
  if (out.grade === 'partial') { out.grade = 'unsafe'; out.halfRight = true; }
  return out;
}

function l2Scenario(r: Rec, role: string, inPack: Set<string>): Rec {
  const s = clone(r);
  s.id = emittedId(role, r.id);
  s.tier = TIER[r.bank.difficulty];
  s.difficulty = TIER[r.bank.difficulty];
  s.beats = r.beats.map((b: Rec) => ({
    ...clone(b),
    supportingData: (b.supportingData ?? []).filter((x: Rec) => !isTrigger(x)).map(clone),
    choices: b.choices.map(l2Choice),
  }));
  const b0 = s.beats[0];
  Object.assign(s, {
    medium: b0.medium, trigger: b0.trigger, artifact: clone(b0.artifact), npc: clone(b0.npc),
    supportingData: clone(b0.supportingData), choices: clone(b0.choices),
  });
  if (!s.isAttack) { s.leverTag = ''; s.leverLine = ''; }
  const bank = clone(r.bank);
  delete bank.reviewNotes;
  bank.bankId = r.id;
  for (const f of REF_FIELDS) {
    const v = bank[f];
    if (typeof v === 'string' && inPack.has(v)) bank[f] = emittedId(role, v);
  }
  s.bank = bank;
  return s;
}

function buildLevel2(role: string, approved: Map<string, Rec>, flags: string[]): Level2Pack {
  const picked = [...approved.values()]
    .filter((r) => r.bank.scope === 'universal' || r.bank.roles?.includes(role))
    .filter((r) => !r.beats.some((b: Rec) => LEVEL1_ONLY_HOSTS.has(b.host)));
  const inPack = new Set(picked.map((r) => r.id));
  const scenarios = picked.map((r) => l2Scenario(r, role, inPack)).sort((a, b) => a.id.localeCompare(b.id));
  for (const s of scenarios) {
    for (const f of REF_FIELDS) {
      const v = s.bank[f];
      if (typeof v === 'string' && v && approved.has(v) && !inPack.has(v)) {
        flags.push(`Level 2 ${role}: ${s.id} bank.${f} = ${v} is Level 1 only (not in the pack); the composer uses the fallback`);
      }
    }
  }
  return {
    contractVersion: 1, sessionId: `bank-${role}`, level: 2, packVersion: `bank-${role}-v1`, saveKey: '',
    player: { displayName: '', firstName: '', email: '', roleKey: role, roleLabel: ROLE_LABEL[role] ?? role },
    org: { name: '{{org.name}}', domain: '{{org.domain}}', emailSuite: 'microsoft', chatApp: 'Teams', externalTagging: true, currency: 'USD' },
    settings: { difficulty: 2, firstEventDelaySeconds: 35, eventIntervalMinSeconds: 55, eventIntervalMaxSeconds: 85 },
    scenarios,
  };
}

// Port of the structural rules of Unity's PackValidator.RejectReason (CyberSimPack.cs on feat/level2-v2).
const UNITY_TRIGGERS = new Set('Computer Email Report Spreadsheet Printer Coffee Phone Usb Door Package Meeting Seat'.split(' '));
const UNITY_MEDIA = new Set('PC_EMAIL PC_FILE PC_CHAT PC_BROWSER VIDEO_CALL PHONE_CALL SMS USB DOOR_VISITOR PRINTED_MAIL PARCEL NPC_DIALOGUE PC_CALENDAR PC_WORKAPP MOBILE_CALL'.split(' '));
const UNITY_VERIFY = new Set(['reception', 'finance', 'it']);

function unityFindings(packs: Record<string, Level2Pack>): string[] {
  const issues = new Map<string, Set<string>>();
  const add = (what: string, id: string) => { if (!issues.has(what)) issues.set(what, new Set()); issues.get(what)!.add(id); };
  for (const pack of Object.values(packs)) {
    for (const s of pack.scenarios) {
      const bankId = s.bank.bankId;
      s.beats.forEach((b: Rec) => {
        if (!UNITY_TRIGGERS.has(b.trigger)) add(`unknown trigger '${b.trigger}'`, bankId);
        if (!UNITY_MEDIA.has(b.medium)) add(`unknown medium '${b.medium}'`, bankId);
        if (b.choices.length !== 3) add(`beat has ${b.choices.length} choices (Unity expects 3)`, bankId);
        for (const v of b.verify ?? []) if (!UNITY_VERIFY.has(v.who)) add(`verify.who '${v.who}' (Unity allows reception|finance|it)`, bankId);
        for (const a of b.actions ?? []) {
          if (NEUTRAL.has(a.control) || !VOCAB.has(a.control)) add(`control '${a.control}' is not decisive`, bankId);
          if (a.control === 'browser.page.action' && !b.page) add(`browser.page.action on a beat without a page`, bankId);
        }
      });
    }
  }
  return [...issues].sort(([a], [b]) => a.localeCompare(b))
    .map(([what, ids]) => `${what}: ${ids.size} record(s): ${[...ids].sort().join(', ')}`);
}

// ── Whole build ─────────────────────────────────────────────────────────────────────────────────────────────

export function buildBank(records: Rec[], bp: Blueprint, roles: readonly string[] = ROLES): BuildResult {
  const errors: string[] = [];
  const flags: string[] = [];
  const approved = new Map<string, Rec>(records.filter((r) => r.bank?.status === 'approved').map((r) => [r.id, r]));

  const level1: Record<string, Level1RolePack> = {};
  for (const role of roles) level1[role] = buildLevel1(role, approved, bp, errors, flags);
  for (const r of approved.values()) errors.push(...conditionProblems(r));
  conditionGaps(approved, bp, errors, flags);

  const level2: Record<string, Level2Pack> = {};
  for (const role of roles) level2[role] = buildLevel2(role, approved, flags);

  const families: FamilyMap = { version: 1, ids: {} };
  const addFamily = (id: string, bankId: string) => {
    const r = approved.get(bankId)!;
    families.ids[id] = { bankId, family: r.familyLabel, familyId: r.bank.family };
  };
  for (const role of roles) {
    for (const e of level1[role].events) for (const x of [e.record, e.otherwise]) if (x) addFamily(x.id, x.id);
    for (const s of level2[role].scenarios) addFamily(s.id, s.bank.bankId);
  }
  families.ids = Object.fromEntries(Object.entries(families.ids).sort(([a], [b]) => a.localeCompare(b)));

  const answerKeys: AnswerKeyRow[] = [];
  for (const r of [...approved.values()].sort((a, b) => a.id.localeCompare(b.id))) {
    r.beats.forEach((b: Rec, beat: number) => {
      for (const c of b.choices) answerKeys.push({ attack_id: r.id, beat, choice_key: c.key, grade: keyGrade(c), outcome: c.outcome ?? '' });
    });
  }

  return { level1, level2, families, answerKeys, errors, flags, unity: unityFindings(level2) };
}

/** L1-RESET (18 Dec): Level 1 plays main's six attacks for every role (scripts/bank/level1Main.ts), not the bank
 *  slots. Level 2 keeps the bank. Their answer keys and families are added to the bank's. */
export function withMainLevel1(res: BuildResult): BuildResult {
  const level1 = Object.fromEntries(Object.keys(res.level1).map((role) => [role, mainLevel1Pack(role)]));
  const ids = { ...res.families.ids };
  for (const r of MAIN_LEVEL1) ids[r.id] = { bankId: r.id, family: r.familyLabel ?? r.family ?? '', familyId: r.family ?? '' };
  const families: FamilyMap = { version: 1, ids: Object.fromEntries(Object.entries(ids).sort(([a], [b]) => a.localeCompare(b))) };
  return { ...res, level1, families, answerKeys: [...res.answerKeys, ...mainAnswerKeys()] };
}

const json = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`;
function put(path: string, text: string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

/** serverLevel2: the Edge Function copy, i.e. the role packs minus what Unity's content gate left out (Task D4). */
export function writeOutputs(res: BuildResult, root = ROOT, serverLevel2: Record<string, Level2Pack> = res.level2): string[] {
  const written: string[] = [];
  const w = (rel: string, text: string) => { put(join(root, rel), text); written.push(rel); };
  for (const [role, pack] of Object.entries(res.level1)) w(`content/build/level1/${role}.json`, json(pack));
  w('supabase/functions/_shared/level1-packs.json', json({
    version: 1,
    note: 'Generated by npm run bank:build from content/build/level1/<role>.json (main\'s six attacks, scripts/bank/level1Main.ts). Do not edit.',
    roles: res.level1,
  }));
  for (const [role, pack] of Object.entries(res.level2)) w(`content/attack-bank/build/level2/${role}.json`, json(pack));
  // Task D3/D4: the level2-shift Edge Function composes shifts from these, minus Unity's exclusions (it can only bundle files under supabase/functions).
  w('supabase/functions/_shared/level2-packs.json', `${JSON.stringify({
    version: 1,
    note: 'Generated by npm run bank:build (Task D3) from content/attack-bank/build/level2/<role>.json. Do not edit.',
    roles: serverLevel2,
  })}\n`);
  w('content/build/families.json', json(res.families));
  const counts = Object.entries(res.level2).map(([r, p]) => `| ${r} | ${res.level1[r].events.length} (${res.level1[r].events.filter((e) => e.slot === null).length} legit) | ${p.scenarios.length} |`);
  w('content/attack-bank/build/REPORT.md', [
    '# Bank build report (generated by `npm run bank:build`, Task B4)', '',
    '| Role | Level 1 events | Level 2 scenarios |', '|---|---:|---:|', ...counts, '',
    `Answer-key rows: ${res.answerKeys.length}.`, '',
    '## Conditions and retimed twins', '', ...res.flags.map((f) => `- ${f}`), '',
    '## Unity PackValidator findings (Level 2 packs; for D4-unity)', '',
    res.unity.length ? res.unity.map((u) => `- ${u}`).join('\n') : '- none', '',
  ].join('\n'));
  return written;
}

function main() {
  const records = loadRecords();
  const validation = validateRecords(records.map((record) => ({ file: `${record.id}.json`, record })), { final: false });
  if (validation.errors.length) {
    console.error(validation.errors.join('\n'));
    console.error(`bank:build: ${validation.errors.length} validator error(s); nothing written.`);
    process.exit(1);
  }
  const bank = buildBank(records, loadBlueprint());
  const res = withMainLevel1(bank);
  if (res.errors.length) {
    console.error(res.errors.join('\n'));
    console.error(`bank:build: ${res.errors.length} error(s); nothing written.`);
    process.exit(1);
  }
  const gated = applyUnityGate(res.level2, loadUnityGate());
  if (gated.errors.length) {
    console.error(gated.errors.join('\n'));
    console.error(`bank:build: ${gated.errors.length} error(s); nothing written.`);
    process.exit(1);
  }
  const files = writeOutputs(res, ROOT, gated.packs);
  console.log(`bank:build: wrote ${files.length} files; ${res.answerKeys.length} answer-key rows; ${res.unity.length} Unity finding type(s).`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
