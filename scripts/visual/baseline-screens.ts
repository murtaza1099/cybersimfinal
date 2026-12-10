// Task P1 Step 5: baseline screenshots at 1440x900 / 100 % into tmp/baseline/.
// Usage: npx tsx scripts/visual/baseline-screens.ts [baseURL]
// Signed-in screens need a local Supabase test stack and a seeded employee:
//   BASELINE_KEY=<employee access key> npx tsx scripts/visual/baseline-screens.ts
// Never point this at production.
import { chromium, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

const baseURL = process.argv[2] ?? "http://localhost:5173";
const out = "tmp/baseline";
mkdirSync(out, { recursive: true });

async function shot(page: Page, name: string) {
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log(`saved ${out}/${name}.png`);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
await page.goto(baseURL, { waitUntil: "networkidle" });
await shot(page, "01-login");

if (process.env.BASELINE_KEY) {
  // Remaining screens (dashboard, Level 1 intro, PC, phone, Level 1 end, Level 2 menu)
  // are captured once the local stack is up; see docs/ENVIRONMENTS.md.
  console.log("BASELINE_KEY set: signed-in capture not implemented yet (needs local stack).");
} else {
  console.log("BASELINE_KEY not set: captured login only.");
}
await browser.close();
