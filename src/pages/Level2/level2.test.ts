import { describe, expect, it, vi } from 'vitest';
import {
  buildSessionPack,
  evaluatePackAck,
  level2SaveKey,
  orgDomainFor,
  resolveTrainingRole,
  resultBelongsTo,
  validateRoleTemplate,
  sanitizeRoster,
  loadOrgRoster,
  type Level2Person,
  type SessionPackLike,
} from './level2Contract';
import { Level2Host, type Level2Phase } from './level2Host';

const template = (role: string, ids: string[] = [`${role}-01-a`, `${role}-02-b`]): SessionPackLike => ({
  contractVersion: 1,
  sessionId: `role-${role}`,
  level: 2,
  saveKey: `level2-${role}`,
  packVersion: 'x',
  player: { roleKey: role, displayName: '', firstName: '', email: '' },
  org: { name: '{{org_name}}', domain: '{{org_domain}}' },
  scenarios: ids.map((id) => ({ id, from: 'it@{{org_domain}}', body: 'Welcome to {{org_name}}' })),
});

describe('resolveTrainingRole', () => {
  it.each([
    ['HR', 'hr'], ['IT', 'it'], ['Finance', 'finance'], ['Management', 'exec'], ['Operations', 'general'],
    ['Legal', 'general'], ['Other', 'general'], ['', 'general'], [undefined, 'general'], [null, 'general'],
    ['Software Engineer', 'software-engineer'], ['software_engineer', 'software-engineer'], ['exec', 'exec'], ['Payroll', 'finance'],
  ])('%s -> %s', (job, expected) => expect(resolveTrainingRole(job as string | null | undefined)).toBe(expected));
});

describe('save key and domain', () => {
  it('is account scoped, within 64 chars and uses only allowed characters', () => {
    const key = level2SaveKey('0b9e6f0a-1d2c-4f55-9c3b-7a8e1f2d3c4b');
    expect(key).toMatch(/^[A-Za-z0-9._-]{1,64}$/);
    expect(level2SaveKey('a')).not.toBe(level2SaveKey('b'));
    expect(() => level2SaveKey('!!!')).toThrow();
  });
  it('never produces a routable domain', () => expect(orgDomainFor('Acme & Sons, Ltd.')).toBe('acmesonsltd.example'));
});

