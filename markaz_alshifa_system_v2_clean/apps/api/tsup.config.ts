import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/main/index.ts", "src/main/vercel.ts", "src/scripts/migrate.ts", "src/scripts/seed.ts"],
  format: "esm",
  platform: "node",
  target: "node20",
  outDir: "dist",
  clean: true,
  // حزمة القواعد المشتركة تُضمَّن في الناتج؛ بقية الاعتماديات تُثبَّت على الخادم.
  noExternal: [/^@alshifa\//],
});
