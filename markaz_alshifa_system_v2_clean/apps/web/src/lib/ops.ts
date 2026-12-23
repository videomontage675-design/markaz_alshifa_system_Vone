// صحة النظام عند مسؤول النظام (المراقبة، HLD/07 §13): سطر الحالة في الرئيسية، وأسماء العمليات بالعربية.
// منطق بلا واجهة، ليُختبر وحده (ops.test.ts).
import { weekLabel, type AuditDTO, type OpsEventDTO, type OpsSummary } from "@alshifa/domain";
import type { IconName } from "../components/Icon";
import { countNoun } from "./format";
import { dayLabel } from "./appreciation";

export type Tone = "ok" | "warn" | "error";

export const errorsPhrase = (n: number) => countNoun(n, { one: "عطل واحد", two: "عطلان", few: "أعطال", many: "عطلاً" });
export const rejectedPhrase = (n: number) =>
  countNoun(n, { one: "طلب مرفوض", two: "طلبان مرفوضان", few: "طلبات مرفوضة", many: "طلباً مرفوضاً" });
export const lockedPhrase = (n: number) =>
  countNoun(n, { one: "حساب مقفل", two: "حسابان مقفلان", few: "حسابات مقفلة", many: "حساباً مقفلاً" });

/** سطر الرئيسية: أخطر ما في آخر 24 ساعة أولاً. «سليم» حين لا شيء، فيبقى الطريق إلى السجل ظاهراً. */
export function healthLine(s: OpsSummary): { tone: Tone; title: string } {
  const parts = [
    s.errors ? errorsPhrase(s.errors) : "",
    s.lockedUsernames.length ? lockedPhrase(s.lockedUsernames.length) : "",
    s.rejected ? rejectedPhrase(s.rejected) : "",
  ].filter(Boolean);
  if (!parts.length) return { tone: "ok", title: "النظام سليم" };
  return { tone: s.errors ? "error" : "warn", title: parts.join(" · ") };
}

/** اسم العملية من المسار، بلغة المستخدم. ما لا يُعرف يبقى بمساره. */
const OPS: [method: string, pattern: RegExp, label: string][] = [
  ["PUT", /^\/weeks$/, "رفع كشف الأسبوع"],
  ["POST", /^\/weeks\/\d+\/[\d-]+\/import$/, "رفع كشف من Excel"],
  ["POST", /^\/weeks\/\d+\/[\d-]+\/edit-request$/, "طلب تعديل كشف"],
  ["POST", /^\/edit-requests\/\d+\/decide$/, "قرار طلب تعديل"],
  ["PUT", /^\/daily\/attendance$/, "حضور اليوم"],
  ["PUT", /^\/daily\/recitations$/, "تسميع اليوم"],
  ["POST", /^\/monthly\//, "التقرير الشهري"],
  ["POST", /^\/admin\/roster\/\d+\/(preview|commit)$/, "الكشوف الأولى"],
  ["POST", /^\/students(\/\d+\/transfer)?$/, "طالب"],
  ["PATCH", /^\/students\/\d+$/, "تعديل طالب"],
  ["POST", /^\/announcements/, "إشعار يدوي"],
  ["GET", /^\/announcements/, "الإشعارات المرسلة"],
  ["GET", /^\/sync\/bootstrap$/, "تحديث بيانات الجهاز"],
  ["GET", /^\/dashboard$/, "لوحة المتابعة"],
  ["GET", /^\/insights/, "الإحصاء"],
  ["POST", /^\/auth\/change-password$/, "تغيير كلمة المرور"],
];
export function opLabel(method: string, path: string): string {
  const hit = OPS.find(([m, re]) => m === method && re.test(path));
  if (hit) return hit[2];
  if (path.startsWith("/admin/")) return "الإعداد";
  return `${method} ${path}`;
}

/** صف حدث في القائمة: عنوان قصير، وتحته من وأين ولماذا. */
export function eventRow(e: OpsEventDTO, circleName: (id: number) => string | undefined): {
  tone: Tone; icon: IconName; title: string; detail: string;
} {
  const op = opLabel(e.method, e.path);
  const c = e.context;
  const when = c?.weekStart ? weekLabel(c.weekStart) : c?.date ? dayLabel(c.date) : undefined;
  const where = [c?.circleId ? circleName(c.circleId) : undefined, when].filter(Boolean).join(" · ");
  // أول جملة من رسالة الخادم تكفي سبباً؛ والرسالة كاملة رآها المستخدم نفسه
  const why = e.message?.match(/^[^.؟!]*[.؟!]?/)?.[0]?.trim() || e.message;
  if (e.kind === "error") {
    return { tone: "error", icon: "alert", title: `عطل: ${op}`, detail: [e.userName ?? "دون جلسة", e.message].filter(Boolean).join(" · ") };
  }
  return { tone: "warn", icon: "close", title: `رُفض: ${op}`, detail: [e.userName, where, why].filter(Boolean).join(" · ") };
}

/** أسماء عمليات سجل التدقيق. ما لا يُعرف يبقى برمزه. */
const ACTIONS: Record<string, string> = {
  login: "دخول", login_failed: "دخول فاشل", password_change: "تغيير كلمة المرور",
  user_add: "إضافة حساب", user_update: "تعديل حساب", permissions_update: "تعديل صلاحيات",
  teacher_add: "إضافة معلم", teacher_update: "تعديل معلم",
  branch_add: "إضافة فرع", branch_update: "تعديل فرع", branch_launch: "بداية فرع",
  circle_add: "إضافة حلقة", circle_update: "تعديل حلقة",
  settings_update: "تعديل الإعدادات", grades_update: "تعديل سلّم التقدير", daily_recitation_types_update: "تعديل أنواع التسميع",
  student_add: "إضافة طالب", student_update: "تعديل طالب", student_transfer: "نقل طالب",
  roster_import: "رفع الكشوف الأولى", memorization_path_change: "تغيير مسار الحفظ",
  week_submit: "رفع كشف الأسبوع", week_edit_request: "طلب تعديل كشف",
  daily_attendance_saved: "حضور اليوم", daily_recitation_saved: "تسميع اليوم",
  monthly_manager_approve: "اعتماد شهري", monthly_return: "إعادة تقرير شهري",
  announcement_send: "إشعار يدوي", pilot_reset: "مسح بيانات التجربة",
};
export const actionLabel = (action: string) => ACTIONS[action] ?? action;

/** صف سجل التدقيق. الدخول الفاشل بلا فاعل: الاسم المكتوب هو موضوعه. */
export function auditRow(a: AuditDTO): { icon: IconName; title: string; detail: string; tone?: Tone } {
  if (a.action === "login_failed") return { icon: "key", tone: "warn", title: actionLabel(a.action), detail: a.entityId ?? "" };
  const icon: IconName = a.action.startsWith("login") || a.action === "password_change" ? "key"
    : a.action.startsWith("week_") || a.action.startsWith("daily_") || a.action.startsWith("monthly_") ? "report"
      : a.action.startsWith("student") || a.action === "roster_import" ? "person"
        : "gear";
  return { icon, title: actionLabel(a.action), detail: a.userName ?? "" };
}
