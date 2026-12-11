// Task C2 visual check (CLAUDE.md step 6): intro, briefing + HUD, PC and phone at 1366x768, 1440x900, 1920x1080
// and 100/125/150 % into tmp/visual/C2/. Zoom = devicePixelRatio with the CSS viewport shrunk by the same factor.
// Local stack + dev server only.  BASELINE_KEY=EMP-BASELINE1 npx tsx scripts/visual/c2-screens.ts http://localhost:5180
import { chromium, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";

const baseURL = process.argv[2] ?? "http://localhost:5173";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(baseURL)) throw new Error(`Refusing non-local URL: ${baseURL}`);
const key = process.env.BASELINE_KEY;
if (!key) throw new Error("BASELINE_KEY is required (seeded local employee)");
const out = "tmp/visual/C2";
mkdirSync(out, { recursive: true });
const SIZES: [number, number][] = [[1366, 768], [1440, 900], [1920, 1080]];

async function game(page: Page, code: string) {
  await page.evaluate(`(async () => {
    const g = (await import("/src/pages/Level1/stores/gameStore.ts")).useGameStore;
    ${code}
  })()`);
}

async function shootAll(page: Page, zoom: number, view: string) {
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: Math.round(w / zoom), height: Math.round(h / zoom) });
    await page.waitForTimeout(500);
    const file = `${out}/${view}-${w}x${h}-${Math.round(zoom * 100)}.png`;
    await page.screenshot({ path: file });
    console.log(`saved ${file}`);
  }
}

const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu"] });
for (const zoom of [1, 1.25, 1.5]) {
  const ctx = await browser.newContext({ viewport: { width: Math.round(1366 / zoom), height: Math.round(768 / zoom) }, deviceScaleFactor: zoom });
  const page = await ctx.newPage();
  if (existsSync("tmp/cache/lebombo_1k.hdr")) await page.route("**/lebombo_1k.hdr", (r) => r.fulfill({ path: "tmp/cache/lebombo_1k.hdr" }));
  await page.goto(baseURL, { waitUntil: "networkidle" });
  await page.getByPlaceholder("ORG-XXXXXXXX / EMP-XXXXXXXX").fill(key);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL("**/dashboard", { timeout: 60_000, waitUntil: "commit" });
  await page.goto(`${baseURL}/simulation/level-1`);
  await page.getByText("BEGIN MISSION").waitFor({ timeout: 120_000 }); // intro fully typed
  await shootAll(page, zoom, "intro");
  await page.getByText("BEGIN MISSION").click();
  await page.getByText("LOADING OFFICE ENVIRONMENT").waitFor({ state: "detached", timeout: 60_000 }).catch(() => {});
  await page.waitForTimeout(3000);
  await game(page, `g.setState({ currentPointId: 4, activePoint: 4, activeLayer: 'briefing', focusMode: 'point' });`);
  await page.waitForTimeout(1200);
  await shootAll(page, zoom, "briefing");
  await game(page, `g.setState({ currentPointId: 1, activePoint: 1, activeLayer: 'scenario' }); g.getState().openOS('windows');`);
  await page.waitForTimeout(4200);
  await shootAll(page, zoom, "pc");
  await game(page, `g.getState().closeOS?.(); g.setState({ currentPointId: 4, activePoint: 4, activeLayer: 'scenario' }); g.getState().openOS('android');`);
  await page.waitForTimeout(1500);
  await shootAll(page, zoom, "phone");
  await ctx.close();
}
await browser.close();
