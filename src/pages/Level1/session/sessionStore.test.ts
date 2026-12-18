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
  it('L1-RESET: every role plays main\'s six attacks, identical across roles', async () => {
    await s().start(server('Accounts Payable').api)
    const finance = s().pack!.events
    s().reset()
    await s().start(server('HR Generalist').api)
    expect(s().pack!.role).toBe('hr')
    const hr = s().pack!.events
    expect(hr.map((e) => e.eventId)).toEqual(['l1main-workstation', 'l1main-bank-text', 'l1main-helpdesk-call', 'l1main-usb-washroom', 'l1main-courier-door', 'l1main-admin-process'])
    expect(hr.map((e) => e.eventId)).toEqual(finance.map((e) => e.eventId))
    expect(hr.map((e) => e.beat!.artifact)).toEqual(finance.map((e) => e.beat!.artifact))
  })

  it('the v2 session store keeps no score, points or grade', async () => {
    await s().start(server('Accounts Payable').api)
    const keys = JSON.stringify(Object.keys(s())) + JSON.stringify(s().pack)
    expect(keys).not.toMatch(/score|points|grade|band/i)
  })

  it('the USB: plug it in → the drive opens on the PC; leave it and report → decided at once', async () => {
    const run = async (key: string) => {
      sessionStorage.clear() // each in-memory server calls its session s1
      s().reset()
      await s().start(server('Office Administrator').api)
      const d = bySlot('D').eventId
      await s().decide(d, actionFor('general', d, key))
      return { decided: s().isDecided(d), hosts: s().beatsOf(d).map((b) => b.host) }
    }
    expect(await run('a')).toEqual({ decided: false, hosts: ['usb', 'pc.files'] })
    expect(await run('b')).toEqual({ decided: true, hosts: ['usb'] })
  })

  it('a network failure on decide retries, and a double click never double-submits', async () => {
    const srv = server('Accounts Payable', { failDecide: 1 })
    await s().start(srv.api)
    const a1 = bySlot('B').eventId
    const id = actionFor('finance', a1, 'b')
    await Promise.all([s().decide(a1, id, ['from']), s().decide(a1, id, ['from'])])
    const decides = srv.calls.filter((c) => c.name === 'decide')
    expect(decides).toHaveLength(2) // one failed send + one retry of the same request
    expect(decides[0].body).toEqual(decides[1].body)
    expect(srv.store.rows.filter((r) => r.eventId === a1)).toHaveLength(1)
    expect(s().isDecided(a1)).toBe(true)
    expect(s().current()?.eventId).not.toBe(a1)
  })

  it('a chain beat replaces the event beat (the workstation: one mail after another)', async () => {
    await s().start(server('Office Administrator').api)
    const c = bySlot('A1').eventId
    expect(s().beatOf(c)!.host).toBe('pc.mail')
    await s().decide(c, actionFor('general', c, 'b'))
    expect(s().isDecided(c)).toBe(false)
    expect(s().beatsOf(c).map((b) => b.host)).toEqual(['pc.mail', 'pc.mail'])
  })

  it('finish returns the server outcome for the end screen', async () => {
    await s().start(server('Accounts Payable').api)
    await s().finish()
    expect(s().outcome!.events).toHaveLength(6)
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
