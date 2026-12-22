// أقسام الصفحة الرئيسية للمشرف وللمديرة: ثابتة المكان والترتيب، فيحفظها المستخدم. دوال صرفة لتُختبر وحدها.
import type { Bootstrap } from "@alshifa/domain";
import type { IconName } from "../components/Icon";
import type { Task } from "./tasks";
import type { Signal } from "./signals";

export interface Section {
  key: string;
  path: string;
  label: string;
  icon: IconName;
  /** قسم أُضيف حديثاً: تظهر عليه «جديد» حتى يُفتح أول مرة على هذا الجهاز. تُزال العلامة من هنا في الإصدار التالي. */
  fresh?: boolean;
  /** عدد ما في القسم، بجانب اسمه */
  total?: number;
}

// مهام المشرف في الرئيسية (التصميم المعتمد في لوحة المشرف). حلقاتي والطلاب والتقارير في الشريط السفلي.
export const SUPERVISOR_SECTIONS: Section[] = [
  { key: "sheets", path: "sheets", label: "الكشوف", icon: "report" },
  { key: "monthly", path: "monthly", label: "تقارير الشهر", icon: "calendar" },
  { key: "weeks", path: "weeks", label: "أسابيع سابقة", icon: "clock" },
  { key: "period", path: "period", label: "تقرير فترة", icon: "chart" },
  { key: "dropouts", path: "dropouts", label: "المنقطعون", icon: "away" },
  { key: "excel", path: "pick/excel", label: "ملفات Excel", icon: "table" },
];

// مهام المديرة في الرئيسية. الإحصاء والطلاب والتقارير في الشريط السفلي، فلا تتكرر هنا.
export const MANAGER_SECTIONS: Section[] = [
  { key: "uploads", path: "uploads", label: "متابعة الرفع", icon: "upload" },
  { key: "monthly", path: "monthly", label: "اعتماد الشهر", icon: "check" },
  { key: "requests", path: "requests", label: "طلبات التعديل", icon: "pen" },
  { key: "launch", path: "launch", label: "الفروع", icon: "building" },
  { key: "dropouts", path: "dropouts", label: "المنقطعون", icon: "away" },
  { key: "announce", path: "notifications/new", label: "إشعار جديد", icon: "send" },
];

export interface Waiting { month: string; count: number }

/** أقسام المديرة وأرقامها. وما عليه رقم يُفتح على موضعه: أقدم شهر ينتظر، والأسبوع الذي فات موعده. */
export function managerSections(waiting: readonly Waiting[], list: readonly Signal[]): { sections: Section[]; counts: Record<string, number> } {
  const counts: Record<string, number> = { monthly: waiting.reduce((n, w) => n + w.count, 0) };
  for (const s of list) counts[s.section] = (counts[s.section] ?? 0) + s.count;
  const late = list.find((s) => s.section === "uploads");
  const path = (s: Section) => (s.key === "monthly" && waiting[0] ? `monthly/${waiting[0].month}` : s.key === "uploads" && late ? late.path : s.path);
  return { sections: MANAGER_SECTIONS.map((s) => ({ ...s, path: path(s) })), counts };
}

/** ما يحتاج المشرف في كل قسم. كشوف الأسبوع التي لم يحن رفعها ليست منها: مكانها بطاقة الأسبوع. */
export function sectionCounts(data: Bootstrap, tasks: readonly Task[], returned: number): Record<string, number> {
  return {
    sheets: tasks.filter((t) => t.state === "fix" || t.state === "reopened").length,
    monthly: returned,
    dropouts: data.students.filter((s) => s.status === "dropout").length,
  };
}

const seenKey = (userId: number, key: string) => `seen:${userId}:${key}`;
export const isFresh = (s: Section, userId: number, store: Pick<Storage, "getItem">) => {
  try { return Boolean(s.fresh) && !store.getItem(seenKey(userId, s.key)); } catch { return false; }
};
export const markSeen = (s: Section, userId: number, store: Pick<Storage, "setItem">) => {
  try { if (s.fresh) store.setItem(seenKey(userId, s.key), "1"); } catch { /* التخزين ممنوع: العلامة تبقى، ولا ضرر */ }
};

/** «فرع عناقب»، أو «فروع وبرة والعين والوادي». */
export const branchesText = (names: readonly string[]) =>
  names.length === 0 ? "" : names.length === 1 ? `فرع ${names[0]}` : `${names.length === 2 ? "فرعا" : "فروع"} ${names.join(" و")}`;
