// مسح بيانات الفرع التجريبي قبل البداية الموحدة. خذ نسخة احتياطية قبل التشغيل.
//   عرض ما سيُمسح فقط:  npm run pilot:reset -w @alshifa/api -- --branch عناقب
//   المسح فعلاً:         npm run pilot:reset -w @alshifa/api -- --branch عناقب --apply --confirm عناقب
// يقبل --branch رقم الفرع أيضاً. --confirm يبقى اسمه كما هو.
// لا يطبّق ترحيلات: يعمل على القاعدة كما هي، وإن نقصها ترحيل توقف بخطأ دون أن يغيّر شيئاً.
import { parseArgs } from "node:util";
import { openDb } from "../main/config";
import { pilotReset, PilotResetError, type PilotResetCounts } from "../ops/pilot-reset";

const { values } = parseArgs({
  options: { branch: { type: "string" }, apply: { type: "boolean", default: false }, confirm: { type: "string" } },
});
if (!values.branch) {
  console.error("حدّد الفرع: --branch <الاسم أو الرقم>");
  process.exit(1);
}

const LABELS: Record<keyof PilotResetCounts, string> = {
  submissions: "كشوف أسابيع",
  records: "سجلات طلاب في الكشوف",
  editRequests: "طلبات تعديل",
  commands: "أوامر رفع محفوظة",
  monthlyReports: "تقارير شهرية",
  notifications: "تنبيهات (في النظام كله)",
  dropoutsReset: "طلاب «منقطعون» من كشوف التجربة يعودون منتظمين",
  dropoutsKept: "طلاب جعلتهم الإدارة منقطعين بيدها، يبقون كما هم",
};

const { db, kind } = await openDb();
try {
  const r = await pilotReset(db, { branch: values.branch, apply: values.apply, confirm: values.confirm });
  console.log(`قاعدة البيانات: ${kind} · فرع ${r.branch.name} (${r.branch.id})`);
  for (const [k, label] of Object.entries(LABELS)) console.log(`  ${r.counts[k as keyof PilotResetCounts]}\t${label}`);
  console.log(r.applied
    ? "تم المسح. عاد الفرع «لم يبدأ»، وسُجّل المسح في سجل العمليات."
    : "لم يُمسح شيء. للمسح أضف: --apply --confirm <اسم الفرع>");
} catch (e) {
  console.error(e instanceof PilotResetError ? e.message : e);
  process.exitCode = 1;
} finally {
  await db.close();
}
