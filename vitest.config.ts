import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    // Several UI tests take 3-4 s alone and passed the default 5 s on a loaded 2-core PC; a real hang still fails.
    testTimeout: 20_000,
    setupFiles: ["./src/test/setup.ts"],
    include: [
      "src/**/*.{test,spec}.{ts,tsx}",
      "scripts/**/*.test.ts",
      "supabase/functions/**/*.test.ts",
    ],
    // Local-stack integration tests run with `npm run test:functions` (vitest.functions.config.ts).
    exclude: ["**/node_modules/**", "supabase/functions/**/*.int.test.ts"],
    // Dummy Supabase config so the client singleton constructs in tests
    // (no network is made unless a test exercises auth/data).
    env: {
      VITE_SUPABASE_URL: "http://localhost:54321",
      VITE_SUPABASE_ANON_KEY: "test-anon-key",
    },
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
