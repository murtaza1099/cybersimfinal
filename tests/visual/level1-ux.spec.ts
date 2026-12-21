// L1-UX: the office view of Level 1 v2 at 1920x1080, 1366x768, 1280x720 and a narrow 800x600 window, against the
// LOCAL stack (dev server :5174, PW_SERVER=v2). One session; the window is resized between captures. At every size:
// the compact HUD, the objective stack, EXIT, Help, the start hint and the "Progress saved" toast do not overlap and
// stay on screen; nothing visible is under 13 px. Also: a drag looks around and never opens a "?" (only a click does);
// the camera stays inside the room; hovering a "?" names the place; Help and Esc. Decisions here are made through the
// session store with the beat's first action (this spec checks layout, not grading). Screenshots → docs/refcams/L1-ux/.
// Needs BASELINE_KEY, SUPABASE_TEST_ANON_KEY, SUPABASE_TEST_SERVICE_ROLE_KEY (local only).
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const OUT = 'docs/refcams/L1-ux'
mkdirSync(OUT, { recursive: true })
const KEY = process.env.BASELINE_KEY
const API = process.env.SUPABASE_TEST_URL ?? 'http://localhost:54321'
const SERVICE = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY
const SIZES: [number, number][] = [[1920, 1080], [1366, 768], [1280, 720], [800, 600]]
const tag = ([w, h]: [number, number]) => `${w}x${h}`

test.use({ baseURL: 'http://localhost:5174', launchOptions: { args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] } })

