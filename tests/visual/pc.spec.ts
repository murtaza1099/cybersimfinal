// Task C3 visual suite: 3 sizes × 100/125/150 % (CSS viewport shrunk by the zoom, devicePixelRatio = zoom).
// PC on /dev/pc (DEV only, real bank beats): fits, toasts dock above the taskbar (≤ 3) and never cover a primary
// button of the focused window, text ≥ 14 px, Alt-Tab, Properties shows the full file name.
// Scene (needs BASELINE_KEY = a seeded local employee): the current objective's hotspot is inside the viewport with a
// 24 px margin, and ARIA never overlaps a [data-primary] button. Screenshots → tmp/visual/C3/.
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const OUT = 'tmp/visual/C3'
// WebGL for the scene (harmless for the PC pages).
test.use({ launchOptions: { args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] } })
mkdirSync(OUT, { recursive: true })
const SIZES: [number, number][] = [[1366, 768], [1440, 900], [1920, 1080]]
const ZOOMS = [1, 1.25, 1.5]

type Box = { x: number; y: number; width: number; height: number }
const overlap = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
const inside = (a: Box, vw: number, vh: number, m = 0) => a.x >= m - 0.5 && a.y >= m - 0.5 && a.x + a.width <= vw - m + 0.5 && a.y + a.height <= vh - m + 0.5

async function boxes(page: Page, selector: string): Promise<Box[]> {
  return page.$$eval(selector, (els) => els.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0).map((r) => ({ x: r.x, y: r.y, width: r.width, height: r.height })))
}

/** Elements with their own visible text whose computed font size is under 14 px. */
async function smallText(page: Page, root: string): Promise<string[]> {
  return page.$eval(root, (el) => {
    const bad: string[] = []
    for (const e of Array.from(el.querySelectorAll<HTMLElement>('*'))) {
      const own = Array.from(e.childNodes).some((n) => n.nodeType === 3 && n.textContent!.trim())
      if (!own || !e.getClientRects().length) continue
      const px = parseFloat(getComputedStyle(e).fontSize)
      if (px < 14) bad.push(`${px}px: ${e.textContent!.trim().slice(0, 40)}`)
    }
    return bad
  })
}

for (const zoom of ZOOMS) {
  for (const [w, h] of SIZES) {
    const vw = Math.round(w / zoom), vh = Math.round(h / zoom)
    const tag = `${w}x${h}-${Math.round(zoom * 100)}`
    test.describe(`PC ${tag}`, () => {
      test.use({ viewport: { width: vw, height: vh }, deviceScaleFactor: zoom })
      test.setTimeout(90_000) // the first test also waits for the dev server's cold compile

      test('fits, docks toasts clear of primary buttons, text ≥ 14 px', async ({ page }) => {
        await page.goto('/dev/pc?items=8')
        const root = page.getByTestId('pc-root')
        await expect(root).toBeVisible({ timeout: 30_000 }) // slower when the WebGL suite runs in the other worker
        const frame = (await boxes(page, '[data-pc-frame]'))[0]
        expect(inside(frame, vw, vh), `frame ${JSON.stringify(frame)} in ${vw}x${vh}`).toBe(true)
        const taskbar = (await page.getByRole('toolbar', { name: 'Taskbar' }).boundingBox())!
        expect(inside(taskbar, vw, vh)).toBe(true)

        await page.getByRole('button', { name: 'Mail', exact: true }).click()
        await page.locator('[data-mail="universal-signin-alert-lookalike#0"]').click()
        for (let i = 0; i < 4; i++) await page.evaluate(() => window.__pc!.deliver())
        await page.waitForTimeout(700) // placement re-measures every 250 ms
        const toasts = await boxes(page, '[data-toast]')
        expect(toasts.length).toBeGreaterThan(0)
        expect(toasts.length).toBeLessThanOrEqual(3)
        const primaries = await boxes(page, '[data-focused="true"] [data-primary]')
        expect(primaries.length).toBeGreaterThan(0)
        for (const t of toasts) {
          expect(t.y + t.height, 'toast above the taskbar').toBeLessThanOrEqual(taskbar.y + 0.5)
          expect(inside(t, vw, vh)).toBe(true)
          for (const p of primaries) expect(overlap(t, p), `toast ${JSON.stringify(t)} over primary ${JSON.stringify(p)}`).toBe(false)
        }
        await page.screenshot({ path: `${OUT}/pc-mail-toasts-${tag}.png` })
        expect(await smallText(page, '[data-testid="pc-root"]')).toEqual([])
      })

      test('Alt-Tab and Properties', async ({ page }) => {
        await page.goto('/dev/pc')
        await page.getByRole('button', { name: 'Mail', exact: true }).click()
        await page.getByRole('button', { name: 'Browser', exact: true }).click()
        await expect(page.getByRole('dialog', { name: 'Browser' })).toHaveAttribute('data-focused', 'true')
        await page.keyboard.down('Alt')
        await page.keyboard.press('Tab')
        await expect(page.getByRole('listbox', { name: 'Switch windows' })).toBeVisible()
        await page.keyboard.up('Alt')
        await expect(page.getByRole('dialog', { name: 'Mail' })).toHaveAttribute('data-focused', 'true')

        await page.getByRole('button', { name: 'File Explorer', exact: true }).click()
        const files = page.getByRole('dialog', { name: 'File Explorer' })
        await files.getByRole('button', { name: /Salary review \(E:\)/ }).click()
        await files.getByText('Salary review (safe copy).pdf', { exact: true }).click({ button: 'right' })
        await page.getByRole('menuitem', { name: 'Properties' }).click()
        const props = page.getByRole('dialog', { name: /Properties/ })
        await expect(props.getByLabel('File name')).toHaveValue('Salary review (safe copy).pdf.lnk')
        expect(inside((await props.boundingBox())!, vw, vh)).toBe(true)
        await page.screenshot({ path: `${OUT}/pc-properties-${tag}.png` })

        await page.getByRole('button', { name: 'Browser', exact: true }).click()
        await page.getByRole('tab', { name: /Meridian Browser update/ }).click()
        await page.screenshot({ path: `${OUT}/pc-browser-${tag}.png` })
        expect(await smallText(page, '[data-testid="pc-root"]')).toEqual([])
      })
    })
  }
}

