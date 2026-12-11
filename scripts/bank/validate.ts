// Task B1: attack bank validator. Ports the error rules of the agreed checker (content/attack-bank/tools/check.py,
// AUTHORING-CHECKLIST.md) and adds the plan's approved-only and --final (Global Constraints) rules.
// CLI: npm run bank:validate [-- --final] [-- --report] [-- <dir>]   (default dir: content/attack-bank/records)
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { schemaErrors } from '../../content/attack-bank/schema';

export interface Entry { file: string; record: unknown }
export interface BankStats {
  records: number; attacks: number; twins: number; approved: number;
  byScope: Record<string, number>; byDifficulty: Record<string, number>; byLever: Record<string, number>;
  byFamily: Record<string, number>; chains: number; safeKeys: Record<string, number>;
  level1: Record<string, Record<string, string>>;
}
export interface Options { final: boolean }

type Rec = any;

export const ROLES = ['general', 'finance', 'hr', 'it', 'software-engineer', 'exec'] as const;
const UNIVERSAL_SLOTS = ['A1', 'A3', 'A5', 'D', 'E'];
const ROLE_SLOTS = ['A2', 'A4', 'B', 'C', 'F'];

/** Deciding controls (LEVEL2_ACTION_MODEL.md). */
export const VOCAB = new Set(`mail.report mail.delete mail.junk mail.block mail.link.click mail.attachment.open mail.attachment.save mail.content.enable mail.reply.send mail.forward.send mail.consent.accept
chat.reply.send chat.report chat.block chat.link.click chat.file.open chat.call.accept assist.allow assist.decline
browser.submit browser.consent.accept browser.consent.cancel browser.download.run browser.download.discard browser.tab.close browser.bookmark.open browser.page.action browser.report run.execute run.cancel
files.open files.report files.delete files.eject calendar.accept calendar.tentative calendar.decline calendar.join calendar.report work.action
phone.dial phone.hangup phone.transfer phone.callback phone.ignore sms.link.tap sms.reply.send sms.report sms.block mfa.approve mfa.deny qr.open qr.cancel
world.door.hold world.door.close world.walk.reception world.visitlog.check world.walk.away world.takeTo.it world.hand.over world.plug.in world.parcel.sign world.parcel.open world.parcel.carryIt world.parcel.leaveReception`.split(/\s+/));

/** Checks never decide (decision A, 9 Dec 2026). */
export const NEUTRAL = new Set(`mail.open mail.headers mail.sender mail.link.hover mail.attachment.preview chat.profile browser.padlock browser.link.hover files.properties calendar.open work.open phone.answer phone.hold phone.resume phone.mute phone.directory phone.calllog phone.voicemail.play world.inspect browser.bookmark.open world.visitlog.check`.split(/\s+/));

/** World bible tokens (docs/WORLD_BIBLE.md). */
export const TOKENS = new Set([
  ...'now.date now.fiscal_quarter now.local_time now.weekday org.chat_app org.domain org.email_suite org.lookalike_domain org.name org.office_city player.department player.display_name player.first_name player.role vendor.primary.contact vendor.primary.name'.split(' '),
  ...['manager', 'ceo', 'cfo', 'hr_partner', 'it_service_desk', 'finance_approver'].flatMap((s) => ['full_name', 'first_name', 'email_local', 'phone'].map((f) => `people.${s}.${f}`)),
]);
const LEGACY_TOKENS = new Set(['org_name', 'org_domain']); // accepted in imported drafts only

const OFFICIAL = new Set(['0100', '0101', '0102', '0110', '0122', '0131', '0141']);
const FALLBACK_PHONES: Record<string, string> = { '0141': 'manager', '0101': 'ceo', '0102': 'cfo', '0131': 'hr_partner', '0122': 'finance_approver' };
const FORBIDDEN: [RegExp, string][] = [
  [/\bURGENT\b/, 'URGENT'], [/suspicious/i, 'suspicious'], [/phishing/i, 'phishing'], [/scam/i, 'scam'], [/threat/i, 'threat'],
  [/dear customer/i, 'Dear customer'], [/\bfake\b/i, 'fake'], [/malicious/i, 'malicious'], [/attacker/i, 'attacker'], [/malware/i, 'malware'],
];
const ALLOWED_DOMAIN = /(\{\{org\.(lookalike_)?domain\}\}|example\.(com|org|net)|\.test|\.invalid)$/;