describe('buildSessionPack', () => {
  const ctx = { userId: 'user-1', displayName: 'Ada Lovelace', email: 'ada@acme.test', orgName: 'Acme "Corp"', role: 'finance' as const, sessionId: 's-1' };
  it('fills placeholders, player, session and account scope', () => {
    const pack = buildSessionPack(template('finance'), ctx);
    expect(JSON.stringify(pack)).not.toMatch(/\{\{/);
    expect(pack.sessionId).toBe('s-1');
    expect(pack.saveKey).toBe(level2SaveKey('user-1'));
    expect(pack.player).toMatchObject({ roleKey: 'finance', firstName: 'Ada', email: 'ada@acme.test' });
    expect((pack.scenarios![0] as { body: string }).body).toBe('Welcome to Acme "Corp"');
  });
  it('rejects a pack of another role and a mixed-role pack', () => {
    expect(() => buildSessionPack(template('hr'), ctx)).toThrow(/not "finance"/);
    expect(() => buildSessionPack(template('finance', ['finance-01-a', 'hr-02-b']), ctx)).toThrow(/mixes roles/);
    expect(validateRoleTemplate({ ...template('finance'), level: 1 }, 'finance')).toMatch(/Level 2/);
  });
  it('rejects unknown placeholders instead of showing them to the player', () => {
    const t = template('finance'); (t.scenarios![0] as { body: string }).body = 'Hi {{first_name}}';
    expect(() => buildSessionPack(t, ctx)).toThrow(/unfilled/);
  });
});

describe('org roster in the pack (docs/contracts/level2-shift.md)', () => {
  const ctx = { userId: 'user-1', displayName: 'Ada Lovelace', email: 'ada@acme.test', orgName: 'Acme', role: 'finance' as const, sessionId: 's-1' };
  const people = [
    { slot: 'manager', fullName: 'Hannah Ortiz', firstName: 'Hannah', jobTitle: 'Operations Manager' },
    { slot: 'colleague', fullName: 'Tom Reid', firstName: 'Tom', jobTitle: '' },
  ] satisfies Level2Person[];
  it('puts the server roster into org.people unchanged', () => {
    expect(buildSessionPack(template('finance'), { ...ctx, orgPeople: people }).org?.people).toEqual(people);
  });
  it('no roster -> no org.people, so Unity uses its fallbacks', () => {
    expect(buildSessionPack(template('finance'), ctx).org).not.toHaveProperty('people');
  });
  it('keeps only contract fields and drops malformed people', () => {
    const messy = [
      { slot: 'cfo', fullName: ' Lena Fischer ', jobTitle: 'CFO', phone: '555-0102', email: 'x@y' },
      { slot: 'cto', fullName: 'Unknown Slot' },
      { slot: 'ceo', fullName: '   ' },
      { slot: 'reception', fullName: 'Front Desk', firstName: 7 },
      'nonsense',
    ] as unknown as Level2Person[];
    expect(sanitizeRoster(messy)).toEqual([
      { slot: 'cfo', fullName: 'Lena Fischer', firstName: 'Lena', jobTitle: 'CFO' },
      { slot: 'reception', fullName: 'Front Desk', firstName: 'Front', jobTitle: '' },
    ]);
    expect(sanitizeRoster(null)).toEqual([]);
  });
  it('a roster name can never inject a placeholder', () => {
    const pack = buildSessionPack(template('finance'), { ...ctx, orgPeople: [{ slot: 'ceo', fullName: '{{org_name}} Boss', firstName: 'x', jobTitle: '' }] });
    expect(pack.org?.people).toEqual([]);
  });
});

describe('loadOrgRoster', () => {
  it('returns the people from level2-roster', async () => {
    const invoke = vi.fn().mockResolvedValue({ data: { org: { name: 'Acme', domain: 'acme.example', people: [{ slot: 'ceo', fullName: 'Omar Siddiqui', firstName: 'Omar', jobTitle: '' }] } }, error: null });
    expect(await loadOrgRoster(invoke)).toEqual([{ slot: 'ceo', fullName: 'Omar Siddiqui', firstName: 'Omar', jobTitle: '' }]);
    expect(invoke).toHaveBeenCalledWith('level2-roster', { method: 'POST' });
  });
  it('returns undefined on an error, a throw or a malformed answer (Level 2 still starts)', async () => {
    expect(await loadOrgRoster(vi.fn().mockResolvedValue({ data: null, error: { message: 'x' } }))).toBeUndefined();
    expect(await loadOrgRoster(vi.fn().mockRejectedValue(new Error('offline')))).toBeUndefined();
    expect(await loadOrgRoster(vi.fn().mockResolvedValue({ data: { org: {} }, error: null }))).toBeUndefined();
  });
});

describe('evaluatePackAck', () => {
  const pack = buildSessionPack(template('it'), { userId: 'u', displayName: 'U', email: '', orgName: 'O', role: 'it', sessionId: 's-9' });
  const good = { sessionId: 's-9', saveKey: pack.saveKey, accepted: true, scenarioCount: 2, rejectedIds: [] as string[] };
  it('accepts a complete ack', () => expect(evaluatePackAck(good, pack).ok).toBe(true));
  it('rejects partial packs even when accepted=true', () => {
    expect(evaluatePackAck({ ...good, rejectedIds: ['it-02-b'] }, pack).ok).toBe(false);
    expect(evaluatePackAck({ ...good, scenarioCount: 1 }, pack).ok).toBe(false);
  });
  it('rejects deferred, rejected, foreign-session and foreign-account acks', () => {
    expect(evaluatePackAck({ ...good, deferred: true }, pack).ok).toBe(false);
    expect(evaluatePackAck({ ...good, accepted: false, reason: 'nope' }, pack)).toEqual({ ok: false, message: 'nope' });
    expect(evaluatePackAck({ ...good, sessionId: 'other' }, pack).ok).toBe(false);
    expect(evaluatePackAck({ ...good, saveKey: 'l2.someone-else' }, pack).ok).toBe(false);
    expect(evaluatePackAck(null, pack).ok).toBe(false);
  });
  it('only trusts results from this session, account and role', () => {
    const r = { clientAttemptId: 'a1', sessionId: 's-9', saveKey: pack.saveKey, scenarioId: 'it-01-a' };
    expect(resultBelongsTo(r, pack, 'it')).toBe(true);
    expect(resultBelongsTo({ ...r, scenarioId: 'hr-01-a' }, pack, 'it')).toBe(false);
    expect(resultBelongsTo({ ...r, sessionId: 'old' }, pack, 'it')).toBe(false);
    expect(resultBelongsTo({ ...r, saveKey: 'l2.other' }, pack, 'it')).toBe(false);
    expect(resultBelongsTo({ ...r, clientAttemptId: '' }, pack, 'it')).toBe(false);
  });
});

describe('Level2Host conversation', () => {
  function setup(over: Partial<ConstructorParameters<typeof Level2Host>[0]> = {}) {
    const posted: { type: string; payload: unknown }[] = [];
    const frame = { postMessage: (m: { type: string; payload: unknown }, origin: string) => { expect(origin).toBe('http://app.test'); posted.push(m); } } as unknown as Window;
    const phases: [Level2Phase, string | undefined][] = [];
    const timers: { fn: () => void }[] = [];
    const target = new EventTarget() as unknown as Window;
    const host = new Level2Host({
      frameWindow: () => frame,
      origin: 'http://app.test',
      context: { userId: 'u-1', displayName: 'Ada', email: 'a@b.c', orgName: 'Acme', role: 'it' },
      loadTemplate: async () => template('it'),
      persistResult: vi.fn(async () => {}),
      persistSessionEnd: vi.fn(async () => {}),
      onPhase: (p, m) => phases.push([p, m]),
      newSessionId: () => 'sess-1',
      setTimer: (fn) => { timers.push({ fn }); return timers.length; },
      clearTimer: () => {},
      ...over,
    }, target);
    const send = (type: string, payload: unknown, o: Partial<MessageEventInit> = {}) =>
      host.onMessage(new MessageEvent('message', { data: { type, payload }, origin: 'http://app.test', source: frame as MessageEventSource, ...o }));
    return { host, posted, phases, timers, send, frame };
  }

  it('answers ready with a role pack, then plays after a valid ack', async () => {
    const t = setup();
    await t.send('cybersim:ready', {});
    expect(t.posted[0].type).toBe('cybersim:pack');
    const pack = t.posted[0].payload as SessionPackLike;
    expect(pack.sessionId).toBe('sess-1');
    await t.send('cybersim:pack-ack', { sessionId: 'sess-1', saveKey: pack.saveKey, accepted: true, scenarioCount: 2, rejectedIds: [] });
    expect(t.phases.at(-1)![0]).toBe('playing');
  });

  it('ignores messages from another origin or another window', async () => {
    const t = setup();
    await t.send('cybersim:ready', {}, { origin: 'http://evil.test' });
    await t.send('cybersim:ready', {}, { source: {} as MessageEventSource });
    expect(t.posted).toHaveLength(0);
  });

  it('acknowledges a result only after it is durably stored, and never after a failed write', async () => {
    const persistResult = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const t = setup({ persistResult });
    await t.send('cybersim:ready', {});
    const pack = t.posted[0].payload as SessionPackLike;
    const result = { clientAttemptId: 'c1', sessionId: 'sess-1', saveKey: pack.saveKey, scenarioId: 'it-01-a-b' };
    await t.send('cybersim:result', result);
    expect(t.posted.filter((m) => m.type === 'cybersim:result-ack')).toHaveLength(0);
    await t.send('cybersim:result', result); // Unity retries
    const acks = t.posted.filter((m) => m.type === 'cybersim:result-ack');
    expect(acks).toHaveLength(1);
    expect(acks[0].payload).toEqual({ clientAttemptId: 'c1', saveKey: pack.saveKey });
  });

  it('does not store or acknowledge a result for another role or account', async () => {
    const persistResult = vi.fn(async () => {});
    const t = setup({ persistResult });
    await t.send('cybersim:ready', {});
    const pack = t.posted[0].payload as SessionPackLike;
    await t.send('cybersim:result', { clientAttemptId: 'c2', sessionId: 'sess-1', saveKey: pack.saveKey, scenarioId: 'hr-01-x' });
    await t.send('cybersim:result', { clientAttemptId: 'c3', sessionId: 'sess-1', saveKey: 'l2.other', scenarioId: 'it-01-x' });
    expect(persistResult).not.toHaveBeenCalled();
    expect(t.posted.filter((m) => m.type === 'cybersim:result-ack')).toHaveLength(0);
  });

  it('acknowledges session end idempotently with its own id', async () => {
    const t = setup();
    await t.send('cybersim:ready', {});
    const pack = t.posted[0].payload as SessionPackLike;
    const end = { sessionEndId: 'e1', sessionId: 'sess-1', saveKey: pack.saveKey, reason: 'day-complete' };
    await t.send('cybersim:session-end', end);
    await t.send('cybersim:session-end', end);
    const acks = t.posted.filter((m) => m.type === 'cybersim:session-end-ack');
    expect(acks.length).toBe(2); // duplicates are expected and each is acknowledged; storage de-duplicates
    expect(acks[0].payload).toEqual({ sessionEndId: 'e1', saveKey: pack.saveKey });
  });

  it('fails visibly on a rejected pack, a missing ack and a failed template load', async () => {
    const t = setup();
    await t.send('cybersim:ready', {});
    const pack = t.posted[0].payload as SessionPackLike;
    await t.send('cybersim:pack-ack', { sessionId: 'sess-1', saveKey: pack.saveKey, accepted: false, reason: 'bad pack' });
    expect(t.phases.at(-1)).toEqual(['error', 'bad pack']);

    const t2 = setup();
    await t2.send('cybersim:ready', {});
    t2.timers[0].fn();
    expect(t2.phases.at(-1)![0]).toBe('error');

    const t3 = setup({ loadTemplate: async () => { throw new Error('HTTP 404'); } });
    await t3.send('cybersim:ready', {});
    expect(t3.phases.at(-1)).toEqual(['error', 'HTTP 404']);
  });

  it('stops listening after dispose', async () => {
    const t = setup();
    t.host.dispose();
    await t.send('cybersim:ready', {});
    expect(t.posted).toHaveLength(0);
  });

  it('recovers on retry by generating a fresh sessionId when ready repeats', async () => {
    let n = 0;
    const t = setup({ newSessionId: () => `sess-${++n}` });
    await t.send('cybersim:ready', {});
    t.timers[0].fn(); // timeout
    expect(t.phases.at(-1)![0]).toBe('error');

    const pack1 = t.posted[0].payload as SessionPackLike;
    await t.send('cybersim:ready', { retryAttempt: 1 });
    const pack2 = t.posted.at(-1)!.payload as SessionPackLike;
    expect(pack2.sessionId).not.toBe(pack1.sessionId);
    await t.send('cybersim:pack-ack', { sessionId: pack2.sessionId, saveKey: pack2.saveKey, accepted: true, scenarioCount: 2, rejectedIds: [] });
    expect(t.phases.at(-1)![0]).toBe('playing');
  });
});

