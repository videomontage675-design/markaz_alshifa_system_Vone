// الإعدادات من متغيرات البيئة فقط (ADR-0015): لا قيم سرية في الشيفرة.
import { createPgDb } from "./db/pg";
import type { Db } from "./db/db";

// يقرأ apps/api/.env إن وُجد (Node ≥ 21.7). يمكن تعطيله لعزل التشغيل المحلي.
if (process.env.SKIP_ENV_FILE !== "1") {
  try { process.loadEnvFile(".env"); } catch { /* لا ملف: لا بأس */ }
}

export const env = {
  /** فارغ = PGlite محلياً في مجلد .data (تطوير دون حسابات). */
  databaseUrl: process.env.DATABASE_URL ?? "",
  localDataDir: process.env.LOCAL_DATA_DIR ?? ".data/pglite",
  port: Number(process.env.PORT ?? 8787),
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? "http://localhost:5173")
    .split(",").map((s) => s.trim()).filter(Boolean),
};

export async function openDb(): Promise<{ db: Db; kind: "postgres" | "pglite" }> {
  if (env.databaseUrl) return { db: createPgDb(env.databaseUrl), kind: "postgres" };
  // في الاستضافة القرص مؤقت: قاعدة محلية هناك تضيع بياناتها، فالأفضل أن يتوقف الخادم.
  if (process.env.VERCEL || process.env.RENDER || process.env.NODE_ENV === "production") {
    throw new Error("DATABASE_URL غير مضبوط في بيئة التشغيل. أضفه في إعدادات الخادم.");
  }
  // تحميل كسول: PGlite للتطوير المحلي فقط، فلا يدخل حزمة الاستضافة.
  const { createPgliteDb } = await import("./db/pglite");
  return { db: await createPgliteDb(env.localDataDir), kind: "pglite" };
}