// Token rendering for length rules (same sample world as check.py; unknown tokens render as 8 characters).
const SAMPLE: Record<string, string> = {
  'org.name': 'Harborline', 'org.domain': 'harborline.example', 'org.lookalike_domain': 'harb0rline.example', 'player.first_name': 'Alex',
  'people.manager.full_name': 'Sam Carter', 'people.manager.first_name': 'Sam', 'people.hr_partner.first_name': 'Nadia', 'now.fiscal_quarter': 'Q3 FY27',
};
const rend = (t: string) => t.replace(/\{\{([a-z_.]+)\}\}/g, (_, k: string) => SAMPLE[k] ?? 'xxxxxxxx');

function* strings(v: unknown, path: string): Generator<[string, string]> {
  if (typeof v === 'string') yield [path, v];
  else if (Array.isArray(v)) for (let i = 0; i < v.length; i++) yield* strings(v[i], `${path}.${i}`);
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) yield* strings(x, path ? `${path}.${k}` : k);
}
const withoutBank = (r: Rec) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'bank'));

/** Text a player can see before deciding (internal fields, debrief and verify replies are not included). */
function* visible(r: Rec): Generator<[string, string]> {
  for (const k of ['setting', 'message']) if (typeof r[k] === 'string') yield [k, r[k]];
  for (let i = 0; i < r.beats.length; i++) {
    const b = r.beats[i];
    for (const k of ['notification', 'artifact', 'npc', 'supportingData', 'page', 'files', 'records', 'contacts', 'dialogue']) yield* strings(b[k], `beats.${i}.${k}`);
    for (let j = 0; j < b.actions.length; j++) {
      yield [`beats.${i}.actions.${j}.label`, b.actions[j].label];
      yield* strings(b.actions[j].lines, `beats.${i}.actions.${j}.lines`);
    }
  }
}

const safeKeyOf = (b: Rec): string | undefined => {
  const s = b.choices.filter((c: Rec) => c.grade === 'safe');
  return s.length === 1 ? s[0].key : undefined;
};
const act = (a: Rec) => `${a.control} ${a.arg ?? ''}`.trimEnd();
const actKey = (a: Rec) => `${a.control}\u0000${a.arg ?? ''}`;

