import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // الحزمة المشتركة من هذا المجلد لا من node_modules (المرتبط بمجلد النسخة الأولى أثناء المراجعة)
  resolve: { alias: { "@alshifa/domain": fileURLToPath(new URL("./packages/domain/src/index.ts", import.meta.url)) } },
  test: {
    include: ["packages/*/src/**/*.test.ts", "apps/api/test/**/*.test.ts", "apps/web/src/lib/**/*.test.ts"],
    testTimeout: 30000,
  },
});
