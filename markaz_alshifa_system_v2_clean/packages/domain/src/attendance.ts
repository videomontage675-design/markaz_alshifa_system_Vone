// الحضور والانقطاع وعدّ الطلاب (R5، R11، R18، ج-8، ج-9).
import type { IsoDate } from "./calendar";

/** R5: الحضور = أيام الانعقاد − الغياب − العذر */
export function attendedDays(meetingDays: number, absenceDays: number, excuseDays: number): number {
  return Math.max(0, meetingDays - absenceDays - excuseDays);
}

export interface AttendanceRow {
  meetingDays: number;
  absenceDays: number;
  excuseDays: number;
}

/** نسبة الحضور لمجموعة سجلات (حلقة أو فرع)؛ null إن لم توجد سجلات (R9: «لم ترفع» لا «صفر»). */
export function attendanceRate(rows: readonly AttendanceRow[]): number | null {
  const total = rows.reduce((s, r) => s + r.meetingDays, 0);
  if (rows.length === 0 || total === 0) return null;
  const attended = rows.reduce((s, r) => s + attendedDays(r.meetingDays, r.absenceDays, r.excuseDays), 0);
  return attended / total;
}

export interface UploadedWeek extends AttendanceRow {
  weekStart: IsoDate;
}

/** أسبوع «غياب كامل دون عذر» (R11). */
export function isFullUnexcusedAbsence(w: AttendanceRow): boolean {
  return w.excuseDays === 0 && w.absenceDays >= w.meetingDays;
}

/**
 * عدد الأسابيع المتتالية من الغياب الكامل دون عذر، حتى آخر أسبوع مرفوع.
 * تُمرَّر الأسابيع **المرفوعة فقط**: غير المرفوع لا يُحتسب ولا يقطع التتابع (ج-8، تفسير [مستنتج]).
 * والعذر يقطع التتابع (ج-8).
 */
export function dropoutStreak(weeks: readonly UploadedWeek[]): number {
  const sorted = [...weeks].sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  let streak = 0;
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (!isFullUnexcusedAbsence(sorted[i]!)) break;
    streak++;
  }
  return streak;
}

/** يُنبَّه مرة واحدة عند بلوغ المدة بالضبط (ق-09)، لا في كل أسبوع بعدها. */
export function shouldAlertDropout(streak: number, thresholdWeeks: number): boolean {
  return streak === thresholdWeeks;
}

export type StudentStatus = "regular" | "dropout" | "transferred" | "khatim" | "left";

export const STUDENT_STATUS_LABELS: Record<StudentStatus, string> = {
  regular: "منتظم",
  dropout: "منقطع",
  transferred: "منتقل",
  khatim: "خاتم",
  left: "مغادر",
};

/** R18: عدّ الطلاب يشمل «منتظم» و«منقطع» فقط (ج-9). */
export function isCounted(status: StudentStatus): boolean {
  return status === "regular" || status === "dropout";
}
