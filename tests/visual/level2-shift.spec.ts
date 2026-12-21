// Release gate G1 (Level 2): two server-composed days per run (General, General with Level 1 band Advanced, IT) through the real web UI and the real
// Unity WebGL build in public/level2, against the LOCAL stack only (VITE_LEVEL2_SERVER_SHIFTS=true, dev server :5175).
//
// What is real: key login, the dashboard route to /simulation/level-2, the Unity build booting in its iframe, the
// host's cybersim:ready → pack → pack-ack handshake (Unity must accept all 10 scenarios), the level2-shift Edge
// Function composing the day, server grading and storage.
// What is not: the 3D day itself. Unity's playthrough harness (U11) is Editor-only; this spec posts the decisions from
// inside the Unity iframe exactly as CyberSimBridge.jslib does (cybersim:result / session-end to the parent), picking
// the safe or unsafe choice from the pack Unity was given.
//
// Day 2: the day-1 shift row is moved back one calendar day (service role, local only), so /start composes day 2.
// Needs BASELINE_KEY, SUPABASE_TEST_ANON_KEY, SUPABASE_TEST_SERVICE_ROLE_KEY (local). Output: tmp/visual/L2-G1/.
import { expect, test, type Frame, type Page } from '@playwright/test'
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const OUT = 'tmp/visual/L2-G1'
mkdirSync(OUT, { recursive: true })
const KEY = process.env.BASELINE_KEY
const API = process.env.SUPABASE_TEST_URL ?? 'http://localhost:54321'
const SERVICE = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY
const BASE = 'http://localhost:5175'
const MIX = { email: 2, in_person: 2, phone: 1, sms: 1, web: 1 }
const CHANNEL: Record<string, string> = {
  PC_EMAIL: 'email', NPC_DIALOGUE: 'in_person', DOOR_VISITOR: 'in_person', PHONE_CALL: 'phone', MOBILE_CALL: 'phone',
  SMS: 'sms', PC_BROWSER: 'web', PC_POPUP: 'web', PC_CHAT: 'chat', USB: 'usb',
}
const SPOILERS = /\bpts\b|SCORE|THREAT|INVESTIGATE|\{\{|TechCorp/

// No trace: it copies every response, the 82 MB Unity data file included, and day 2 then never finished loading (the
// same build loads in 21-29 s without it). Unity's console goes to OUT/<role>-console.log instead.
test.use({ baseURL: BASE, trace: 'off', launchOptions: { args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] } })
test.describe.configure({ mode: 'default' })

type Choice = { key: string; grade?: string; halfRight?: boolean }
type Scenario = { id: string; isAttack: boolean; medium: string; beats: { choices: Choice[] }[] }
type Pack = { sessionId: string; saveKey: string; settings: { dayIndex: number; attackCount: number; legitCount: number }; scenarios: Scenario[] }
type Msg = { type: string; payload: any }

async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(`${API}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SERVICE!, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(init.headers ?? {}) },
  })
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`)
  return r.status === 204 ? null : r.json()
}
async function baseline(): Promise<{ id: string }> {
  const rows = (await rest('profiles?access_key=eq.EMP-BASELINE1&select=id')) as { id: string }[]
  if (!rows[0]) throw new Error('seed the local baseline employee first: npx tsx scripts/local/seed-baseline-user.ts')
  return rows[0]
}
/** The 6 Level 1 attacks the v2 office serves, all answered right (what a real Advanced player brings to day 1). */
const L1_EVENTS = ['l1main-workstation', 'l1main-bank-text', 'l1main-helpdesk-call', 'l1main-usb-washroom', 'l1main-courier-door', 'l1main-admin-process']
  .map((attackId) => ({ attackId, correct: true }))

/**
 * Local only: job role, Level 2 unlocked, no Level 2 history (shifts, results, sessions, staircase) and a known Level 1
 * history. The composer starts from the latest Level 1 band, so other runs (Level 1 G1) must not change what this
 * test composes: Level 1 sessions (decisions cascade) and results are cleared, and with `band` one server-style v2 result is written.
 */
async function prepare(jobRole: string, band: 'Advanced' | null) {
  const me = await baseline()
  await rest(`profiles?id=eq.${me.id}`, { method: 'PATCH', body: JSON.stringify({ job_role: jobRole, level: 2 }) })
  for (const t of ['level2_results', 'level2_sessions', 'level2_shifts', 'skill_state', 'level1_sessions', 'level1_results'])
    await rest(`${t}?user_id=eq.${me.id}`, { method: 'DELETE' })
  if (band) await rest('level1_results', { method: 'POST', body: JSON.stringify({ user_id: me.id, score: 1000, details: { version: '2', band, events: L1_EVENTS } }) })
  return me
}

async function login(p: Page) {
  await p.goto('/')
  for (let attempt = 1; ; attempt++) {
    await p.getByPlaceholder('ORG-XXXXXXXX / EMP-XXXXXXXX').fill(KEY!)
    await p.locator('button[type="submit"]').click()
    try { await p.waitForURL('**/dashboard', { timeout: 30_000, waitUntil: 'commit' }); return } catch (e) { if (attempt >= 4) throw e; await p.reload() }
  }
}

