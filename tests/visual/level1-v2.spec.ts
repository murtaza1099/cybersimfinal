// Task C4: Level 1 v2 from the server session (VITE_LEVEL1_V2=true, dev server on :5174), against the local stack.
// One full session per role and mode through the real UI: all-safe must end Advanced, all-unsafe Beginner (the
// server grades; the test only picks which button to press, from the content pack and the local answer keys).
// Every device is driven as a player would: the PC (Mail, Browser, Files, Chat, intranet, pop-ups, Win+R), the
// personal phone (Messages), the desk phone (ring → answer → conversation → hold → keypad check → decide), the USB
// and the door. Needs BASELINE_KEY, SUPABASE_TEST_ANON_KEY and SUPABASE_TEST_SERVICE_ROLE_KEY (local only: switches
// the seeded employee's job_role and clears its unfinished session). Screenshots → tmp/visual/C4/.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'

const OUT = 'tmp/visual/L1-RESET'
mkdirSync(OUT, { recursive: true })
const KEY = process.env.BASELINE_KEY
const API = process.env.SUPABASE_TEST_URL ?? 'http://localhost:54321'
const SERVICE = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY
const BASE = 'http://localhost:5174'
const SIZES: [number, number][] = [[1366, 768], [1440, 900], [1920, 1080]]

test.use({ baseURL: BASE, launchOptions: { args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] } })
// One at a time (one test employee), but a failed run does not skip the rest.
test.describe.configure({ mode: 'default' })
/** PW_FAST=1: play only, no screenshots (the 3-size captures take most of a run's time). */
const FAST = !!process.env.PW_FAST

// ── content and answer keys (Node side) ──────────────────────────────────────────────────────────────────────────
type CAction = { id: string; control: string; arg: string; choiceKey: string; label: string }
type CBeat = { host: string; actions: CAction[] }
type CRecord = { id: string; beats: CBeat[] }
type CEvent = { eventId: string; slot: string | null; record: CRecord; otherwise?: CRecord }
const PACKS = (JSON.parse(readFileSync('supabase/functions/_shared/level1-packs.json', 'utf8')) as { roles: Record<string, { events: CEvent[] }> }).roles

type BAction = { id: string; control: string; arg: string; label: string }
type Node = { id: string; speaker?: string; text?: string; replies: { text: string; next?: string; action?: string }[] }
type BBeat = { host: string; actions: BAction[]; supportingData?: { key: string; label?: string; value?: string }[]; dialogue?: { start: string; nodes: Node[] }; artifact?: Record<string, string> }
type Snap = { status: string; role?: string; cur: null | { eventId: string; n: number; beat: BBeat | null }; band?: string; score?: number }

