// أداة توثيق فقط: تحوّل مصدر المخطط (SVG) إلى نسخة معروضة PNG بدقة 2x عبر Chrome دون واجهة.
// الاستعمال: node architecture/_visual-system/tools/render.mjs <file.svg> [...]
// الناتج: <file>.png بجانب المصدر.
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const CHROME = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
].find((p) => p && existsSync(p));
if (!CHROME) throw new Error("Chrome/Edge not found; set CHROME_PATH");

for (const arg of process.argv.slice(2)) {
  const svg = resolve(arg);
  const src = readFileSync(svg, "utf8");
  const m = src.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
  if (!m) throw new Error(`${arg}: viewBox "0 0 W H" required`);
  const [w, h] = [Math.ceil(+m[1]), Math.ceil(+m[2])];
  const png = svg.replace(/\.svg$/i, ".png");
  execFileSync(CHROME, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars",
    "--allow-file-access-from-files",
    "--force-device-scale-factor=2",
    `--window-size=${w},${h}`,
    "--virtual-time-budget=3000",
    `--screenshot=${png}`,
    pathToFileURL(svg).href,
  ], { stdio: "ignore" });
  console.log(`${arg} -> ${png} (${w}x${h} @2x)`);
}
