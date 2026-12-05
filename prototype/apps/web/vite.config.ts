import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// VITE_BASE: مسار النشر على GitHub Pages، مثل /markaz_alshifa_system_Vone/
const base = process.env.VITE_BASE ?? "/";

export default defineConfig({
  base,
  plugins: [
    react(),
    // ADR-0002: تطبيق ويب تقدمي يعمل دون اتصال. الواجهة كلها (مع الخطوط) تُخزَّن عند أول فتح.
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["logo-96.webp", "apple-touch-icon.png", "push-sw.js"],
      manifest: {
        name: "متابعة الحلقات · مركز الشفاء",
        short_name: "الحلقات",
        description: "متابعة الحضور والحفظ والمراجعة في حلقات مركز الشفاء",
        lang: "ar",
        dir: "rtl",
        start_url: base,
        scope: base,
        display: "standalone",
        background_color: "#FBF8F2",
        theme_color: "#1C140D",
        icons: [
          { src: "logo-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "apple-touch-icon.png", sizes: "180x180", type: "image/png", purpose: "any" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,woff2,png,webp,svg}"],
        navigateFallback: `${base}index.html`,
        // تنبيهات الجوال (ADR-0007)
        importScripts: ["push-sw.js"],
      },
    }),
  ],
  server: { port: 5173 },
});
