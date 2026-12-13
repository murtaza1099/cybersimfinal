// Task C4: Level 1 v2 runs from the server session. The real role packs (level1-packs.json) through the real A5
// handlers (in-memory store), behind a fake supabase.functions.invoke.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import packs from '../../../../supabase/functions/_shared/level1-packs.json'
import { decide, finish, open, start } from '../../../../supabase/functions/level1-session/handlers'
import { memoryStore, type MemoryStore } from '../../../../supabase/functions/level1-session/handlers.fixture'
import type { Level1RolePack, BeatView } from '../../../../supabase/functions/level1-session/handlers'
import { createLevel1Api, type Invoke } from './level1Api'
import { useSessionStore } from './sessionStore'
import { level1Variant } from './variant'

const ROLES = (packs as unknown as { roles: Record<string, Level1RolePack> }).roles
const HANDLERS = { start, open, decide, finish } as const
type Name = keyof typeof HANDLERS

function server(jobRole: string, opts: { failDecide?: number } = {}) {
  const store: MemoryStore = memoryStore({ packs: ROLES, jobRoles: { u1: jobRole } })
  // Every choice is answer-keyed (the DB has the real grades; these tests are about flow, not grades).
  store.answerKeys = async (ids) => Object.values(ROLES).flatMap((p) => p.events).flatMap((e) => [e.record, e.otherwise].filter(Boolean))
    .filter((r) => ids.includes(r!.id)).flatMap((r) => r!.beats.flatMap((b, beat) => b.choices.map((c) => ({ attackId: r!.id, beat, choiceKey: c.key, grade: 'safe' as const }))))
  let failures = opts.failDecide ?? 0
  const calls: { name: string; body: unknown }[] = []
  const invoke: Invoke = vi.fn(async (fn: string, { body }: { body: unknown }) => {
    const name = fn.replace('level1-session/', '') as Name
    calls.push({ name, body })
    if (name === 'decide' && failures > 0) { failures--; return { data: null, error: Object.assign(new Error('Failed to send a request to the Edge Function'), { name: 'FunctionsFetchError' }) } }
    try { return { data: await (HANDLERS[name] as (s: MemoryStore, u: string, b: unknown) => Promise<unknown>)(store, 'u1', body), error: null } }
    catch (e) { return { data: null, error: Object.assign(new Error(String(e)), { name: 'FunctionsHttpError', context: { status: (e as { status?: number }).status ?? 500 } }) } }
  })
  return { store, invoke, calls, api: createLevel1Api(invoke, { sleep: async () => {} }) }
}

const s = () => useSessionStore.getState()
const bySlot = (slot: string) => s().pack!.events.find((e) => e.slot === slot)!
/** The public action id whose content choice is `key` (labels are unique within a beat). */
function actionFor(role: string, eventId: string, key: string, beat = 0): string {
  const content = ROLES[role].events.find((e) => e.eventId === eventId)!.record.beats[beat]
  const label = content.actions.find((a) => a.choiceKey === key)!.label
  return (s().beatOf(eventId) as BeatView).actions.find((a) => a.label === label)!.id
}

beforeEach(() => { sessionStorage.clear(); s().reset() })

describe('role slots from the server session', () => {
  it('finance A2 is the CEO wire, hr A2 is the payroll change, A1 is the same mail', async () => {
    await s().start(server('Accounts Payable').api)
    const finance = { a1: bySlot('A1'), a2: bySlot('A2') }
    s().reset()
    await s().start(server('HR Generalist').api)
    const hr = { a1: bySlot('A1'), a2: bySlot('A2') }
    expect(s().pack!.role).toBe('hr')
    expect(finance.a2.eventId).toBe('finance-ceo-wire-request')
    expect(hr.a2.eventId).toBe('hr-friday-deposit-change')
    expect(hr.a1.eventId).toBe(finance.a1.eventId)
    expect(hr.a1.beat!.artifact).toEqual(finance.a1.beat!.artifact)
  })

  it('the v2 session store keeps no score, points or grade', async () => {
    await s().start(server('Accounts Payable').api)
    const keys = JSON.stringify(Object.keys(s())) + JSON.stringify(s().pack)
    expect(keys).not.toMatch(/score|points|grade|band/i)
  })

  it('slot F: the consequence beat only after an unsafe A4 (b) or D (a), otherwise the legitimate alert', async () => {
    const F = 'general-admin-pc-alert'
    const run = async (a4: string, d: string) => {
      sessionStorage.clear() // each in-memory server calls its session s1
      s().reset()
      await s().start(server('Office Administrator').api)
      expect(s().pack!.role).toBe('general')
      expect(bySlot('F').beat).toBeNull() // deferred: the server picks it when F opens
      await s().decide(bySlot('A4').eventId, actionFor('general', bySlot('A4').eventId, a4))
      await s().decide(bySlot('D').eventId, actionFor('general', bySlot('D').eventId, d))
      await s().open(F)
      return s().beatOf(F)!.host
    }
    expect(await run('b', 'b')).toBe('mobile.sms') // scanned the QR → the account-recovery text
    expect(await run('a', 'a')).toBe('pc.files') // plugged the USB in → the drive on the admin PC
    expect(await run('a', 'b')).toBe('pc.mail') // neither → the legitimate twin
  })

  it('a network failure on decide retries, and a double click never double-submits', async () => {
    const srv = server('Accounts Payable', { failDecide: 1 })
    await s().start(srv.api)
    const a1 = bySlot('A1').eventId
    const id = actionFor('finance', a1, 'b')
    await Promise.all([s().decide(a1, id, ['from']), s().decide(a1, id, ['from'])])
    const decides = srv.calls.filter((c) => c.name === 'decide')
    expect(decides).toHaveLength(2) // one failed send + one retry of the same request
    expect(decides[0].body).toEqual(decides[1].body)
    expect(srv.store.rows.filter((r) => r.eventId === a1)).toHaveLength(1)
    expect(s().isDecided(a1)).toBe(true)
    expect(s().current()?.eventId).not.toBe(a1)
  })

  it('a chain beat replaces the event beat and can move to another device', async () => {
    await s().start(server('Office Administrator').api)
    const c = bySlot('C').eventId // general: the inbox flood mail, then the "IT" call on the desk phone
    expect(s().beatOf(c)!.host).toBe('pc.mail')
    await s().decide(c, actionFor('general', c, 'a'))
    expect(s().isDecided(c)).toBe(false)
    expect(s().beatOf(c)!.host).toBe('deskPhone')
    expect(s().beatsOf(c).map((b) => b.host)).toEqual(['pc.mail', 'deskPhone'])
  })

  it('finish returns the server outcome for the end screen', async () => {
    await s().start(server('Accounts Payable').api)
    await s().finish()
    expect(s().outcome!.events).toHaveLength(15)
    expect(s().status).toBe('finished')
  })
})

describe('VITE_LEVEL1_V2', () => {
  it('flag off (or missing) keeps v1; only "true" turns v2 on', () => {
    expect(level1Variant({})).toBe('v1')
    expect(level1Variant({ VITE_LEVEL1_V2: 'false' })).toBe('v1')
    expect(level1Variant({ VITE_LEVEL1_V2: 'true' })).toBe('v2')
  })
})
