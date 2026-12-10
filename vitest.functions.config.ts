import { defineConfig } from "vitest/config";

// Edge Function integration tests against the LOCAL Supabase stack only (npm run test:functions).
export default defineConfig({
  test: {
    environment: "node",
    include: ["supabase/functions/**/*.int.test.ts"],
    testTimeout: 60_000,
    fileParallelism: false,
  },
});