function recordErrors(r: Rec, file: string): string[] {
  const E: string[] = [];
  const e = (m: string) => E.push(`${r.id}: ${m}`);
  const approved = r.bank.status === 'approved';
  const b0 = r.bank;

  const refs = b0.references ?? [];
  if (refs.length < 2 || !refs.some((x: Rec) => x.primary)) e('needs at least 2 references with at least 1 primary');

  if (approved && r.isAttack) {
    if (!b0.twinId) e('attack has no twinId');
  }

  r.beats.forEach((bt: Rec, i: number) => {
    const be = (m: string) => e(`beat ${i}: ${m}`);
    const keys: string[] = bt.choices.map((c: Rec) => c.key);
    const safe = bt.choices.filter((c: Rec) => c.grade === 'safe');
    if (safe.length !== 1) be(`${safe.length} safe choices (exactly one required)`);
    const safeKey = safe.length === 1 ? safe[0].key : undefined;
    const actions: Rec[] = bt.actions;
    const ids = new Map(actions.map((a) => [a.id, a]));

    const bound = new Set(actions.map((a) => a.choiceKey));
    for (const k of keys) if (!bound.has(k)) be(`choice ${k} is bound by no action or dialogue reply`);
    for (const a of actions) {
      if (!keys.includes(a.choiceKey)) be(`action ${a.id} binds ${a.choiceKey}, which is not a choice`);
      if (!VOCAB.has(a.control)) be(`control ${a.control} is not in the action vocabulary`);
      if (NEUTRAL.has(a.control)) be(`neutral control ${a.control} decides choice ${a.choiceKey}`);
      else if (a.control === 'phone.dial' && /^5550(1[0-4]\d)$/.test(a.arg ?? '')) be(`neutral control phone.dial ${a.arg} decides choice ${a.choiceKey}`);
    }

    const page = bt.page ?? {};
    const pageIds = new Set((page.fields ?? []).filter((f: Rec) => f?.key === 'actionId').map((f: Rec) => f.value));
    const captions = new Set([page.primaryButton, page.secondaryButton, ...`${bt.artifact?.body ?? ''} ${page.body ?? ''}`.matchAll(/\[([^\]]+)\]/g)].map((m) => (Array.isArray(m) ? m[1] : m)));
    const recButtons = new Map<string, Set<string>>(((bt.records ?? []) as Rec[]).map((q) => [q?.id, new Set(((q?.actions ?? []) as Rec[]).map((x) => x?.key))]));
    for (const a of actions) {
      if (a.control === 'browser.page.action' && !pageIds.has(a.arg) && !captions.has(a.label)) {
        be(`browser.page.action ${a.arg} has no page button (actionId or caption "${a.label}")`);
      }
      if (a.control === 'work.action') {
        const arg: string = a.arg ?? '';
        const dot = arg.lastIndexOf('.');
        const rid = arg.slice(0, Math.max(0, dot)), verb = arg.slice(dot + 1);
        if (!recButtons.has(rid)) be(`work.action ${arg}: no record ${rid}`);
        else if (!recButtons.get(rid)!.has(verb)) be(`work.action ${arg}: record ${rid} has no "${verb}" button`);
      }
    }

    if (safeKey) {
      const distinct = new Set(actions.filter((a) => a.choiceKey === safeKey).map(actKey)).size;
      if (distinct < 2) be(`safe path has ${distinct} distinct act${distinct === 1 ? '' : 's'} (needs 2)`);
      const longest = (len: (k: string) => number) => {
        const others = keys.filter((k) => k !== safeKey).map(len);
        return others.length > 0 && len(safeKey) > Math.max(...others);
      };
      if (longest((k) => Math.max(0, ...actions.filter((a) => a.choiceKey === k).map((a) => rend(a.label).length)))) be('safe action label is the single longest');
      if (longest((k) => rend(bt.choices.find((c: Rec) => c.key === k).text).length)) be('safe choice text is the single longest');
    }

    const dl = bt.dialogue;
    if (dl?.nodes) {
      const nodeIds = new Set(dl.nodes.map((n: Rec) => n.id));
      for (const n of dl.nodes) for (const rp of n.replies ?? []) {
        // The schema caps the raw text at 90; tokens can make the shown reply longer.
        if (rend(rp.text).length > 90) be(`dialogue reply longer than 90 characters: "${rp.text.slice(0, 40)}…"`);
        if (rp.action !== undefined && !ids.has(rp.action)) be(`dialogue reply action ${rp.action} does not exist`);
        if (rp.next !== undefined && !nodeIds.has(rp.next)) be(`dialogue reply next ${rp.next} is not a node`);
      }
    }

    if (approved && rend(bt.notification).length > 160) be(`notification has ${rend(bt.notification).length} characters (max 160)`);
    if (approved && r.isAttack && !b0.spoofedCallerId) {
      const m = /^555-01(\d\d)$/.exec(bt.artifact?.senderPhoneOrHandle ?? '');
      if (m && Number(m[1]) < 50) be(`attack sender shows official number ${m[0]} without bank.spoofedCallerId`);
    }
  });

  for (const [path, t] of visible(r)) {
    for (const [re, word] of FORBIDDEN) if (re.test(t)) e(`forbidden word "${word}" in ${path}`);
  }

  const contacts = new Set(r.beats.flatMap((bt: Rec) => ((bt.contacts ?? []) as Rec[]).map((c) => String(c?.number ?? '').replace(/\D/g, '').slice(-4))));
  const notes: string[] = b0.reviewNotes ?? [];
  for (const [, t] of strings(withoutBank(r), '')) {
    for (const [, tok] of t.matchAll(/\{\{([^}]*)\}\}/g)) {
      if (!TOKENS.has(tok) && !(LEGACY_TOKENS.has(tok) && !approved && b0.status !== 'review')) e(`unknown token {{${tok}}}`);
    }
    for (const [, d] of t.matchAll(/(?:https?:\/\/|@)([a-z0-9.\-{}_]+)/g)) {
      if (!ALLOWED_DOMAIN.test(d)) e(`domain ${d} is not allowed ({{org.domain}}, {{org.lookalike_domain}}, example.com|org|net, *.test, *.invalid)`);
    }
    for (const [ph] of t.matchAll(/\b\d{3}-\d{4}\b/g)) if (!/^555-01\d\d$/.test(ph)) e(`phone ${ph} is outside 555-0100–555-0199`);
    if (!approved) continue;
    for (const [, nn] of t.matchAll(/555-?01(\d\d)/g)) {
      const n = `01${nn}`;
      if (Number(nn) < 50 && !OFFICIAL.has(n) && !contacts.has(n) && !notes.some((x) => x.includes(`legitimate-range number by decision: 555-${n}`))) {
        e(`phone 555-${n} is neither an official line nor a listed contact`);
      }
      if (Number(nn) >= 50 && !r.isAttack) e(`twin shows attacker-range phone 555-${n}`);
      if (FALLBACK_PHONES[n]) e(`literal 555-${n} is the ${FALLBACK_PHONES[n]} fallback phone; use the token`);
    }
  }
  for (const [, t] of strings(Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'bank' && k !== 'id')), '')) {
    for (const [m] of t.matchAll(/(?<!\{)\{[a-z_]+\.[a-z_.]+\}(?!\})/g)) e(`single-brace token ${m}`);
  }

  if (approved) {
    const words = rend(r.debrief).split(/\s+/).filter(Boolean).length;
    if (words >= 60) e(`debrief has ${words} words (max 59)`);
  }
  void file;
  return E;
}

