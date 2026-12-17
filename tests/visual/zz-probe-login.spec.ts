import { test } from '@playwright/test'
test('probe login', async ({ page }) => {
  test.setTimeout(200_000)
  const t0 = Date.now()
  page.on('request', (r) => { if (!/\.(js|css|ts|tsx|png|svg|woff2?|glb|ogg|mp3)(\?|$)/.test(r.url()) && !r.url().includes('/@')) console.log(`${Date.now() - t0}ms REQ ${r.method()} ${r.url().slice(0, 120)}`) })
  page.on('requestfinished', async (r) => { if (r.url().includes('54321')) console.log(`${Date.now() - t0}ms DONE ${(await r.response())?.status()} ${r.url().slice(0, 120)}`) })
  page.on('requestfailed', (r) => console.log(`${Date.now() - t0}ms FAIL ${r.url().slice(0, 120)} ${r.failure()?.errorText}`))
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`console.${m.type()}: ${m.text().slice(0, 200)}`) })
  await page.goto('http://localhost:5174/')
  await page.getByPlaceholder('ORG-XXXXXXXX / EMP-XXXXXXXX').fill('EMP-BASELINE1')
  await page.locator('button[type="submit"]').click()
  await page.waitForTimeout(110_000)
  console.log('URL', page.url())
})