async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(`${API}/rest/v1/${path}`, { ...init, headers: { apikey: SERVICE!, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(init.headers ?? {}) } })
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`)
  return r.status === 204 ? null : r.json()
}
let GRADES: Map<string, string> | null = null
async function grades() {
  if (!GRADES) {
    const rows = await rest('attack_answer_keys?select=attack_id,beat,choice_key,grade&limit=5000') as { attack_id: string; beat: number; choice_key: string; grade: string }[]
    GRADES = new Map(rows.map((r) => [`${r.attack_id}|${r.beat}|${r.choice_key}`, r.grade]))
  }
  return GRADES
}
/** Local only: the seeded employee gets this job role and no unfinished session, so /start makes a new one. */
async function prepareEmployee(jobRole: string) {
  const [me] = await rest(`profiles?access_key=eq.${KEY}&select=id`) as { id: string }[]
  await rest(`profiles?id=eq.${me.id}`, { method: 'PATCH', body: JSON.stringify({ job_role: jobRole }) })
  const open = await rest(`level1_sessions?user_id=eq.${me.id}&finished_at=is.null&select=id`) as { id: string }[]
  for (const s of open) {
    await rest(`level1_decisions?session_id=eq.${s.id}`, { method: 'DELETE' })
    await rest(`level1_sessions?id=eq.${s.id}`, { method: 'DELETE' })
  }
}

const sig = (a: { control: string; arg: string }[]) => a.map((x) => `${x.control}|${x.arg}`).join(';')
/** The content beat the browser beat came from (same host and controls, in order: beatView keeps the order). */
function contentOf(role: string, eventId: string, beat: BBeat) {
  const ev = PACKS[role].events.find((e) => e.eventId === eventId)!
  for (const rec of [ev.record, ev.otherwise].filter((r): r is CRecord => !!r)) {
    for (const [idx, b] of rec.beats.entries()) if (b.host === beat.host && sig(b.actions) === sig(beat.actions)) return { rec, idx, b }
  }
  throw new Error(`no content beat for ${eventId} ${beat.host} ${sig(beat.actions)}`)
}
const ORDER: Record<'safe' | 'unsafe', string[]> = { safe: ['safe'], unsafe: ['unsafe', 'partial', 'overcautious'] }
async function pick(role: string, eventId: string, beat: BBeat, mode: 'safe' | 'unsafe'): Promise<BAction> {
  const g = await grades()
  const { rec, idx, b } = contentOf(role, eventId, beat)
  const graded = beat.actions.map((a, i) => ({ a, grade: g.get(`${rec.id}|${idx}|${b.actions[i].choiceKey}`) }))
  for (const want of ORDER[mode]) { const hit = graded.find((x) => x.grade === want); if (hit) return hit.a }
  return graded.find((x) => x.grade !== 'safe')?.a ?? graded[0].a
}

// ── the page ────────────────────────────────────────────────────────────────────────────────────────────────────
const snap = (p: Page) => p.evaluate((): Snap => {
  const s = (window as unknown as { __level1: { session: { getState: () => any } } }).__level1.session.getState()
  const cur = s.current()
  return { status: s.status, role: s.pack?.role, band: s.outcome?.band, score: s.outcome?.score, cur: cur && { eventId: cur.eventId, n: s.beatsOf(cur.eventId).length, beat: s.beatOf(cur.eventId) } }
})
const PLACE: Record<string, string> = { 'pc.mail': 'pc', 'pc.browser': 'pc', 'pc.popup': 'pc', 'pc.files': 'pc', 'mobile.sms': 'phone', deskPhone: 'deskPhone', usb: 'usb', lobbyDoor: 'door', 'npc.approach': 'door' }
const POINT: Record<string, number> = { pc: 1, phone: 4, deskPhone: 5, usb: 6, door: 7 }
const DEVICE: Record<string, string> = { pc: 'v2-pc', phone: 'personal-phone', deskPhone: 'desk-phone', usb: 'world-card', door: 'world-card' }

async function login(p: Page) {
  await p.goto('/')
  // A busy machine can push the local key-login function past its CPU limit; sign in again rather than fail the day.
  for (let attempt = 1; ; attempt++) {
    await p.getByPlaceholder('ORG-XXXXXXXX / EMP-XXXXXXXX').fill(KEY!)
    await p.locator('button[type="submit"]').click()
    try { await p.waitForURL('**/dashboard', { timeout: 30_000, waitUntil: 'commit' }); return }
    catch (e) { if (attempt >= 4) throw e; await p.reload() }
  }
}
async function enter(p: Page) {
  await p.goto('/simulation/level-1')
  await p.getByText('BEGIN MISSION').waitFor({ timeout: 120_000 })
  await p.getByText('BEGIN MISSION').click()
  await p.waitForFunction(() => !!(window as unknown as { __level1?: unknown }).__level1)
  await p.getByTestId('v2-notice').waitFor({ timeout: 120_000 })
}

const visible = async (l: Locator) => (await l.count()) > 0 && (await l.first().isVisible())
async function toScene(p: Page) {
  for (let i = 0; i < 4; i++) {
    if (await visible(p.getByTestId('response-recorded'))) { await p.getByRole('button', { name: /return to office/i }).click(); continue }
    if (await visible(p.getByTestId('v2-pc'))) { await p.getByTestId('leave-desk').click(); continue }
    if (await visible(p.getByTestId('personal-phone'))) { await p.getByRole('button', { name: 'Put the phone down' }).click(); continue }
    for (const id of ['desk-phone', 'world-card']) if (await visible(p.getByTestId(id))) await p.getByTestId(id).getByRole('button', { name: 'Back to office' }).click()
    return
  }
}
async function openPlace(p: Page, place: string) {
  await toScene(p)
  const go = p.locator(`[data-go="${place}"]`)
  if (await visible(go)) await go.click()
  else await p.locator(`[data-hotspot="${POINT[place]}"]`).first().dispatchEvent('click')
  await p.getByTestId(DEVICE[place]).waitFor({ timeout: 15_000 })
}

// PC
const pcRoot = (p: Page) => p.getByTestId('v2-pc')
async function closeWindows(p: Page, keep?: string) {
  const wins = pcRoot(p).locator('[data-window]')
  for (let i = (await wins.count()) - 1; i >= 0; i--) {
    const w = wins.nth(i)
    const id = await w.getAttribute('data-window')
    if (id !== keep && !id?.startsWith('popup:')) await w.getByRole('button', { name: 'Close' }).click()
  }
}
async function app(p: Page, name: string) {
  await closeWindows(p, { Mail: 'mail', Browser: 'browser', 'File Explorer': 'files', Chat: 'chat' }[name])
  const win = pcRoot(p).locator(`[data-window="${{ Mail: 'mail', Browser: 'browser', 'File Explorer': 'files', Chat: 'chat' }[name]}"]`)
  if (!(await visible(win))) await pcRoot(p).getByRole('button', { name: new RegExp(`^${name}$`) }).click()
  await win.waitFor()
  return win
}
const ctl = (root: Locator, control: string, arg: string) => root.locator(`[data-control="${control}:${arg}"], [data-control="${control}"]`).first()

async function onPc(p: Page, item: string, beat: BBeat, a: BAction) {
  const c = a.control
  if (c === 'chat.reply.send') {
    const chat = await app(p, 'Chat')
    await chat.locator(`[data-convo="${a.arg}"]`).click()
    return chat.locator(`[data-control="chat.reply.send:${a.arg}"][data-item="${item}"]`).click()
  }
  if (c === 'work.action') {
    const br = await app(p, 'Browser')
    await br.getByRole('tab').first().click()
    return br.locator(`[data-control="work.action:${a.arg}"][data-item="${item}"]`).click()
  }
  if (beat.host === 'pc.popup') {
    const pop = pcRoot(p).locator(`[data-window="popup:${item}"]`)
    await closeWindows(p)
    return ctl(pop, c, a.arg).click()
  }
  if (beat.host === 'pc.mail') {
    const mail = await app(p, 'Mail')
    await mail.locator(`[data-mail="${item}"]`).click()
    if (c === 'mail.reply.send') await mail.locator('[data-control="reply"]').click()
    if (c === 'mail.forward.send') await mail.locator('[data-control="forward"]').click()
    return ctl(mail, c, a.arg).click()
  }
  if (beat.host === 'pc.browser') {
    const br = await app(p, 'Browser')
    await br.locator(`[data-tab="${item}"]`).click()
    if (c === 'browser.tab.close') return br.locator(`[data-tab="${item}"] [data-control="browser.tab.close"]`).click()
    if (c === 'browser.report') { await br.getByRole('button', { name: 'Settings and more' }).click(); return br.locator('[data-control="browser.report"]').click() }
    if (c === 'browser.download.run') {
      const marker = br.locator(`[data-marker="${a.label}"]`)
      if (await visible(marker)) await marker.click()
      else await br.locator('[data-marker]').first().click()
      return ctl(br, c, a.arg).click()
    }
    if (c === 'run.execute') { // ClickFix: copy what the page gives, Win+R, paste, OK
      await br.locator('[data-marker]').filter({ hasText: /copy/i }).first().click()
      await pcRoot(p).getByTestId('pc-root').focus()
      await p.keyboard.press('Meta+r')
      const run = pcRoot(p).getByRole('dialog', { name: 'Run' })
      await run.getByRole('textbox').focus()
      await p.keyboard.press('Control+v')
      return run.getByRole('button', { name: 'OK' }).click()
    }
    return ctl(br, c, a.arg).click()
  }
  if (beat.host === 'pc.files') {
    const fx = await app(p, 'File Explorer')
    await fx.getByRole('button', { name: /\([D-Z]:\)/ }).first().click()
    if (c === 'files.eject') return fx.locator('[data-control="files.eject"]').click()
    await fx.locator(`[data-file="${a.arg}"]`).click({ button: 'right' })
    return pcRoot(p).locator(`[data-menu="${{ 'files.open': 'Open', 'files.delete': 'Delete', 'files.report': 'Report to IT' }[c]}"]`).click()
  }
  throw new Error(`no PC route for ${beat.host} ${c}`)
}

/** The desk phone end to end: ring → caller ID → answer → (hold → keypad check → resume) → conversation or hang up / dial. */
async function onDeskPhone(p: Page, eventId: string, beat: BBeat, a: BAction, checks: string[]) {
  const phone = p.getByTestId('desk-phone')
  const ringing = await visible(phone.getByTestId('incoming-call'))
  const path = beat.dialogue ? dialoguePath(beat.dialogue, a.id) : null
  if (ringing && (path || a.control === 'phone.hangup' || a.control === 'phone.dial')) {
    await expect(phone.getByTestId('incoming-call')).toContainText(beat.artifact?.from ?? '')
    await phone.getByRole('button', { name: 'Answer' }).click()
    await phone.getByTestId('in-call').waitFor()
    // A check on the keypad while the caller holds: someone answers, nothing is decided.
    const row = (beat.supportingData ?? []).find((r) => r.key.startsWith('verify.') && /\d{3}-\d{4}/.test(r.label ?? ''))
    if (row) {
      await phone.getByRole('button', { name: 'Hold' }).click()
      await phone.getByTestId('on-hold').waitFor()
      for (const d of /\d{3}-\d{4}/.exec(row.label!)![0].replace('-', '')) await phone.getByRole('button', { name: `Key ${d}`, exact: true }).click()
      await phone.getByRole('button', { name: 'Call', exact: true }).click()
      await expect(phone.getByTestId('dial-result')).toContainText((row.value ?? '').slice(0, 30))
      expect((await snap(p)).cur?.eventId).toBe(eventId)
      await phone.getByRole('button', { name: 'Resume call' }).click()
      checks.push(`dial-check ${row.label}`)
    }
  }
  if (path) {
    for (const r of path) await phone.locator(`[data-reply="${r}"]`).first().click({ timeout: 60_000 })
    return
  }
  if (a.control === 'phone.hangup') return phone.getByRole('button', { name: ringing ? 'Hang up' : 'Decline' }).first().click()
  if (a.control === 'phone.dial') return dialOn(phone, a.arg)
  throw new Error(`no desk phone route for ${a.control}`)
}
async function dialOn(phone: Locator, number: string) {
  if (await visible(phone.getByTestId('in-call'))) await phone.getByRole('button', { name: 'Hold' }).click()
  for (const d of number.replace(/\D/g, '').slice(-7)) await phone.getByRole('button', { name: `Key ${d}`, exact: true }).click()
  await phone.getByRole('button', { name: 'Call', exact: true }).click()
}
/** Replies to click, from the start node, to reach a reply that takes this action. */
function dialoguePath(d: { start: string; nodes: Node[] }, actionId: string): string[] | null {
  const queue: [string, string[]][] = [[d.start, []]]
  const seen = new Set<string>()
  while (queue.length) {
    const [id, path] = queue.shift()!
    if (seen.has(id)) continue
    seen.add(id)
    const node = d.nodes.find((n) => n.id === id)
    if (!node) continue
    for (const r of node.replies) {
      if (r.action === actionId) return [...path, `action:${actionId}`]
      if (r.next) queue.push([r.next, r.text ? [...path, `next:${r.next}`] : path]) // a blank reply: the line moves on by itself
    }
  }
  return null
}

async function perform(p: Page, eventId: string, n: number, beat: BBeat, a: BAction, checks: string[]) {
  const place = PLACE[beat.host]
  const item = `${eventId}#${n - 1}`
  // Controls that live on another device: the PC (chat, intranet), the desk phone (a call out).
  if (a.control === 'chat.reply.send' || a.control === 'work.action') { await openPlace(p, 'pc'); return onPc(p, item, beat, a) }
  if (place === 'pc') {
    if (a.control === 'phone.dial') { await openPlace(p, 'deskPhone'); return dialOn(p.getByTestId('desk-phone'), a.arg) }
    await openPlace(p, 'pc'); return onPc(p, item, beat, a)
  }
  if (place === 'phone') {
    await openPlace(p, 'phone')
    const ph = p.getByTestId('personal-phone')
    if (a.control === 'sms.report' || a.control === 'sms.block') { await ph.getByRole('button', { name: 'More options' }).click(); return ph.locator(`[data-control="${a.control}"]`).click() }
    if (a.control === 'phone.dial') {
      const num = `${a.arg.replace(/\D/g, '').slice(-7, -4)}-${a.arg.replace(/\D/g, '').slice(-4)}`
      const inText = ph.locator(`[data-dial="${num}"]`)
      if (await visible(inText)) return inText.click()
      await openPlace(p, 'deskPhone'); return dialOn(p.getByTestId('desk-phone'), a.arg)
    }
    return ctl(ph, a.control, a.arg).click()
  }
  if (place === 'deskPhone') { await openPlace(p, 'deskPhone'); return onDeskPhone(p, eventId, beat, a, checks) }
  await openPlace(p, place) // usb, door: the visitor's conversation can decide too
  const card = p.getByTestId('world-card')
  const path = beat.dialogue ? dialoguePath(beat.dialogue, a.id) : null
  if (path && a.control !== 'phone.dial') { for (const r of path) await card.locator(`[data-reply="${r}"]`).first().click({ timeout: 60_000 }); return }
  return card.locator(`[data-control="${a.control}:${a.arg}"]`).click()
}