function crossErrors(recs: Map<string, Rec>): string[] {
  const E: string[] = [];
  for (const r of recs.values()) {
    const b = r.bank;
    for (const f of ['twinId', 'twinOf', 'onWrong', 'onRight', 'onWrongFallback', 'onRightFallback']) {
      if (b[f] && !recs.has(b[f])) E.push(`${r.id}: ${f} ${b[f]} does not resolve`);
    }
    if (r.isAttack && b.status === 'approved') {
      const cb = [b.onWrong, b.onRight, b.onWrongFallback, b.onRightFallback];
      if (cb.some((x) => !x) || new Set(cb).size < 4) E.push(`${r.id}: callbacks must be four different attack ids (onWrong, onRight, onWrongFallback, onRightFallback)`);
    }
    if (!r.isAttack || !recs.has(b.twinId)) continue;
    const tw = recs.get(b.twinId);
    const actsOf = (x: Rec, pick: (bt: Rec, c: Rec) => boolean) => {
      const out = new Set<string>();
      for (const bt of x.beats) {
        const keys = new Set(bt.choices.filter((c: Rec) => pick(bt, c)).map((c: Rec) => c.key));
        for (const a of bt.actions) if (keys.has(a.choiceKey)) out.add(actKey(a));
      }
      return out;
    };
    const half = actsOf(r, (_, c) => Boolean(c.halfRight));
    const asafe = actsOf(r, (bt, c) => c.grade === 'safe' && safeKeyOf(bt) === c.key);
    const twNotes: string[] = tw.bank.reviewNotes ?? [];
    for (const bt of tw.beats) {
      const sk = new Set(bt.choices.filter((c: Rec) => c.grade === 'safe').map((c: Rec) => c.key));
      const oc = new Set(bt.choices.filter((c: Rec) => c.grade === 'overcautious').map((c: Rec) => c.key));
      for (const a of bt.actions) {
        if (sk.has(a.choiceKey) && half.has(actKey(a))) E.push(`${tw.id}: twin safe act ${act(a)} is the attack's half-right act`);
        const exempt = /\.(report|block)$/.test(a.control) || (a.control === 'chat.reply.send' && a.arg === 'thread:security')
          || twNotes.some((n) => n.includes(`overcautious by decision: ${a.arg}`));
        if (oc.has(a.choiceKey) && asafe.has(actKey(a)) && !exempt) E.push(`${tw.id}: the attack's safe act ${act(a)} is graded overcautious in the twin`);
      }
    }
  }
  return E;
}

