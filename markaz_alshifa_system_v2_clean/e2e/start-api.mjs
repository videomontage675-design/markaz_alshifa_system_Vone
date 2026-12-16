// يبدأ خادماً للاختبار على قاعدة PGlite جديدة في e2e/.data: تُبذر ببيانات وهمية في كل تشغيل، ولا تمس أي قاعدة أخرى.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("./.data/pglite", import.meta.url));
const api = fileURLToPath(new URL("../apps/api", import.meta.url));
const env = { ...process.env, SKIP_ENV_FILE: "1", DATABASE_URL: "", LOCAL_DATA_DIR: dir, PORT: "8792", ALLOWED_ORIGINS: "http://localhost:5198" };
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
const seed = spawnSync("npx", ["tsx", "src/scripts/seed.ts"], { cwd: api, env, stdio: "inherit", shell: true });
if (seed.status !== 0) process.exit(seed.status ?? 1);
spawn("npx", ["tsx", "src/main/index.ts"], { cwd: api, env, stdio: "inherit", shell: true });
