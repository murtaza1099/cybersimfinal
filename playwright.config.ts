import { defineConfig, devices } from "@playwright/test";

// Plain Playwright config (replaces lovable-agent-playwright-config, which was never installed).
// Runs against the Vite dev server with the local Supabase test stack, never production.
const env = {
  VITE_SUPABASE_URL: process.env.SUPABASE_TEST_URL ?? "http://localhost:54321",
  VITE_SUPABASE_ANON_KEY: process.env.SUPABASE_TEST_ANON_KEY ?? "local-placeholder",
};
const v1Server = {
  command: "npx vite --port 5173 --strictPort",
  url: "http://localhost:5173",
  reuseExistingServer: true,
  timeout: 120_000,
  // Local stack only. Anon key: `npx supabase status`; the placeholder still renders the login page.
  env,
};
// Task C4: Level 1 v2 (VITE_LEVEL1_V2=true) on its own port, so the v1 suites on 5173 stay v1.
const v2Server = { ...v1Server, command: "npx vite --port 5174 --strictPort", url: "http://localhost:5174", env: { ...env, VITE_LEVEL1_V2: "true" } };
// Release G1 (Level 2): server shifts on, as in the release (tests/visual/level2-shift.spec.ts, PW_SERVER=l2).
const l2Server = { ...v1Server, command: "npx vite --port 5175 --strictPort", url: "http://localhost:5175", env: { ...env, VITE_LEVEL1_V2: "true", VITE_LEVEL2_SERVER_SHIFTS: "true" } };
// PW_SERVER=v2 starts only the v2 server (tests/visual/level1-v2.spec.ts needs nothing else; saves memory).
const servers = process.env.PW_SERVER === "v2" ? [v2Server] : process.env.PW_SERVER === "v1" ? [v1Server] : process.env.PW_SERVER === "l2" ? [l2Server] : [v1Server, v2Server];

export default defineConfig({
  testDir: "./tests",
  outputDir: "./tmp/playwright-results",
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:5173",
    viewport: { width: 1440, height: 900 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    // PW_GPU=1: draw the 3D scene on the machine's GPU. Software WebGL takes so much CPU on a busy machine that the
    // local Edge Functions hit their CPU limit ("worker exceeded its resource limits") and sign-in hangs.
    ...(process.env.PW_GPU ? { launchOptions: { args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] } } : {}),
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
  webServer: servers,
});
