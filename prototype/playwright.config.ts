// اختبارات الشاشات لكل دور (e2e/): متصفح حقيقي يضغط الأزرار على نسخة منفصلة ببيانات وهمية.
// تُشغَّل بالأمر: npm run e2e. الاختبارات تغيّر البيانات بالترتيب، فتعمل واحداً بعد الآخر على قاعدة تُبذر من جديد كل مرة.
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    ...devices["Pixel 7"],
    baseURL: "http://localhost:5198",
    locale: "ar",
    timezoneId: "Asia/Aden",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    ...(process.env.CI ? {} : { channel: "chrome" }),
  },
  webServer: [
    { command: "node e2e/start-api.mjs", url: "http://localhost:8792/health", timeout: 180_000, reuseExistingServer: false },
    {
      command: "npx vite --port 5198 --strictPort",
      cwd: "apps/web",
      env: { VITE_API_URL: "http://localhost:8792" },
      url: "http://localhost:5198",
      timeout: 120_000,
      reuseExistingServer: false,
    },
  ],
});