async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(`${API}/rest/v1/${path}`, { ...init, headers: { apikey: SERVICE!, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(init.headers ?? {}) } })
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`)
  return r.status === 204 ? null : r.json()
}
/** Local only: General, and no unfinished Level 1 session (so /start makes a new one). */
async function prepare() {
  const [me] = await rest(`profiles?access_key=eq.${KEY}&select=id`) as { id: string }[]
  await rest(`profiles?id=eq.${me.id}`, { method: 'PATCH', body: JSON.stringify({ job_role: 'general' }) })
  for (const s of await rest(`level1_sessions?user_id=eq.${me.id}&finished_at=is.null&select=id`) as { id: string }[]) {
    await rest(`level1_decisions?session_id=eq.${s.id}`, { method: 'DELETE' })
    await rest(`level1_sessions?id=eq.${s.id}`, { method: 'DELETE' })
  }
}

type Box = { name: string; x: number; y: number; w: number; h: number }
/** The fixed HUD pieces that are on screen now, with their boxes. */
const boxes = (p: Page) => p.evaluate((): Box[] => {
  const pick: [string, Element | null | undefined][] = [
    ['hud', document.querySelector('[data-testid="hud-compact"]')],
    ['stack', document.querySelector('[data-testid="objective-stack"]')],
    ['exit', [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'EXIT')],
    ['help', document.querySelector('[data-testid="help-button"]')],
    ['hint', document.querySelector('[data-testid="start-hint"]')],
    ['saved', document.querySelector('[data-testid="progress-saved"]')],
  ]
  return pick.flatMap(([name, el]) => {
    if (!el) return []
    const r = el.getBoundingClientRect()
    return r.width && r.height ? [{ name, x: r.x, y: r.y, w: r.width, h: r.height }] : []
  })
})
const hit = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
async function noOverlap(p: Page, size: [number, number], step: string) {
  const bs = await boxes(p)
  for (const b of bs) {
    expect.soft(b.x >= 0 && b.y >= 0 && b.x + b.w <= size[0] + 0.5 && b.y + b.h <= size[1] + 0.5, `${step} ${tag(size)}: ${b.name} on screen ${JSON.stringify(b)}`).toBe(true)
  }
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
    expect.soft(hit(bs[i], bs[j]), `${step} ${tag(size)}: ${bs[i].name} overlaps ${bs[j].name} ${JSON.stringify([bs[i], bs[j]])}`).toBe(false)
  }
  return bs.map((b) => b.name)
}
/** Visible text under 13 px (outside the 3D canvas). */
const smallText = (p: Page) => p.evaluate(() => {
  const out: string[] = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement
    if (!el || !n.textContent?.trim()) continue
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el)
    if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue
    if (parseFloat(cs.fontSize) < 13) out.push(`${n.textContent.trim().slice(0, 30)} (${cs.fontSize})`)
  }
  return out
})
const cam = (p: Page) => p.evaluate(() => {
  const c = (window as unknown as { __level1: { camera: { getState: () => any } } }).__level1.camera.getState()
  const ctl = c.controlsRef.current
  const v = ctl.camera.position
  const b = c.roomBox
  const lim = ctl._boundary
  return { pos: [v.x, v.y, v.z], box: b && { min: [b.min.x, b.min.y, b.min.z], max: [b.max.x, b.max.y, b.max.z] }, enclosed: c.enclosed, encloses: ctl.boundaryEnclosesCamera, limit: lim && [lim.min.y, lim.max.y] }
})
const decided = (p: Page) => p.evaluate(() => (window as unknown as { __level1: { session: { getState: () => any } } }).__level1.session.getState().decided.length as number)
/** Answers the current event (every beat, first action) through the session store, as a device would. */
async function answerCurrent(p: Page) {
  const before = await decided(p)
  for (let i = 0; i < 15 && (await decided(p)) === before; i++) {
    const step = await p.evaluate(async () => {
      const s = (window as unknown as { __level1: { session: { getState: () => any } } }).__level1.session.getState()
      const cur = s.current()
      const beat = cur && s.beatOf(cur.eventId)
      const a = beat?.actions?.[0]
      if (a) await s.decide(cur.eventId, a.id)
      const after = (window as unknown as { __level1: { session: { getState: () => any } } }).__level1.session.getState()
      return { event: cur?.eventId, host: beat?.host, actions: beat?.actions?.length ?? 0, status: after.status, error: after.error, decided: after.decided.length }
    })
    console.log('answer step', i, JSON.stringify(step))
    await p.waitForTimeout(400)
  }
  expect(await decided(p)).toBe(before + 1)
}

test('L1-UX: no overlaps at 4 sizes, done items, help, drag', async ({ page: p }) => {
  test.setTimeout(600_000)
  test.skip(!KEY || !SERVICE, 'needs the local stack keys')
  await prepare()
  await p.setViewportSize({ width: 1920, height: 1080 })
  await p.goto('/')
  for (let attempt = 1; ; attempt++) {
    await p.getByPlaceholder('ORG-XXXXXXXX / EMP-XXXXXXXX').fill(KEY!)
    await p.locator('button[type="submit"]').click()
    try { await p.waitForURL('**/dashboard', { timeout: 30_000, waitUntil: 'commit' }); break } catch (e) { if (attempt >= 4) throw e; await p.reload() }
  }
  await p.goto('/simulation/level-1')
  await p.getByText('BEGIN MISSION').click({ timeout: 120_000 })
  await p.getByTestId('v2-notice').waitFor({ timeout: 120_000 })
  await p.getByTestId('start-hint').waitFor({ timeout: 30_000 })
  await p.waitForTimeout(1200) // markers' reveal

  const start = await cam(p)
  console.log('camera at start:', JSON.stringify(start))
  // The room limit must not move the designed start view (sceneConfig startCamera.position).
  expect.soft(Math.hypot(start.pos[0] + 5.59, start.pos[1] - 1.77, start.pos[2] + 1.1), 'start camera unchanged').toBeLessThan(0.05)

  // 1. Start hint + current card, every size.
  for (const s of SIZES) {
    await p.setViewportSize({ width: s[0], height: s[1] }); await p.waitForTimeout(500)
    expect(await noOverlap(p, s, 'start')).toEqual(expect.arrayContaining(['hud', 'stack', 'exit', 'help', 'hint']))
    expect.soft(await smallText(p), `start ${tag(s)}: text under 13 px`).toEqual([])
    await p.screenshot({ path: `${OUT}/01-start-hint-${tag(s)}.png` })
  }
  await p.getByRole('button', { name: 'Got it' }).click()
  await expect(p.getByTestId('start-hint')).toHaveCount(0)
  expect(await p.evaluate(() => localStorage.getItem('cybersim.l1.startHint.v1'))).toBe('1')

  // 2. The card alone, and the marker's name on hover.
  for (const s of SIZES) {
    await p.setViewportSize({ width: s[0], height: s[1] }); await p.waitForTimeout(500)
    await noOverlap(p, s, 'card')
    await p.screenshot({ path: `${OUT}/02-card-${tag(s)}.png` })
  }
  await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(500)
  const pc = p.locator('[data-hotspot="1"]').first()
  await pc.hover()
  await expect(pc.locator('.ap-tooltip')).toHaveText('Your workstation')
  await expect(pc.locator('.ap-tooltip')).toHaveCSS('opacity', '1')
  await p.screenshot({ path: `${OUT}/03-marker-hover-1920x1080.png` })

  // 3. Help: opens, Esc closes it (and does not ask to exit).
  let asked = false
  p.on('dialog', (d) => { asked = true; void d.dismiss() })
  for (const s of SIZES) {
    await p.setViewportSize({ width: s[0], height: s[1] }); await p.waitForTimeout(400)
    await p.getByTestId('help-button').click()
    const o = p.getByTestId('help-overlay')
    await o.waitFor()
    const r = (await o.boundingBox())!
    expect.soft(r.x >= 0 && r.y >= 0 && r.x + r.width <= s[0] && r.y + r.height <= s[1], `help ${tag(s)} on screen`).toBe(true)
    expect.soft(await smallText(p), `help ${tag(s)}: text under 13 px`).toEqual([])
    await p.screenshot({ path: `${OUT}/04-help-${tag(s)}.png` })
    await p.keyboard.press('Escape')
    await expect(o).toHaveCount(0)
  }
  expect(asked, 'Esc on help must not open the exit confirm').toBe(false)

  // 4. Drag: the camera turns, nothing opens; a drag that starts on a "?" opens nothing either; then a plain click does.
  for (const s of SIZES) {
    await p.setViewportSize({ width: s[0], height: s[1] }); await p.waitForTimeout(400)
    const before = await cam(p)
    await p.mouse.move(s[0] * 0.45, s[1] * 0.6)
    await p.mouse.down()
    for (let i = 1; i <= 12; i++) await p.mouse.move(s[0] * 0.45 + i * 18, s[1] * 0.6 - i * 3)
    await p.screenshot({ path: `${OUT}/05-drag-mid-move-${tag(s)}.png` })
    await p.mouse.up()
    await p.waitForTimeout(700)
    const after = await cam(p)
    expect.soft(Math.hypot(...after.pos.map((v, i) => v - before.pos[i])), `drag ${tag(s)} moved the camera`).toBeGreaterThan(0.05)
    await expect(p.locator('[data-testid="v2-pc"], [data-testid="personal-phone"], [data-testid="desk-phone"], [data-testid="world-card"]')).toHaveCount(0)
  }
  await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(500)
  const marker = p.locator('[data-hotspot="1"]').first()
  const mb = (await marker.boundingBox())!
  await p.mouse.move(mb.x + mb.width / 2, mb.y + 10)
  await p.mouse.down()
  for (let i = 1; i <= 8; i++) await p.mouse.move(mb.x + mb.width / 2 + i * 10, mb.y + 10)
  await p.mouse.move(mb.x + mb.width / 2, mb.y + 10) // back over the marker: still a drag
  await p.mouse.up()
  await p.waitForTimeout(1800)
  await expect(p.getByTestId('v2-pc'), 'a drag that starts on a "?" opens nothing').toHaveCount(0)

  // 5. Walls: zoom out and swing round; the camera stays inside the room.
  for (let i = 0; i < 25; i++) await p.mouse.wheel(0, 400)
  for (let k = 0; k < 4; k++) {
    await p.mouse.move(400, 500); await p.mouse.down()
    for (let i = 1; i <= 15; i++) await p.mouse.move(400 + i * 60, 500 + (k % 2 ? -1 : 1) * i * 8)
    await p.mouse.up(); await p.waitForTimeout(900)
    const c = await cam(p)
    expect(c.box, 'room bounds measured').not.toBeNull()
    for (let a = 0; a < 3; a++) expect.soft(c.pos[a] > c.box!.min[a] && c.pos[a] < c.box!.max[a], `camera inside the room on axis ${a}: ${JSON.stringify(c)}`).toBe(true)
    expect.soft(c.pos[1], `camera stays above floor level (0.8 m): ${JSON.stringify(c)}`).toBeGreaterThanOrEqual(0.75)
  }
  console.log('room box and camera:', JSON.stringify(await cam(p)))

  // 6. An answer: the item is struck through and marked done, slides up; the next item's card slides in; done list.
  for (const s of SIZES) {
    await p.setViewportSize({ width: s[0], height: s[1] }); await p.waitForTimeout(400)
    if (!(await p.getByTestId('v2-notice').count())) await p.getByTestId('v2-notice').waitFor({ timeout: 15_000 })
    // Record whether the struck-through card appears (it shows for about a second), then capture it.
    await p.evaluate(() => {
      const w = window as unknown as { __leftSeen?: boolean; __leftObs?: MutationObserver }
      w.__leftSeen = false
      w.__leftObs?.disconnect()
      w.__leftObs = new MutationObserver(() => { if (document.querySelector('[data-testid="objective-leaving"][data-state="done"] [data-struck]')) w.__leftSeen = true })
      w.__leftObs.observe(document.body, { childList: true, subtree: true })
    })
    const leaving = p.getByTestId('objective-leaving').waitFor({ timeout: 60_000 }).then(() => p.screenshot({ path: `${OUT}/06-done-struck-${tag(s)}.png` })).catch(() => null)
    await answerCurrent(p)
    await leaving
    expect(await p.evaluate(() => (window as unknown as { __leftSeen?: boolean }).__leftSeen), `${tag(s)}: the answered item showed struck through`).toBe(true)
    await p.getByTestId('v2-notice').waitFor({ timeout: 15_000 })
    await p.waitForTimeout(500)
    const done = p.getByTestId('objective-done')
    expect(await done.count()).toBeGreaterThan(0)
    await expect(done.last()).toHaveCSS('text-decoration-line', 'line-through')
    await noOverlap(p, s, 'next')
    expect.soft(await smallText(p), `next ${tag(s)}: text under 13 px`).toEqual([])
    await p.screenshot({ path: `${OUT}/07-done-and-next-card-${tag(s)}.png` })
  }
})