function finalErrors(recs: Rec[]): string[] {
  const E: string[] = [];
  const attacks = recs.filter((r) => r.isAttack);
  for (const r of recs) if (r.bank.status !== 'approved') E.push(`final: ${r.id} is ${r.bank.status} (every record must be approved)`);
  if (attacks.length !== 100) E.push(`final: ${attacks.length} attacks (need 100)`);
  const uni = attacks.filter((r) => r.bank.scope === 'universal');
  if (uni.length !== 40) E.push(`final: universal has ${uni.length} attacks (need 40)`);
  for (const role of ROLES) {
    const n = attacks.filter((r) => r.bank.scope === 'role' && r.bank.roles?.includes(role)).length;
    if (n !== 10) E.push(`final: ${role} has ${n} attacks (need 10)`);
  }
  const diff = (rs: Rec[]) => ['low', 'medium', 'high'].map((d) => rs.filter((r) => r.bank.difficulty === d).length);
  const [lo, me, hi] = diff(attacks);
  if (lo !== 35 || me !== 40 || hi !== 25) E.push(`final: difficulty ${lo} low, ${me} medium, ${hi} high (need 35/40/25)`);
  const chains = attacks.filter((r) => r.beats.length >= 2 && r.beats.length <= 4).length;
  if (chains !== 20) E.push(`final: ${chains} chains of 2–4 beats (need 20)`);
  for (const lever of ['authority', 'urgency', 'fear', 'helpfulness', 'curiosity', 'reward', 'familiarity', 'social_proof', 'habit']) {
    const n = attacks.filter((r) => r.bank.lever === lever).length;
    if (n < 8) E.push(`final: lever ${lever} on ${n} attacks (need at least 8)`);
  }

  const slotted = attacks.filter((r) => r.bank.level1Slot);
  for (const r of slotted) {
    const s = r.bank.level1Slot;
    if (UNIVERSAL_SLOTS.includes(s) && r.bank.scope !== 'universal') E.push(`final: Level 1 slot ${s} is universal, but ${r.id} is role-scoped`);
    if (ROLE_SLOTS.includes(s) && r.bank.scope !== 'role') E.push(`final: Level 1 slot ${s} is a role slot, but ${r.id} is universal`);
  }
  const uniSlot = (s: string) => slotted.filter((r) => r.bank.scope === 'universal' && r.bank.level1Slot === s);
  for (const s of UNIVERSAL_SLOTS) if (uniSlot(s).length !== 1) E.push(`final: Level 1 slot ${s} has ${uniSlot(s).length} universal attacks (need 1)`);
  for (const role of ROLES) {
    const roleSlot = (s: string) => slotted.filter((r) => r.bank.scope === 'role' && r.bank.roles?.includes(role) && r.bank.level1Slot === s);
    for (const s of ROLE_SLOTS) if (roleSlot(s).length !== 1) E.push(`final: ${role} Level 1 slot ${s} has ${roleSlot(s).length} attacks (need 1)`);
    const set = [...UNIVERSAL_SLOTS.flatMap((s) => uniSlot(s).slice(0, 1)), ...ROLE_SLOTS.flatMap((s) => roleSlot(s).slice(0, 1))];
    const [l, m, h] = diff(set);
    if (l !== 4 || m !== 4 || h !== 2) E.push(`final: ${role} Level 1 difficulty ${l} low, ${m} medium, ${h} high (need 4/4/2)`);
  }

  const keys = attacks.flatMap((r) => r.beats.map(safeKeyOf).filter(Boolean));
  for (const k of ['a', 'b', 'c', 'd']) {
    const share = keys.length ? (100 * keys.filter((x) => x === k).length) / keys.length : 0;
    if (share > 40) E.push(`final: safe key ${k} in ${Math.round(share)} % of attack beats (max 40 %)`);
  }
  return E;
}

