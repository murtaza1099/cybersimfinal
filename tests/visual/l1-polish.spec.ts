// L1-POLISH: screenshots per phase into docs/refcams/L1-polish/<phase>/ (dev server on :5174 with VITE_LEVEL1_V2,
// local stack). Needs BASELINE_KEY (scripts/local/seed-baseline-user.ts). Zoom z at W×H = viewport W/z × H/z with
// deviceScaleFactor z, as in level1-v2.spec.ts.
import { test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const BASE = 'http://localhost:5174'
const KEY = process.env.BASELINE_KEY
const SIZES: [number, number][] = [[1366, 768], [1440, 900], [1920, 1080]]
const ZOOMS = [1, 1.25, 1.5]

test.use({ baseURL: BASE })
test.describe.configure({ mode: 'serial' })

async function login(p: Page) {
  await p.goto('/')
  await p.getByPlaceholder('ORG-XXXXXXXX / EMP-XXXXXXXX').fill(KEY!)
  await p.locator('button[type="submit"]').click()
  await p.waitForURL('**/dashboard', { timeout: 60_000, waitUntil: 'commit' })
}

test('phase 1: intro story, no header lines', async ({ browser }) => {
  test.skip(!KEY, 'BASELINE_KEY not set')
  test.setTimeout(600_000)
  const out = 'docs/refcams/L1-polish/phase1'
  mkdirSync(out, { recursive: true })
  for (const zoom of ZOOMS) {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: zoom })
    const p = await ctx.newPage()
    await login(p)
    await p.goto('/simulation/level-1')
    await p.getByText('BEGIN MISSION').waitFor({ timeout: 120_000 })
    await p.waitForTimeout(800)
    for (const [w, h] of SIZES) {
      await p.setViewportSize({ width: Math.round(w / zoom), height: Math.round(h / zoom) })
      await p.waitForTimeout(300)
      await p.screenshot({ path: `${out}/intro-${w}x${h}-${Math.round(zoom * 100)}.png` })
    }
    await ctx.close()
  }
})
