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

export const SUPERVISOR_SECTIONS: Section[] = [
  { key: "circles", path: "circles", label: "حلقاتي", icon: "book" },
  { key: "students", path: "students", label: "الطلاب", icon: "person" },
  { key: "reports", path: "sheets", label: "التقارير", icon: "report" },
  { key: "dropouts", path: "dropouts", label: "المنقطعون", icon: "away" },
  { key: "weeks", path: "weeks", label: "أسابيع سابقة", icon: "calendar" },
  { key: "excel", path: "pick/excel", label: "ملفات Excel", icon: "table" },
];

export const MANAGER_SECTIONS: Section[] = [
  { key: "monthly", path: "monthly", label: "اعتماد الشهر", icon: "check" },
  { key: "uploads", path: "uploads", label: "متابعة الرفع", icon: "upload" },
  { key: "students", path: "students", label: "الطلاب", icon: "person" },
  { key: "stats", path: "stats", label: "الإحصاء", icon: "chart" },
  { key: "dropouts", path: "dropouts", label: "المنقطعون", icon: "away" },
  { key: "supporters", path: "supporters", label: "تقرير الداعمين", icon: "report" },
  { key: "launch", path: "launch", label: "الفروع في النظام", icon: "building", fresh: true },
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
    circles: tasks.filter((t) => t.state === "fix" || t.state === "reopened").length,
    reports: returned,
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
