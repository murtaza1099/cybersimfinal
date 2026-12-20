import { describe, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase', () => ({ supabase: { functions: { invoke } } }));

import {
  blockExternalNavigation,
  buildSessionPack,
  evaluatePackAck,
  level2SaveKey,
  orgDomainFor,
  resolveTrainingRole,
  resultBelongsTo,
  validateRoleTemplate,
  level2ServerShifts,
  loadShiftPack,
  type SessionPackLike,
} from './level2Contract';
import { Level2Host, type Level2Phase } from './level2Host';
import { persistLevel2Result, persistLevel2SessionEnd } from './level2Storage';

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

describe('server shifts (Task D3)', () => {
  const shift = (o: Partial<SessionPackLike> = {}): SessionPackLike => ({
    contractVersion: 1, level: 2, sessionId: '5f000000-0000-4000-8000-000000000001', saveKey: 'l2.u-1', packVersion: 'bank-it-v1+shift-1',
    player: { roleKey: 'it', displayName: 'Ada', firstName: 'Ada', email: '' },
    org: { name: 'Acme', domain: 'acme.com', people: [] },
    scenarios: [{ id: 'it-01-a' }, { id: 'it-02-b' }], ...o,
  });

  it('server shifts only when VITE_LEVEL2_SERVER_SHIFTS is exactly "true" (spec §10a: off until D4/E1)', () => {
    expect(level2ServerShifts({})).toBe(false);
    expect(level2ServerShifts({ VITE_LEVEL2_SERVER_SHIFTS: 'false' })).toBe(false);
    expect(level2ServerShifts({ VITE_LEVEL2_SERVER_SHIFTS: 'TRUE' })).toBe(false);
    expect(level2ServerShifts({ VITE_LEVEL2_SERVER_SHIFTS: 'true' })).toBe(true);
  });

  it('loadShiftPack calls level2-shift/start and returns the pack untouched', async () => {
    const fn = vi.fn().mockResolvedValue({ data: { shiftId: 'x', pack: shift() }, error: null });
    expect(await loadShiftPack(fn)).toEqual(shift());
    expect(fn).toHaveBeenCalledWith('level2-shift/start', { method: 'POST', body: {} });
  });

  it('loadShiftPack turns server errors into a message for the player', async () => {
    const err = (code: string) => ({ data: null, error: { context: { json: async () => ({ error: code }) } } });
    await expect(loadShiftPack(vi.fn().mockResolvedValue(err('level2_locked')))).rejects.toThrow(/Finish Level 1 first/);
    const noWait = async () => {};
    await expect(loadShiftPack(vi.fn().mockResolvedValue(err('server_error')), noWait)).rejects.toThrow(/could not be prepared/);
    await expect(loadShiftPack(vi.fn().mockRejectedValue(new Error('offline')), noWait)).rejects.toThrow(/connection/);
  });

  it('loadShiftPack asks again after a 5xx or a network failure (cold start over its CPU limit), not after a refusal', async () => {
    const http = (status: number, error: string) => ({ data: null, error: { context: { status, json: async () => ({ error }) } } });
    const ok = { data: { pack: shift() }, error: null };
    const waits: number[] = [];
    const wait = async (ms: number) => { waits.push(ms); };
    const flaky = vi.fn().mockResolvedValueOnce(http(500, 'Internal')).mockRejectedValueOnce(new Error('offline')).mockResolvedValue(ok);
    expect(await loadShiftPack(flaky, wait)).toEqual(shift());
    expect(flaky).toHaveBeenCalledTimes(3);
    expect(waits).toEqual([1000, 2000]);

    const down = vi.fn().mockResolvedValue(http(500, 'Internal'));
    await expect(loadShiftPack(down, wait)).rejects.toThrow(/could not be prepared/);
    expect(down).toHaveBeenCalledTimes(4);

    for (const refusal of [http(403, 'level2_locked'), http(401, 'unauthorized'), http(503, 'content_unavailable')]) {
      const fn = vi.fn().mockResolvedValue(refusal);
      await expect(loadShiftPack(fn, wait)).rejects.toThrow();
      expect(fn).toHaveBeenCalledTimes(1);
    }
  });

  it('results and shift ends go to the Edge Function, never to the tables', async () => {
    invoke.mockReset().mockResolvedValue({ data: { ok: true }, error: null });
    await persistLevel2Result({ clientAttemptId: 'c1', sessionId: 's', scenarioId: 'it-01-a', grade: 'safe' });
    await persistLevel2SessionEnd({ sessionEndId: 'e1', sessionId: 's', reason: 'day-complete' });
    expect(invoke.mock.calls).toEqual([
      ['level2-shift/result', { method: 'POST', body: { clientAttemptId: 'c1', sessionId: 's', scenarioId: 'it-01-a', grade: 'safe' } }],
      ['level2-shift/session-end', { method: 'POST', body: { sessionEndId: 'e1', sessionId: 's', reason: 'day-complete' } }],
    ]);
    invoke.mockResolvedValueOnce({ data: null, error: new Error('503') });
    await expect(persistLevel2Result({ clientAttemptId: 'c2' })).rejects.toThrow();
  });

  it('no link inside Level 2 opens another site', () => {
    const opened: unknown[] = [];
    const win = { open: (u?: string | URL) => { opened.push(String(u)); return {} as Window; } } as unknown as Window;
    blockExternalNavigation(win, 'http://app.test');
    expect(win.open('https://payroll.acme.com/login')).toBeNull();
    expect(win.open('javascript:alert(1)')).toBeNull();
    expect(win.open('http://app.test/level2/help.html')).not.toBeNull();
    expect(opened).toEqual(['http://app.test/level2/help.html']);
  });

  it('the host posts the server pack as-is, keeps its session id on Retry and refuses a foreign role', async () => {
    const posted: { type: string; payload: unknown }[] = [];
    const frame = { postMessage: (m: { type: string; payload: unknown }) => posted.push(m) } as unknown as Window;
    const target = new EventTarget() as unknown as Window;
    const phases: Level2Phase[] = [];
    const loadPack = vi.fn().mockResolvedValue(shift());
    const host = new Level2Host({
      frameWindow: () => frame, origin: 'http://app.test',
      context: { userId: 'u-1', displayName: 'Ada', email: '', orgName: 'Acme', role: 'it' },
      loadPack, persistResult: vi.fn(async () => {}), persistSessionEnd: vi.fn(async () => {}),
      onPhase: (p) => phases.push(p), setTimer: () => 1, clearTimer: () => {},
    }, target);
    const send = (type: string, payload: unknown) =>
      host.onMessage(new MessageEvent('message', { data: { type, payload }, origin: 'http://app.test', source: frame as MessageEventSource }));
    await send('cybersim:ready', {});
    expect(posted[0]).toEqual({ type: 'cybersim:pack', payload: shift() });
    await send('cybersim:ready', { retryAttempt: 1 });
    expect((posted[1].payload as SessionPackLike).sessionId).toBe(shift().sessionId);
    await send('cybersim:result', { clientAttemptId: 'c1', sessionId: shift().sessionId, scenarioId: 'it-01-a' });
    expect(posted.at(-1)).toEqual({ type: 'cybersim:result-ack', payload: { clientAttemptId: 'c1', saveKey: 'l2.u-1' } });

    loadPack.mockResolvedValueOnce(shift({ player: { roleKey: 'hr' } }));
    await send('cybersim:ready', {});
    expect(phases.at(-1)).toBe('error');

    // Unity stops waiting after 8 s; while the server is still composing, that is not an error for the player.
    let arrive!: (p: SessionPackLike) => void;
    loadPack.mockReturnValueOnce(new Promise<SessionPackLike>((r) => { arrive = r; }));
    const ready = send('cybersim:ready', {});
    await send('cybersim:error', { code: 'no-pack-timeout', detail: 'No workplace shift arrived from the host within 8 s.' });
    expect(phases.at(-1)).toBe('handshake');
    arrive(shift());
    await ready;
    expect(posted.at(-1)).toEqual({ type: 'cybersim:pack', payload: shift() });
    await send('cybersim:error', { code: 'no-pack-timeout', detail: 'late' }); // nothing is loading now: a real failure
    expect(phases.at(-1)).toBe('error');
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

