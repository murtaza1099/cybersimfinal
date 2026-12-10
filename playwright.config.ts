import { defineConfig, devices } from "@playwright/test";

// Plain Playwright config (replaces lovable-agent-playwright-config, which was never installed).
// Runs against the Vite dev server with the local Supabase test stack, never production.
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
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: "npx vite --port 5173 --strictPort",
    url: "http://localhost:5173",
    reuseExistingServer: true,
    timeout: 120_000,
    // Local stack only. Anon key: `npx supabase status`; the placeholder still renders the login page.
    env: {
      VITE_SUPABASE_URL: process.env.SUPABASE_TEST_URL ?? "http://localhost:54321",
      VITE_SUPABASE_ANON_KEY: process.env.SUPABASE_TEST_ANON_KEY ?? "local-placeholder",
    },
  },
});