/** Every frame records cybersim:* messages it receives: the parent gets Unity's, the iframe gets the host's. */
async function recordMessages(p: Page, log: string) {
  p.on('console', (m) => appendFileSync(log, `${new Date().toISOString().slice(11, 23)} ${m.type()}: ${m.text().slice(0, 300)}\n`))
  p.on('crash', () => appendFileSync(log, 'PAGE CRASHED\n'))
  await p.addInitScript(() => {
    const w = window as unknown as { __cs: unknown[] }
    w.__cs = []
    window.addEventListener('message', (e) => { if (typeof e.data?.type === 'string' && e.data.type.startsWith('cybersim:')) w.__cs.push(e.data) })
  })
}
const inbox = (f: Page | Frame) => f.evaluate(() => (window as unknown as { __cs: Msg[] }).__cs ?? []) as Promise<Msg[]>
async function waitMsg(f: Page | Frame, type: string, timeout = 240_000, n = 1): Promise<Msg[]> {
  await f.waitForFunction(([t, k]) => ((window as unknown as { __cs?: { type: string }[] }).__cs ?? []).filter((m) => m.type === t).length >= (k as number), [type, n] as const, { timeout })
  return (await inbox(f)).filter((m) => m.type === type)
}
function unityFrame(p: Page): Frame {
  const f = p.frames().find((x) => /\/level2\//.test(x.url()))
  if (!f) throw new Error('no Level 2 iframe')
  return f
}

/** Opens Level 2 and returns the pack Unity was given, after Unity accepted all of it. */
async function openDay(p: Page, tag: string): Promise<{ pack: Pack; frame: Frame }> {
  await p.goto('/simulation/level-2')
  await p.waitForFunction(() => [...document.querySelectorAll('iframe')].some((f) => /\/level2\//.test(f.src)), null, { timeout: 60_000 })
  await waitMsg(p, 'cybersim:ready') // Unity booted and spoke first
  const frame = unityFrame(p)
  const [packMsg] = await waitMsg(frame, 'cybersim:pack')
  const pack = packMsg.payload as Pack
  const [ack] = await waitMsg(p, 'cybersim:pack-ack')
  expect(ack.payload, `${tag}: Unity accepted the whole server shift`).toMatchObject({ accepted: true, sessionId: pack.sessionId, scenarioCount: pack.scenarios.length })
  expect(ack.payload.rejectedIds ?? []).toEqual([])
  await p.waitForTimeout(3000)
  await p.screenshot({ path: `${OUT}/${tag}.png` })
  expect(await p.locator('body').innerText(), `${tag}: no hints on the host page`).not.toMatch(SPOILERS)
  return { pack, frame }
}

function checkPack(pack: Pack, day: number, role: string) {
  expect(pack.settings).toMatchObject({ dayIndex: day, attackCount: 7, legitCount: 3 })
  expect(pack.scenarios).toHaveLength(10)
  const attacks = pack.scenarios.filter((s) => s.isAttack)
  expect(attacks).toHaveLength(7)
  const mix: Record<string, number> = {}
  for (const s of attacks) mix[CHANNEL[s.medium]] = (mix[CHANNEL[s.medium]] ?? 0) + 1
  expect(mix).toEqual(MIX)
  for (const s of pack.scenarios) expect(s.id.startsWith(`${role}-`), s.id).toBe(true)
  expect(JSON.stringify(pack)).not.toMatch(/\{\{|TechCorp/)
}

/** Posts every decision from inside the Unity frame (as the bridge does) and ends the day. */
async function playDay(p: Page, frame: Frame, pack: Pack, mode: 'safe' | 'unsafe') {
  const results = pack.scenarios.map((s, i) => {
    const want = mode === 'safe' ? 'safe' : (s.isAttack ? 'unsafe' : 'overcautious')
    const c = s.beats[0].choices.find((x) => x.grade === want && !x.halfRight) ?? s.beats[0].choices.find((x) => x.grade !== 'safe') ?? s.beats[0].choices[0]
    return { clientAttemptId: `g1-${pack.sessionId}-${i}`, sessionId: pack.sessionId, saveKey: pack.saveKey, scenarioId: s.id, choiceKey: c.key, beat: 0 }
  })
  // One decision at a time, as in play. Like Unity's outbox, an unacknowledged result is sent again with the same id
  // (a failed write is never acknowledged; the server stores an id once, checked by the row counts below).
  for (const r of results) {
    for (let attempt = 1; ; attempt++) {
      await frame.evaluate((x) => window.parent.postMessage({ type: 'cybersim:result', payload: x }, window.location.origin), r)
      const acked = await frame.waitForFunction((id) => (window as unknown as { __cs: Msg[] }).__cs.some((m) => m.type === 'cybersim:result-ack' && m.payload?.clientAttemptId === id), r.clientAttemptId, { timeout: 45_000 }).then(() => true, () => false)
      if (acked) break
      console.log(`resend ${r.scenarioId} (attempt ${attempt} not acknowledged)`)
      expect(attempt, `${r.scenarioId} stored within 4 attempts`).toBeLessThan(4)
    }
  }
  const end = { sessionEndId: `g1-end-${pack.sessionId}`, sessionId: pack.sessionId, saveKey: pack.saveKey, reason: 'day-complete', durationSeconds: 900 }
  await frame.evaluate((e) => window.parent.postMessage({ type: 'cybersim:session-end', payload: e }, window.location.origin), end)
  await waitMsg(frame, 'cybersim:session-end-ack', 120_000)
  return results
}

// [test name, training role, job role, Level 1 band (null = no Level 1 result, so the composer starts at Beginner)]
const RUNS: [string, string, string, 'Advanced' | null][] = [
  ['general', 'general', 'Office Administrator', null],
  ['general-advanced', 'general', 'Office Administrator', 'Advanced'],
  ['it', 'it', 'IT Support', null],
]

test.describe('Level 2 G1: two server days per role through the web UI and the Unity build', () => {
  test.skip(!KEY || !SERVICE, 'BASELINE_KEY and SUPABASE_TEST_SERVICE_ROLE_KEY (local) are needed')
  test.setTimeout(1_200_000)
  test.afterAll(async () => { if (KEY && SERVICE) { const me = await baseline(); await rest(`profiles?id=eq.${me.id}`, { method: 'PATCH', body: JSON.stringify({ job_role: 'general', level: 1 }) }) } })

  for (const [name, role, jobRole, band] of RUNS) {
    test(`${name}: day 1 and day 2 stored and graded by the server`, async ({ browser }) => {
      const me = await prepare(jobRole, band)
      const log = `${OUT}/${name}-console.log`
      writeFileSync(log, '')
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
      let p = await ctx.newPage()
      await recordMessages(p, log)
      await login(p)

      // Day 1: General all safe, IT all unsafe (exercises the onWrong callbacks on day 2).
      const day1Mode = role === 'general' ? 'safe' : 'unsafe'
      const d1 = await openDay(p, `${name}-day1`)
      checkPack(d1.pack, 1, role)
      await playDay(p, d1.frame, d1.pack, day1Mode)
      const shifts1 = (await rest(`level2_shifts?user_id=eq.${me.id}&select=id,shift_date,day_index`)) as { id: string; shift_date: string; day_index: number }[]
      expect(shifts1).toHaveLength(1)
      const res1 = (await rest(`level2_results?shift_id=eq.${shifts1[0].id}&select=scenario_id,grade,correct`)) as { correct: boolean }[]
      expect(res1).toHaveLength(10)
      expect(res1.filter((r) => r.correct).length).toBe(day1Mode === 'safe' ? 10 : 0)
      const sess1 = (await rest(`level2_sessions?user_id=eq.${me.id}&select=played,safe,reason`)) as unknown[]
      expect(sess1).toHaveLength(1)

      // Day 2: move day 1 back a calendar day (local only), then open Level 2 again.
      const prev = new Date(`${shifts1[0].shift_date}T00:00:00Z`); prev.setUTCDate(prev.getUTCDate() - 1)
      await rest(`level2_shifts?id=eq.${shifts1[0].id}`, { method: 'PATCH', body: JSON.stringify({ shift_date: prev.toISOString().slice(0, 10) }) })
      // The player comes back the next day: a new tab, still signed in, with day 1's Unity instance gone.
      await p.close()
      p = await ctx.newPage()
      await recordMessages(p, log)
      const d2 = await openDay(p, `${name}-day2`)
      checkPack(d2.pack, 2, role)
      const seen = new Set(d1.pack.scenarios.filter((s) => s.isAttack).map((s) => s.id))
      for (const s of d2.pack.scenarios.filter((x) => x.isAttack)) expect(seen.has(s.id), `day 2 repeats ${s.id}`).toBe(false)
      await playDay(p, d2.frame, d2.pack, 'safe')
      const shifts2 = (await rest(`level2_shifts?user_id=eq.${me.id}&select=id,day_index&order=day_index`)) as { id: string; day_index: number }[]
      expect(shifts2.map((s) => s.day_index)).toEqual([1, 2])
      const res2 = (await rest(`level2_results?shift_id=eq.${shifts2[1].id}&select=correct`)) as { correct: boolean }[]
      expect(res2).toHaveLength(10)
      expect(res2.every((r) => r.correct)).toBe(true)
      expect((await rest(`skill_state?user_id=eq.${me.id}&select=family`)) as unknown[]).not.toHaveLength(0)
      // Every beat the server sent sits inside the shift: Unity reports a beat at or after 17:00 as unreachable.
      expect(readFileSync(log, 'utf8'), 'Unity: unreachable beat').not.toContain('unreachable beat')
      console.log(`L2 G1 ${name}: day 1 ${day1Mode} ${res1.filter((r) => r.correct).length}/10 correct, day 2 safe 10/10; shifts ${shifts2.length}`)
      await ctx.close()
    })
  }
})
