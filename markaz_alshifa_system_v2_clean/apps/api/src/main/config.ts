// الإعدادات من متغيرات البيئة فقط (ADR-0015): لا قيم سرية في الشيفرة.
import { createPgDb } from "../shared/db/pg";
import type { Db } from "../shared/db/db";
import type { VapidConfig } from "../modules/notifications/index";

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
  /** عنوان الواجهة: لروابط الإشعار في البريد */
  appUrl: process.env.APP_URL ?? "",
};

/** مفاتيح Web Push (ADR-0007). كانت تُقرأ داخل وحدة الإشعارات؛ الآن هنا وحدها. */
export function vapidFromEnv(): VapidConfig | null {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey } = process.env;
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject: process.env.VAPID_SUBJECT ?? "mailto:admin@example.invalid" };
}

export async function openDb(): Promise<{ db: Db; kind: "postgres" | "pglite" }> {
  if (env.databaseUrl) return { db: createPgDb(env.databaseUrl, process.env.VERCEL ? 2 : 5), kind: "postgres" };
  // في الاستضافة القرص مؤقت: قاعدة محلية هناك تضيع بياناتها، فالأفضل أن يتوقف الخادم.
  if (process.env.VERCEL || process.env.RENDER || process.env.NODE_ENV === "production") {
    throw new Error("DATABASE_URL غير مضبوط في بيئة التشغيل. أضفه في إعدادات الخادم.");
  }
  // تحميل كسول: PGlite للتطوير المحلي فقط، فلا يدخل حزمة الاستضافة.
  const { createPgliteDb } = await import("../shared/db/pglite");
  return { db: await createPgliteDb(env.localDataDir), kind: "pglite" };
}
