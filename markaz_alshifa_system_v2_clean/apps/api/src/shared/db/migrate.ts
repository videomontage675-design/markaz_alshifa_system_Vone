// مشغّل ترحيلات SQL المرقّمة (ن-3). كل ملف يُطبَّق مرة واحدة في معاملة.
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Db } from "./db";

/** يبحث صعوداً عن prototype/db/migrations، فيعمل من المصدر ومن الناتج المجمّع معاً. */
function findMigrationsDir(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 8; i++) {
    const candidate = join(dir, "db", "migrations");
    if (existsSync(candidate)) return candidate;
    dir = dirname(dir);
  }
  throw new Error("لم يُعثر على مجلد db/migrations؛ حدّد MIGRATIONS_DIR.");
}

export const DEFAULT_MIGRATIONS_DIR = process.env.MIGRATIONS_DIR ?? findMigrationsDir();

export async function migrate(db: Db, dir = DEFAULT_MIGRATIONS_DIR): Promise<string[]> {
  await db.exec(`create table if not exists schema_migrations (
    name text primary key,
    applied_at timestamptz not null default now()
  )`);
  const done = new Set((await db.query<{ name: string }>("select name from schema_migrations")).map((r) => r.name));
  const files = (await readdir(dir)).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
  const applied: string[] = [];
  for (const f of files) {
    if (done.has(f)) continue;
    const sql = await readFile(join(dir, f), "utf8");
    // نص متعدد الجمل يُنفَّذ في PostgreSQL معاملةً واحدة ضمنية: ينجح كله أو لا شيء.
    await db.exec(`${sql}\ninsert into schema_migrations (name) values ('${f.replace(/'/g, "''")}');`);
    applied.push(f);
  }
  return applied;
}
