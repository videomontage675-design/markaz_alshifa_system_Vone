// أقسام الصفحة الرئيسية للمشرف: ثابتة المكان والترتيب، فيحفظها المستخدم. دوال صرفة لتُختبر وحدها.
import type { Bootstrap } from "@alshifa/domain";
import type { IconName } from "../components/Icon";
import type { Task } from "./tasks";

export interface Section {
  key: string;
  path: string;
  label: string;
  icon: IconName;
  /** قسم أُضيف حديثاً: تظهر عليه «جديد» حتى يُفتح أول مرة على هذا الجهاز. تُزال العلامة من هنا في الإصدار التالي. */
  fresh?: boolean;
}

export const SUPERVISOR_SECTIONS: Section[] = [
  { key: "circles", path: "circles", label: "حلقاتي", icon: "book" },
  { key: "students", path: "pick/students", label: "الطلاب", icon: "person" },
  { key: "reports", path: "sheets", label: "التقارير", icon: "report" },
  { key: "dropouts", path: "dropouts", label: "المنقطعون", icon: "away" },
  { key: "weeks", path: "weeks", label: "أسابيع سابقة", icon: "calendar" },
  { key: "excel", path: "pick/excel", label: "ملفات Excel", icon: "table" },
];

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
