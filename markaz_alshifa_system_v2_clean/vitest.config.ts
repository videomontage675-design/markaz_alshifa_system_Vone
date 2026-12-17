import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/src/**/*.test.ts", "apps/api/test/**/*.test.ts", "apps/web/src/lib/**/*.test.ts"],
    testTimeout: 30000,
  },
});