function statsOf(recs: Rec[]): BankStats {
  const count = (xs: string[]) => xs.reduce<Record<string, number>>((m, x) => ((m[x] = (m[x] ?? 0) + 1), m), {});
  const attacks = recs.filter((r) => r.isAttack);
  const level1: BankStats['level1'] = {};
  for (const role of ROLES) {
    level1[role] = {};
    for (const r of attacks) {
      const s = r.bank.level1Slot;
      if (s && (r.bank.scope === 'universal' || r.bank.roles?.includes(role))) level1[role][s] = r.id;
    }
  }
  return {
    records: recs.length, attacks: attacks.length, twins: recs.length - attacks.length,
    approved: recs.filter((r) => r.bank.status === 'approved').length,
    byScope: count(attacks.map((r) => (r.bank.scope === 'universal' ? 'universal' : r.bank.roles?.[0] ?? 'role'))),
    byDifficulty: count(attacks.map((r) => r.bank.difficulty)),
    byLever: count(attacks.map((r) => r.bank.lever)),
    byFamily: count(attacks.map((r) => r.bank.family)),
    chains: attacks.filter((r) => r.beats.length >= 2).length,
    safeKeys: count(attacks.flatMap((r) => r.beats.map(safeKeyOf).filter(Boolean))),
    level1,
  };
}

export function validateRecords(entries: Entry[], opts: Options): { errors: string[]; stats: BankStats } {
  const errors: string[] = [];
  const byId = new Map<string, Rec>();
  const files = new Map<string, string[]>();
  const valid: { file: string; r: Rec }[] = [];
  for (const { file, record } of entries) {
    const r = record as Rec;
    const id = typeof r?.id === 'string' ? r.id : file;
    const schema = schemaErrors(record);
    if (schema.length) { errors.push(...schema.map((s) => `${id}: schema: ${s}`)); continue; }
    files.set(id, [...(files.get(id) ?? []), file]);
    if (!byId.has(id)) byId.set(id, r);
    valid.push({ file, r });
  }
  for (const [id, fs] of files) if (fs.length > 1) errors.push(`${id}: duplicate id (${fs.join(', ')})`);
  for (const { file, r } of valid) errors.push(...recordErrors(r, file));
  // Cross-reference rules apply to bank records, not to standalone examples.
  const crossable = new Map([...byId].filter(([id]) => !files.get(id)!.some((f) => /(^|[\\/])examples[\\/]/.test(f))));
  errors.push(...crossErrors(crossable));
  const recs = [...byId.values()];
  if (opts.final) errors.push(...finalErrors(recs));
  return { errors: [...new Set(errors)], stats: statsOf(recs) };
}

export function validateBank(dir: string, opts: Options): { errors: string[]; stats: BankStats } {
  const entries: Entry[] = [];
  const errors: string[] = [];
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const file = join(dir, name).replace(/\\/g, '/');
    try { entries.push({ file, record: JSON.parse(readFileSync(file, 'utf8')) }); }
    catch (err) { errors.push(`${file}: not valid JSON (${(err as Error).message})`); }
  }
  const out = validateRecords(entries, opts);
  return { errors: [...errors, ...out.errors], stats: out.stats };
}

/** Markdown coverage table (`--report`). */
export function coverageReport(s: BankStats): string {
  const row = (label: string, m: Record<string, number>) => `| ${label} | ${Object.entries(m).sort().map(([k, v]) => `${k} ${v}`).join(' · ')} |`;
  const lines = [
    `| Bank coverage | ${s.records} records: ${s.attacks} attacks, ${s.twins} twins, ${s.approved} approved |`, '|---|---|',
    row('Scope', s.byScope), row('Difficulty', s.byDifficulty), row('Lever', s.byLever), row('Family', s.byFamily),
    `| Chains (2+ beats) | ${s.chains} |`, row('Safe keys (attack beats)', s.safeKeys),
    ...ROLES.map((role) => `| Level 1 ${role} | ${['A1', 'A2', 'A3', 'A4', 'A5', 'B', 'C', 'D', 'E', 'F'].map((k) => `${k} ${s.level1[role][k] ?? '—'}`).join(' · ')} |`),
  ];
  return lines.join('\n');
}

function main(argv: string[]) {
  const final = argv.includes('--final');
  const report = argv.includes('--report');
  const dir = argv.find((a) => !a.startsWith('--')) ?? 'content/attack-bank/records';
  const { errors, stats } = validateBank(dir, { final });
  if (report) console.log(coverageReport(stats) + '\n');
  for (const e of errors) console.error(e);
  console.log(`${stats.records} records · ${errors.length} error${errors.length === 1 ? '' : 's'}${final ? ' (final)' : ''}`);
  process.exitCode = errors.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