const SPOILERS = /\bpts\b|SCORE|THREAT|INVESTIGATE|\{\{|TechCorp|Correct|Wrong|RESPONSE RECORDED/

async function playDay(p: Page, role: string, mode: 'safe' | 'unsafe', shots: { sizes: boolean; zoom: number }) {
  const shot = new Set<string>()
  const checks: string[] = []
  const voiceMissing: string[] = []
  const tag = `${role}-${mode}`
  const log = (line: string) => { console.log(`[attack] ${tag} | ${line}`); appendFileSync(`${OUT}/attacks.log`, `${tag} | ${line}\n`) }
  const voice = (line: string) => { console.log(`[voice] ${tag} | ${line}`); appendFileSync(`${OUT}/voice.log`, `${tag} | ${line}\n`) }
  const capture = async (what: string) => {
    if (FAST || shot.has(what)) return
    shot.add(what)
    if (!shots.sizes) return p.screenshot({ path: `${OUT}/${tag}-${what}.png` })
    const vp = p.viewportSize()!
    for (const [w, h] of SIZES) {
      await p.setViewportSize({ width: Math.round(w / shots.zoom), height: Math.round(h / shots.zoom) })
      await p.waitForTimeout(500)
      await p.screenshot({ path: `${OUT}/${tag}-${what}-${w}x${h}-${Math.round(shots.zoom * 100)}.png` })
    }
    await p.setViewportSize(vp)
  }
  for (let guard = 0; guard < 40; guard++) {
    let s = await snap(p)
    if (!s.cur) break
    if (!s.cur.beat) { await p.waitForFunction(() => { const st = (window as any).__level1.session.getState(); return !st.current() || !!st.beatOf(st.current().eventId) }); s = await snap(p) }
    const { eventId, n, beat } = s.cur!
    const a = await pick(role, eventId, beat!, mode)
    const g = await grades()
    const { rec, idx, b } = contentOf(role, eventId, beat!)
    const grade = g.get(`${rec.id}|${idx}|${b.actions[beat!.actions.indexOf(a)].choiceKey}`)
    log(`${eventId}#${idx} | ${beat!.host} | ${a.label} (${a.control}${a.arg ? `:${a.arg}` : ''}) | ${grade}`)
    await toScene(p)
    await p.getByTestId('v2-notice').waitFor({ timeout: 15_000 }).catch(() => {})
    await capture(`notice-${PLACE[beat!.host]}`)
    expect(await p.locator('body').innerText(), `no hints before a decision (${eventId})`).not.toMatch(SPOILERS)
    await perform(p, eventId, n, beat!, a, checks)
    await capture(`device-${PLACE[beat!.host]}`)
    await p.waitForFunction(([id, k]) => {
      const st = (window as any).__level1.session.getState()
      return st.status === 'error' || st.decided.includes(id) || st.beatsOf(id).length > k
    }, [eventId, n] as const, { timeout: 120_000 }) // the client retries a 503 / slow cold start with backoff
    expect((await snap(p)).status, `server answered ${eventId}`).not.toBe('error')
    expect(await visible(p.getByTestId('response-recorded')), 'no "Response recorded" screen').toBe(false)
    if (beat!.dialogue) {
      // Every line said: a voice, and the subtitle on screen is the same text.
      const said = await p.evaluate(() => (window as unknown as { __l1voice?: { who: string; text: string; voice: string }[] }).__l1voice ?? [])
      const shown = await p.locator('[data-testid="dialogue"]').allInnerTexts().catch(() => [] as string[])
      for (const node of beat!.dialogue.nodes) {
        const v = said.find((x) => x.text === node.text)
        if (!v) continue // a line on a path not taken
        const sub = shown.join('\n').includes(node.text ?? '') || !(await visible(p.locator('[data-testid="dialogue"]')))
        const ok = v.voice !== 'none' && sub
        voice(`${eventId} | ${node.speaker}: ${node.text} | ${v.voice} | ${ok ? 'OK' : 'missing'}`)
        if (!ok) voiceMissing.push(`${eventId}: ${node.speaker}: ${node.text}`)
      }
    }
  }
  await toScene(p)
  await p.getByTestId('result-summary').waitFor({ timeout: 60_000 })
  await capture('end')
  return { ...(await snap(p)), checks, voiceMissing }
}

const ROLES: [string, string][] = [['general', 'Office Administrator'], ['finance', 'Accounts Payable'], ['hr', 'HR Generalist'], ['it', 'IT Support'], ['software-engineer', 'Software Engineer'], ['exec', 'Director']]

test.describe('Level 1 v2: one full session per role', () => {
  test.skip(!KEY || !SERVICE, 'BASELINE_KEY and SUPABASE_TEST_SERVICE_ROLE_KEY (local) are needed')
  test.setTimeout(1_800_000) // a whole day through the real UI; a busy machine needs well over 15 min
  test.afterAll(async () => { if (KEY && SERVICE) await prepareEmployee('general') })

  for (const [role, jobRole] of ROLES) {
    for (const mode of ['safe', 'unsafe'] as const) {
      const zoom = role === 'general' ? (mode === 'safe' ? 1 : 1.25) : 1
      test(`${role} all-${mode} → ${mode === 'safe' ? 'Advanced' : 'Beginner'}`, async ({ browser }) => {
        await prepareEmployee(jobRole)
        const ctx = await browser.newContext({ viewport: { width: Math.round(1440 / zoom), height: Math.round(900 / zoom) }, deviceScaleFactor: zoom })
        const p = await ctx.newPage()
        await login(p)
        await enter(p)
        const r = await playDay(p, role, mode, { sizes: role === 'general' && !FAST, zoom })
        expect(r.role).toBe(role)
        expect(r.status).toBe('finished')
        console.log(`${role} all-${mode}: ${r.band} ${r.score} · ${r.checks.join(' · ') || 'no desk-phone checks'}`)
        expect(r.band).toBe(mode === 'safe' ? 'Advanced' : 'Beginner')
        // Release gate G1: all-safe >= 800, all-unsafe < 400; every spoken line has a voice and its subtitle.
        if (mode === 'safe') expect(r.score!).toBeGreaterThanOrEqual(800)
        else expect(r.score!).toBeLessThan(400)
        expect(r.voiceMissing, 'lines without a voice or subtitle').toEqual([])
        await expect(p.getByTestId('result-summary')).toContainText(mode === 'safe' ? 'Advanced' : 'Beginner', { ignoreCase: true })
        await ctx.close()
      })
    }
  }

  test('general all-safe at 150 % (screens at 3 sizes)', async ({ browser }) => {
    test.skip(FAST, 'PW_FAST: no screenshot run')
    await prepareEmployee('Office Administrator')
    const ctx = await browser.newContext({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1.5 })
    const p = await ctx.newPage()
    await login(p)
    await enter(p)
    const r = await playDay(p, 'general', 'safe', { sizes: true, zoom: 1.5 })
    expect(r.band).toBe('Advanced')
    await ctx.close()
  })
})
