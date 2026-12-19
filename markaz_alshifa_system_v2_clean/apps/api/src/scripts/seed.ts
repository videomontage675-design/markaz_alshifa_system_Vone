// البذر بالبيانات الوهمية. على قاعدة خارجية (Supabase) يُشترط SEED_PASSWORD صريحاً:
// المستودع عام، فلا كلمة مرور افتراضية تصل إلى قاعدة منشورة.
// يعمل على مرحلتين، وكل مرحلة تُتخطى إن كانت بياناتها موجودة: السجل (الحسابات والحلقات والطلاب)، ثم التاريخ الأسبوعي.
import { openDb } from "../main/config";
import { migrate } from "../shared/db/migrate";
import { seed, seedHistory } from "../seed/seed";

const { db, kind } = await openDb();
await migrate(db);

const hasUsers = (await db.query("select 1 from users limit 1")).length > 0;
if (!hasUsers) {
  const password = process.env.SEED_PASSWORD ?? (kind === "pglite" ? "demo-1234" : "");
  if (!password || (kind !== "pglite" && password.length < 10)) {
    console.error("حدّد SEED_PASSWORD (10 أحرف على الأقل) قبل البذر على قاعدة خارجية.");
    process.exit(1);
  }
  const { users } = await seed(db, { password, includeDemoTeacher: kind === "pglite" });
  console.log(`بُذر السجل الوهمي (${kind}). الحسابات: ${users.join("، ")}`);
  if (kind === "pglite") console.log("كلمة المرور المحلية: demo-1234 (للتطوير فقط)");
} else {
  console.log("السجل موجود: تُخطّي إنشاء الحسابات والطلاب.");
}

const hasWeeks = (await db.query("select 1 from week_submissions limit 1")).length > 0;
if (!hasWeeks) {
  const h = await seedHistory(db);
  console.log(`أُضيف التاريخ الأسبوعي الوهمي: ${h.submissions} أسبوع حلقة، ${h.records} سجل طالب.`);
} else {
  console.log("الأسابيع موجودة: تُخطّي التاريخ الوهمي.");
}
await db.close();
