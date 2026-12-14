// تقرير الشهر المستنبط (ق-11، R13، أ-4، أ-5): لا إدخال إضافي، كله من الأسابيع المرفوعة.
import { weeksOfMonth, type IsoDate } from "./calendar";
import type { Range } from "./memorization";
import type { StoredRecord } from "./week-flow";

export interface MonthlyRow {
  studentId: number;
  /** ما وصل إليه آخر الشهر: حفظ آخر أسبوع مرفوع في الشهر */
  hifz: Range | null;
  review: Range | null;
  absenceTotal: number;
  excuseTotal: number;
  /** أ-4: تقدير الشهر = آخر تقدير */
  lastGrade: string | null;
  /** عدد الأسابيع التي له فيها سجل */
  weeksRecorded: number;
}

export interface MonthlyReport {
  month: string;
  weeks: IsoDate[];
  /** الأسابيع التي لم تُرفع للحلقة (ق-11: «يظهر فيه الأسبوع الناقص») */
  missingWeeks: IsoDate[];
  rows: MonthlyRow[];
}

/**
 * students: طلاب الحلقة بترتيب الدفتر. records: سجلاتهم في أسابيع الشهر.
 * submittedWeeks: الأسابيع التي رُفعت للحلقة.
 * weeks: أسابيع الشهر التي يُحسب فيها الفرع (R27: من أسبوع إطلاقه). الأصل أسابيع الشهر كلها.
 */
export function deriveMonthly(
  month: string,
  studentIds: readonly number[],
  records: readonly StoredRecord[],
  submittedWeeks: readonly IsoDate[],
  weeks: readonly IsoDate[] = weeksOfMonth(month),
): MonthlyReport {
  const submitted = new Set(submittedWeeks);
  const inMonth = records.filter((r) => weeks.includes(r.weekStart))
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  const rows = studentIds.map((id): MonthlyRow => {
    const mine = inMonth.filter((r) => r.studentId === id);
    const last = mine[mine.length - 1];
    return {
      studentId: id,
      hifz: last?.hifz ?? null,
      review: last ? last.review : null,
      absenceTotal: mine.reduce((s, r) => s + r.absenceDays, 0),
      excuseTotal: mine.reduce((s, r) => s + r.excuseDays, 0),
      lastGrade: last?.grade ?? null,
      weeksRecorded: mine.length,
    };
  });
  return { month, weeks: [...weeks], missingWeeks: weeks.filter((w) => !submitted.has(w)), rows };
}

/** حالات التقرير الشهري (ق-11، R21): يُستخرج تلقائياً، وتعتمده المديرة مباشرة. */
export type MonthlyStatus = "draft" | "approved" | "returned";

export const MONTHLY_STATUS_LABELS: Record<MonthlyStatus, string> = {
  draft: "بانتظار اعتماد المديرة",
  approved: "معتمد",
  returned: "أُعيد إلى المشرف",
};

/** القيمة الأولية لحد هبوط الحضور (10 نقاط). والحد الفعلي يضبطه مسؤول النظام (drop_alert في الإعدادات). */
export const DROP_ALERT = 0.10;

export type MonthlyConcern = "missing" | "edit_open" | "drop";

/** ما يجعل التقرير يحتاج نظر المديرة قبل اعتماده. والسليم (بلا شيء) يُعتمد مع غيره دفعة واحدة. */
export function monthlyConcerns(i: { missingWeeks: number; editOpen: boolean; attendanceRate: number | null; previousRate: number | null }, drop: number = DROP_ALERT): MonthlyConcern[] {
  const out: MonthlyConcern[] = [];
  if (i.missingWeeks > 0) out.push("missing");
  if (i.editOpen) out.push("edit_open");
  // بالنقاط المعروضة على الشاشة، فلا يختلف الحكم عما تراه المديرة
  if (i.attendanceRate !== null && i.previousRate !== null
    && Math.round(i.previousRate * 100) - Math.round(i.attendanceRate * 100) >= Math.round(drop * 100)) out.push("drop");
  return out;
}