// ── 3D scene ──────────────────────────────────────────────────────────────────────────────────────────────────────
const KEY = process.env.BASELINE_KEY
for (const zoom of ZOOMS) {
  test.describe(`scene ${Math.round(zoom * 100)}%`, () => {
    test.skip(!KEY, 'BASELINE_KEY (seeded local employee) not set')
    test.use({ viewport: { width: Math.round(1366 / zoom), height: Math.round(768 / zoom) }, deviceScaleFactor: zoom })
    test.setTimeout(240_000)

    test('hotspot in view (24 px margin); ARIA never over a primary button', async ({ page }) => {
      await page.goto('/')
      await page.getByPlaceholder('ORG-XXXXXXXX / EMP-XXXXXXXX').fill(KEY!)
      await page.locator('button[type="submit"]').click()
      await page.waitForURL('**/dashboard', { timeout: 60_000, waitUntil: 'commit' })
      await page.goto('/simulation/level-1')
      await page.getByText('BEGIN MISSION').waitFor({ timeout: 120_000 })
      await page.getByText('BEGIN MISSION').click()
      await page.getByText('LOADING OFFICE ENVIRONMENT').waitFor({ state: 'detached', timeout: 90_000 }).catch(() => {})
      await page.locator('[data-hotspot][data-current="true"]').first().waitFor({ timeout: 60_000 })
      await page.waitForTimeout(6000) // camera intro sweep settles
      for (const [w, h] of SIZES) {
        const vw = Math.round(w / zoom), vh = Math.round(h / zoom)
        const tag = `${w}x${h}-${Math.round(zoom * 100)}`
        await page.setViewportSize({ width: vw, height: vh })
        await page.waitForTimeout(1200)
        const spot = (await boxes(page, '[data-hotspot][data-current="true"]'))[0]
        expect(spot, `current hotspot at ${tag}`).toBeTruthy()
        expect(inside(spot, vw, vh, 24), `hotspot ${JSON.stringify(spot)} in ${vw}x${vh} (24 px margin)`).toBe(true)
        const aria = await page.$$eval('[data-aria]', (els) => els.filter((e) => getComputedStyle(e).visibility !== 'hidden').map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } }))
        for (const p of await boxes(page, '[data-primary]')) for (const a of aria) expect(overlap(a, p), `ARIA over a primary at ${tag}`).toBe(false)
        await page.screenshot({ path: `${OUT}/scene-${tag}.png` })
      }
    })
  })
}
