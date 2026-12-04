// البذر بالبيانات الوهمية. على قاعدة خارجية (Supabase) يُشترط SEED_PASSWORD صريحاً:
// المستودع عام، فلا كلمة مرور افتراضية تصل إلى قاعدة منشورة.
import { openDb } from "../config";
import { migrate } from "../db/migrate";
import { seed } from "../seed/seed";

const { db, kind } = await openDb();
const password = process.env.SEED_PASSWORD ?? (kind === "pglite" ? "demo-1234" : "");
if (!password || (kind !== "pglite" && password.length < 10)) {
  console.error("حدّد SEED_PASSWORD (10 أحرف على الأقل) قبل البذر على قاعدة خارجية.");
  process.exit(1);
}
await migrate(db);
const { users } = await seed(db, { password });
console.log(`بُذرت البيانات الوهمية (${kind}). الحسابات: ${users.join("، ")}`);
if (kind === "pglite") console.log("كلمة المرور المحلية: demo-1234 (للتطوير فقط)");
await db.close();
