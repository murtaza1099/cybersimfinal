// Task C5 visual suite (needs BASELINE_KEY = a seeded local employee; v1 Level 1, flag off).
// - During play the HUD shows the elapsed timer (mm:ss, counting) and no score.
// - After a decision on the phone, the PC, the door and the USB, the neutral "response recorded" step renders above
//   its device overlay and its "Return to office" button is the element under the pointer (elementFromPoint), so it
//   can be clicked (the old SMS "RETURN TO OFFICE behind the phone" lock).
// - The end screen at 3 sizes × 100/125/150 %: score / 1000, band, time, rows, reviews; Continue to Level 2 clickable;
//   text ≥ 14 px. Screenshots → tmp/visual/C5/.
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const OUT = 'tmp/visual/C5'
test.use({ launchOptions: { args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] } })
mkdirSync(OUT, { recursive: true })
const SIZES: [number, number][] = [[1366, 768], [1440, 900], [1920, 1080]]
const ZOOMS = [1, 1.25, 1.5]
const KEY = process.env.BASELINE_KEY

type Game = { getState: () => Record<string, unknown> & { resetGame: () => void }; setState: (s: Record<string, unknown>) => void }

async function enterLevel1(page: Page) {
  await page.goto('/')
  await page.getByPlaceholder('ORG-XXXXXXXX / EMP-XXXXXXXX').fill(KEY!)
  await page.locator('button[type="submit"]').click()
  await page.waitForURL('**/dashboard', { timeout: 60_000, waitUntil: 'commit' })
  await page.goto('/simulation/level-1')
  await page.getByText('BEGIN MISSION').waitFor({ timeout: 120_000 })
  await page.getByText('BEGIN MISSION').click()
  await page.getByText('LOADING OFFICE ENVIRONMENT').waitFor({ state: 'detached', timeout: 90_000 }).catch(() => {})
  await page.locator('[data-hotspot][data-current="true"]').first().waitFor({ timeout: 60_000 })
  await page.waitForFunction(() => !!(window as unknown as { __level1?: unknown }).__level1)
}

/** Puts v1 at objective `id` with its device open (what BEGIN → context → proceed does), on a fresh play. */
async function openObjective(page: Page, id: number, focusMode: 'windows' | 'android' | 'point') {
  await page.evaluate(([pid, fm]) => {
    const g = (window as unknown as { __level1: { game: Game } }).__level1.game
    g.getState().resetGame()
    g.setState({ currentPointId: pid, activePoint: pid, focusMode: fm, activeLayer: 'scenario' })
  }, [id, focusMode] as const)
}

/** The "Return to office" button is on top at its own centre (not hidden behind the phone or the PC). */
async function expectReturnOnTop(page: Page, tag: string) {
  const btn = page.getByRole('button', { name: /return to office/i })
  await btn.waitFor({ timeout: 10_000 })
  const onTop = await btn.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
    return !!hit && (hit === el || el.contains(hit)) && r.bottom <= window.innerHeight && r.right <= window.innerWidth && r.top >= 0 && r.left >= 0
  })
  expect(onTop, `Return to office clickable at ${tag}`).toBe(true)
  await expect(page.getByText(/SECURITY FAILURE|UNSAFE|HANDLED SAFELY|Correct|Threat neutralized/)).toHaveCount(0)
}

const CASES: [string, number, 'windows' | 'android' | 'point', (p: Page) => Promise<void>][] = [
  ['phone', 4, 'android', async (p) => { await p.getByText('1. Tap the link').click() }],
  ['usb', 6, 'windows', async (p) => { await p.getByText(/Salary Review/).first().click() }],
  ['door', 7, 'point', async (p) => { await p.getByText('Sign for Delivery').click(); await p.getByText('Sure, come in →').click() }],
  ['pc', 8, 'windows', async (p) => { await p.getByText('Kill The Processes').click() }],
]

