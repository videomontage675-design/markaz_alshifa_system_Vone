// ما تشترك فيه ملفات Excel: حد الحجم، والورقة المخفية، وقراءة الخانة نصاً، وقائمة التقديرات، وعنوان الأسبوع ومجاميعه.
// لا يكتب في جدول.
import ExcelJS from "exceljs";
import { percentText, weekLabel } from "@alshifa/domain";
import type { Queryable } from "../db/db";

/** حد حجم الملف المرفوع (قالب حلقة ببضع عشرات من الطلاب أقل من 100 كيلوبايت): مصدره طبقة HTTP. */
export { MAX_UPLOAD_BYTES } from "../http";

/** الورقة المخفية التي تحمل علامة القالب ورقم الحلقة. */
export const META = "النظام";

export function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((t) => t.text).join("").trim();
    if ("result" in v) return cellText(v.result as ExcelJS.CellValue);
    if ("text" in v) return cellText(v.text as ExcelJS.CellValue);
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    return "معادلة غير صحيحة";
  }
  return String(v).trim();
}

export async function gradeList(q: Queryable) {
  return q.query<{ code: string; label: string }>("select code, label from grade_scale where is_active order by sort_order");
}

export const weekTitle = (weekStart: string) => weekLabel(weekStart);
export const totalsText = (students: number, absent: number, excused: number, meetingDays: number) =>
  `عدد الطلاب: ${students}     مجموع الغياب: ${absent}     مجموع العذر: ${excused}     نسبة الحضور: ${percentText(students ? Math.max(0, 1 - (absent + excused) / (meetingDays * students)) : null)}`;
