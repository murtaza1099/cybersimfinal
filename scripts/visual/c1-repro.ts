// Task C1 reproduction: do PC toasts and objective sounds fire once?
// Counts (1) Windows toasts shown per timeline item when the PC is opened, closed and reopened, and
// (2) how often the SMS cue actually plays for the phone objective (context card → proceed, and abort → reopen).
// Records a video into tmp/level1-visual/C1/<label>/.
// Usage (local stack + dev server pointed at it, see docs/ENVIRONMENTS.md):
//   npx tsx scripts/local/seed-baseline-user.ts
//   BASELINE_KEY=EMP-BASELINE1 npx tsx scripts/visual/c1-repro.ts http://localhost:5180 before
import { chromium, type Page } from "@playwright/test";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";

const baseURL = process.argv[2] ?? "http://localhost:5173";
const label = process.argv[3] ?? "run";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(baseURL)) throw new Error(`Refusing non-local URL: ${baseURL}`);
const key = process.env.BASELINE_KEY;
if (!key) throw new Error("BASELINE_KEY is required (seeded local employee)");
const out = `tmp/level1-visual/C1/${label}`;
mkdirSync(out, { recursive: true });

const store = (page: Page, js: string) => page.evaluate(async (code) => {
  const g = (await import(/* @vite-ignore */ "/src/pages/Level1/stores/gameStore.ts")).useGameStore;
  return new Function("g", code)(g);
}, js);

const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu", "--autoplay-policy=no-user-gesture-required"] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: out, size: { width: 1440, height: 900 } } });
const page = await ctx.newPage();
// This machine's Chromium gets ERR_CONNECTION_RESET from raw.githack.com (drei's "apartment" HDR) while curl works;
// serve a local copy when present (curl it into tmp/cache/) so the scene loads. Repro harness only.
if (existsSync("tmp/cache/lebombo_1k.hdr")) await page.route("**/lebombo_1k.hdr", (r) => r.fulfill({ path: "tmp/cache/lebombo_1k.hdr", contentType: "application/octet-stream" }));
page.on("requestfailed", (r) => console.log("requestfailed:", r.url().slice(0, 140), r.failure()?.errorText));
page.on("pageerror", (e) => console.log("pageerror:", e.message.slice(0, 200)));
await page.goto(baseURL, { waitUntil: "networkidle" });
await page.getByPlaceholder("ORG-XXXXXXXX / EMP-XXXXXXXX").fill(key);
await page.locator('button[type="submit"]').click();
await page.waitForURL("**/dashboard", { timeout: 60_000, waitUntil: "commit" });
await page.goto(`${baseURL}/simulation/level-1`);
await page.getByText("[ SKIP INTRO ]").click({ timeout: 120_000 });
await page.getByText("LOADING OFFICE ENVIRONMENT").waitFor({ state: "detached", timeout: 60_000 }).catch(() => {});
await page.waitForTimeout(3000);

// Counters: toasts by body text (the toast is the only element pinned at bottom:48px/right:12px) and Howl plays by name.
await page.evaluate(async () => {
  const w = window as unknown as { __toasts: string[]; __plays: string[] };
  w.__toasts = []; w.__plays = [];
  new MutationObserver((muts) => {
    for (const m of muts) for (const n of m.addedNodes) {
      if (n instanceof HTMLElement && n.style.bottom === "48px" && n.style.right === "12px") w.__toasts.push(n.innerText.split("\n").slice(1, 3).join(" | "));
    }
  }).observe(document.body, { childList: true, subtree: true });
  const a = (await import(/* @vite-ignore */ "/src/pages/Level1/stores/audioStore.ts")).useAudioStore;
  a.getState().unlock();
  a.getState().sounds.forEach((h: { play: (...x: unknown[]) => unknown }, name: string) => {
    const orig = h.play.bind(h);
    h.play = (...x: unknown[]) => { w.__plays.push(name); return orig(...x); };
  });
});
// String form: tsx would inject a `__name` helper into named functions passed to evaluate().
const read = () => page.evaluate(`(() => {
  const tally = (xs) => xs.reduce((m, x) => (m[x] = (m[x] || 0) + 1, m), {});
  return { toasts: tally(window.__toasts), plays: tally(window.__plays.filter((p) => !p.startsWith("ui_") && !p.includes("loop"))) };
})()`) as Promise<{ toasts: Record<string, number>; plays: Record<string, number> }>;
const reset = () => page.evaluate(() => { const w = window as unknown as { __toasts: string[]; __plays: string[] }; w.__toasts = []; w.__plays = []; });

// 1) PC: open (activePoint 1), wait for the first toasts, close, reopen, wait again.
await store(page, "g.setState({ currentPointId: 1, activePoint: 1 }); g.getState().openOS('windows')");
await page.waitForTimeout(15_000);
await page.screenshot({ path: `${out}/pc-first-open.png` });
await store(page, "g.getState().closeOS()");
await page.waitForTimeout(1500);
await store(page, "g.setState({ activePoint: 1 }); g.getState().openOS('windows')");
await page.waitForTimeout(15_000);
await page.screenshot({ path: `${out}/pc-reopen.png` });
const pc = await read();
await store(page, "g.getState().closeOS(); g.getState().exitToScene()");
await page.waitForTimeout(1500);

// 2) Phone (point 4, SMS): context card → proceed.
await reset();
await store(page, "g.setState({ currentPointId: 4, activePoint: 4, activeLayer: 'briefing', focusMode: 'point' }); g.getState().enterContext()");
await page.waitForTimeout(1500);
console.log("state before proceed:", await store(page, "const s = g.getState(); return JSON.stringify({ activePoint: s.activePoint, activeLayer: s.activeLayer, focusMode: s.focusMode, completed: s.completedPoints })"));
await page.screenshot({ path: `${out}/phone-context.png` });
await page.locator("button.scc-decision").first().click();
await page.waitForTimeout(3000);
await page.screenshot({ path: `${out}/phone-proceed.png` });
const phoneProceed = await read();

// 3) Phone again: close, context card → abort → context card again.
await store(page, "g.getState().closeOS(); g.getState().exitToScene()");
await page.waitForTimeout(1000);
await reset();
await store(page, "g.setState({ activePoint: 4, activeLayer: 'briefing', focusMode: 'point' }); g.getState().enterContext()");
await page.waitForTimeout(1500);
await store(page, "g.getState().exitToScene()");
await page.waitForTimeout(800);
await store(page, "g.setState({ activePoint: 4, activeLayer: 'briefing', focusMode: 'point' }); g.getState().enterContext()");
await page.waitForTimeout(1500);
const phoneReopen = await read();

const result = { pc, phoneProceed, phoneReopen };
writeFileSync(`${out}/counts.json`, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
await ctx.close();
await browser.close();
