// Task C1 visual check (CLAUDE.md step 6): the PC with its first notification at 1366x768, 1440x900, 1920x1080
// and 100/125/150 % into tmp/visual/C1/. Zoom = devicePixelRatio with the CSS viewport shrunk by the same factor,
// as a browser zoom does. Local stack + dev server only (see scripts/visual/c1-repro.ts).
//   BASELINE_KEY=EMP-BASELINE1 npx tsx scripts/visual/c1-screens.ts http://localhost:5180
import { chromium } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";

const baseURL = process.argv[2] ?? "http://localhost:5173";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(baseURL)) throw new Error(`Refusing non-local URL: ${baseURL}`);
const key = process.env.BASELINE_KEY;
if (!key) throw new Error("BASELINE_KEY is required (seeded local employee)");
const out = "tmp/visual/C1";
mkdirSync(out, { recursive: true });
const SIZES: [number, number][] = [[1366, 768], [1440, 900], [1920, 1080]];

const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu"] });
for (const zoom of [1, 1.25, 1.5]) {
  const [w0, h0] = SIZES[0];
  const ctx = await browser.newContext({ viewport: { width: Math.round(w0 / zoom), height: Math.round(h0 / zoom) }, deviceScaleFactor: zoom });
  const page = await ctx.newPage();
  if (existsSync("tmp/cache/lebombo_1k.hdr")) await page.route("**/lebombo_1k.hdr", (r) => r.fulfill({ path: "tmp/cache/lebombo_1k.hdr" }));
  await page.goto(baseURL, { waitUntil: "networkidle" });
  await page.getByPlaceholder("ORG-XXXXXXXX / EMP-XXXXXXXX").fill(key);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL("**/dashboard", { timeout: 60_000, waitUntil: "commit" });
  await page.goto(`${baseURL}/simulation/level-1`);
  await page.getByText("[ SKIP INTRO ]").click({ timeout: 120_000 });
  await page.getByText("LOADING OFFICE ENVIRONMENT").waitFor({ state: "detached", timeout: 60_000 }).catch(() => {});
  await page.waitForTimeout(3000);
  await page.evaluate(async () => {
    const g = (await import(/* @vite-ignore */ "/src/pages/Level1/stores/gameStore.ts")).useGameStore;
    g.setState({ currentPointId: 1, activePoint: 1 });
    g.getState().openOS("windows");
  });
  await page.waitForTimeout(4200); // first toast at 3 s, slid in by ~3.4 s
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: Math.round(w / zoom), height: Math.round(h / zoom) });
    await page.waitForTimeout(400);
    const file = `${out}/pc-toast-${w}x${h}-${Math.round(zoom * 100)}.png`;
    await page.screenshot({ path: file });
    console.log(`saved ${file}`);
  }
  await ctx.close();
}
await browser.close();