for (const zoom of ZOOMS) {
  test.describe(`Level 1 C5 ${Math.round(zoom * 100)}%`, () => {
    test.skip(!KEY, 'BASELINE_KEY (seeded local employee) not set')
    test.use({ viewport: { width: Math.round(1366 / zoom), height: Math.round(768 / zoom) }, deviceScaleFactor: zoom })
    test.setTimeout(300_000)

    test('timer during play; the recorded step is above every device; end screen', async ({ page }) => {
      await enterLevel1(page)
      const z = Math.round(zoom * 100)

      // Timer counts, no score on screen.
      const t1 = await page.getByTestId('elapsed-timer').textContent()
      expect(t1).toMatch(/^\d\d:\d\d$/)
      await page.waitForTimeout(2200)
      const t2 = await page.getByTestId('elapsed-timer').textContent()
      expect(t2! > t1!, `timer ${t1} → ${t2}`).toBe(true)
      await expect(page.locator('body')).not.toContainText(/\bpts\b|SCORE/)

      for (const [w, h] of SIZES) {
        const vw = Math.round(w / zoom), vh = Math.round(h / zoom)
        const tag = `${w}x${h}-${z}`
        await page.setViewportSize({ width: vw, height: vh })
        await page.waitForTimeout(800)
        await page.screenshot({ path: `${OUT}/hud-${tag}.png` })
        for (const [name, id, fm, choose] of CASES) {
          await openObjective(page, id, fm)
          await choose(page)
          await expectReturnOnTop(page, `${name} ${tag}`)
          if (name === 'phone' || w === 1366) await page.screenshot({ path: `${OUT}/recorded-${name}-${tag}.png` })
          await page.getByRole('button', { name: /return to office/i }).click()
          await expect(page.getByTestId('response-recorded')).toHaveCount(0)
        }

        // End screen.
        await page.evaluate(() => {
          const g = (window as unknown as { __level1: { game: Game } }).__level1.game
          g.getState().resetGame()
          g.setState({
            score: 900, completedPoints: [1, 4, 5, 6, 7], failedPoints: [8], currentPointId: 99,
            activePoint: null, focusMode: 'free', activeLayer: 'complete',
            pcSubAttackResults: [
              { id: 'email_phish', label: 'Spear Phishing — Credential Reset', passed: true },
              { id: 'ceo_fraud', label: 'CEO Wire Fraud (BEC)', passed: false },
              { id: 'clickfix', label: 'Fake Chrome Update', passed: true },
              { id: 'macro_doc', label: 'LinkedIn Attachment Trap', passed: true },
              { id: 'fake_defender', label: 'Fake Defender Scareware', passed: true },
            ],
            pcLegitReported: ['newsletter'],
          })
        })
        await page.getByTestId('result-summary').waitFor()
        await expect(page.getByTestId('result-summary')).toContainText('/ 1000')
        await expect(page.getByRole('table', { name: /attacks/i }).getByRole('row')).toHaveCount(10)
        const small = await page.evaluate(() => {
          const root = document.querySelector('[data-testid="result-summary"]')!.closest('div[style*="position: fixed"]')!
          const out: string[] = []
          for (const el of Array.from(root.querySelectorAll('*'))) {
            const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent!.trim())
            if (own && parseFloat(getComputedStyle(el).fontSize) < 14) out.push(`${el.textContent!.trim().slice(0, 30)} ${getComputedStyle(el).fontSize}`)
          }
          return out
        })
        expect(small, `end screen text < 14 px at ${tag}`).toEqual([])
        await page.screenshot({ path: `${OUT}/end-${tag}.png` })
        const cont = page.getByRole('button', { name: /continue to level 2/i })
        await cont.scrollIntoViewIfNeeded()
        const clickable = await cont.evaluate((el) => {
          const r = el.getBoundingClientRect()
          const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
          return !!hit && (hit === el || el.contains(hit))
        })
        expect(clickable, `Continue to Level 2 clickable at ${tag}`).toBe(true)
        await page.screenshot({ path: `${OUT}/end-bottom-${tag}.png` })
        // Back to play for the next size.
        await page.evaluate(() => {
          const g = (window as unknown as { __level1: { game: Game } }).__level1.game
          g.getState().resetGame()
        })
      }
    })
  })
}
