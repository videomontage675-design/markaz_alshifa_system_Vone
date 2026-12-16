// يبني الخادم لـ Vercel بصيغة Build Output API v3: دالة واحدة مُجمّعة بالكامل في .vercel/output.
// Vercel ينشر هذا المجلد كما هو، فلا اعتماد على ترتيب البناء عنده. ويُجرَّب محلياً: node scripts/build-vercel.mjs
import { build } from "esbuild";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const api = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(api, "..", "..", ".vercel", "output"); // جذر مشروع Vercel = markaz_alshifa_system_v2_clean/ (vercel.json في جذر المستودع ينسخه إليه)
const fn = join(out, "functions", "api.func");

await rm(out, { recursive: true, force: true });
await mkdir(fn, { recursive: true });
await mkdir(join(out, "static"), { recursive: true });

await build({
  entryPoints: [join(api, "src", "main", "vercel.ts")],
  outfile: join(fn, "index.mjs"),
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  external: ["pg-native"],
  // PGlite للتطوير المحلي فقط: يُستبدل في الاستضافة بوحدة ترفض العمل (وDATABASE_URL إلزامي هناك أصلاً).
  plugins: [{
    name: "no-pglite",
    setup(b) {
      b.onResolve({ filter: /[\\/]db[\\/]pglite$/ }, () => ({ path: "pglite-stub", namespace: "stub" }));
      b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
        contents: `export async function createPgliteDb() { throw new Error("PGlite is not available in hosting"); }`,
        loader: "js",
      }));
    },
  }],
  // مكتبات CommonJS داخل حزمة ESM تحتاج require و__dirname.
  banner: { js: "import { createRequire as __cr } from 'node:module'; import { fileURLToPath as __fu } from 'node:url'; import { dirname as __dn } from 'node:path'; const require = __cr(import.meta.url); const __filename = __fu(import.meta.url); const __dirname = __dn(__filename);" },
  legalComments: "none",
  logLevel: "warning",
});

await writeFile(join(fn, ".vc-config.json"), JSON.stringify({
  runtime: "nodejs22.x",
  handler: "index.mjs",
  launcherType: "Nodejs",
  shouldAddHelpers: false,
  maxDuration: 30,
  regions: ["dub1"], // بجوار Supabase (eu-west-1، أيرلندا)
}, null, 2));
await writeFile(join(fn, "package.json"), JSON.stringify({ type: "module" }));
await writeFile(join(out, "static", "robots.txt"), "User-agent: *\nDisallow: /\n");
await writeFile(join(out, "config.json"), JSON.stringify({
  version: 3,
  routes: [{ handle: "filesystem" }, { src: "/(.*)", dest: "/api" }],
}, null, 2));
console.log("Vercel output ready:", out);
