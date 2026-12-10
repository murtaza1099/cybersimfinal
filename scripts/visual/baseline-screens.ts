// Task P1 Step 5: baseline screenshots at 1440x900 / 100 % into tmp/baseline/.
// Usage: npx tsx scripts/visual/baseline-screens.ts [baseURL]
// Signed-in screens need the LOCAL Supabase stack, a seeded employee and a Vite dev server
// pointed at it (VITE_SUPABASE_URL=http://localhost:54321):
//   npx tsx scripts/local/seed-baseline-user.ts
//   BASELINE_KEY=EMP-BASELINE1 npx tsx scripts/visual/baseline-screens.ts
// Never point this at production. PC, phone and Level 1 end are reached through the Level 1
// game store (dev server only), not by playing the scenarios.
import { chromium, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

const baseURL = process.argv[2] ?? "http://localhost:5173";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(baseURL)) throw new Error(`Refusing non-local URL: ${baseURL}`);
const out = "tmp/baseline";
mkdirSync(out, { recursive: true });

async function shot(page: Page, name: string, settleMs = 1500) {
  await page.waitForTimeout(settleMs);
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log(`saved ${out}/${name}.png`);
}

/** Runs an action on the app's own Level 1 game store (same module instance via the Vite dev server). */
async function gameStore(page: Page, action: "windows" | "android" | "close" | "complete") {
  await page.evaluate(async (a) => {
    const mod = await import(/* @vite-ignore */ "/src/pages/Level1/stores/gameStore.ts");
    const s = mod.useGameStore;
    if (a === "windows" || a === "android") s.getState().openOS(a);
    else if (a === "close") s.getState().closeOS();
    else {
      const cfg = await import(/* @vite-ignore */ "/src/pages/Level1/config/attacks.ts");
      const ids = cfg.ATTACK_POINTS.map((p: { id: number }) => p.id);
      s.setState({ completedPoints: ids, failedPoints: [], activePoint: null, focusMode: "free", activeLayer: "complete" });
    }
  }, action);
}

// Real GPU (ANGLE/D3D11): the 3D scene starves the page under headless software GL.
const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
await page.goto(baseURL, { waitUntil: "networkidle" });
await shot(page, "01-login");

const key = process.env.BASELINE_KEY;
if (key) {
  await page.getByPlaceholder("ORG-XXXXXXXX / EMP-XXXXXXXX").fill(key);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL("**/dashboard", { timeout: 60_000, waitUntil: "commit" });
  await shot(page, "02-dashboard", 2500);

  await page.goto(`${baseURL}/simulation/level-1`);
  // The intro starts typing only after the office scene has loaded (~15 s on this machine).
  await page.waitForFunction(() => /good (morning|afternoon|evening)/i.test(document.body.innerText), null, { timeout: 120_000 });
  await shot(page, "03-level1-intro", 4000);
  await page.getByText("[ SKIP INTRO ]").click({ timeout: 60_000 });
  await page.getByText("LOADING OFFICE ENVIRONMENT").waitFor({ state: "detached", timeout: 60_000 }).catch(() => {});
  await shot(page, "04-level1-scene", 5000);

  await gameStore(page, "windows");
  await shot(page, "05-pc", 3000);
  await gameStore(page, "close");
  await gameStore(page, "android");
  await shot(page, "06-phone", 3000);
  await gameStore(page, "close");

  await gameStore(page, "complete");
  await shot(page, "07-level1-end", 4000);

  // v1 flow: "Continue to Level 2" saves the Level 1 result (local stack) and opens Level 2.
  await page.getByText("CONTINUE TO LEVEL 2", { exact: false }).click();
  await page.waitForURL("**/simulation/level-2", { timeout: 60_000, waitUntil: "commit" });
  await shot(page, "08-level2-menu", 90_000); // Unity WebGL menu needs ~30–90 s
} else {
  console.log("BASELINE_KEY not set: captured login only.");
}
await browser.close();
