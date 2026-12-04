// التحقق من السجل الأسبوعي للطالب (ق-06، R5–R8، R14، R15، R19).
// تُستعمل الدالة نفسها في الجوال (دون اتصال)، وفي قارئ Excel، وفي الخادم (الحَكَم النهائي).
import { compareProgress, isValidRange, type Direction, type Range } from "./memorization";
import { message, type MessageCode } from "./messages";

export const NOTE_MAX = 200; // [افتراض] «نص قصير» (§8)

export interface WeeklyEntry {
  absenceDays: number;
  excuseDays: number;
  hifz: Range | null;
  /** null = «لا مراجعة» (R14) */
  review: Range | null;
  grade: string;
  note?: string;
  /** تأكيد المشرف لتراجع الحفظ (R8) */
  regressionConfirmed?: boolean;
}

export interface WeeklyContext {
  /** أيام الانعقاد المحفوظة في سجل الأسبوع (R19) */
  meetingDays: number;
  gradeCodes: readonly string[];
  direction: Direction;
  previousHifz?: Range | null;
}

export type Field = "absenceDays" | "excuseDays" | "hifz" | "review" | "grade" | "note";

export interface Issue {
  code: MessageCode;
  field: Field;
  severity: "error" | "warning";
  message: string;
}

const isCount = (n: number) => Number.isInteger(n) && n >= 0;

export function validateWeeklyEntry(e: WeeklyEntry, ctx: WeeklyContext): Issue[] {
  const issues: Issue[] = [];
  const err = (code: MessageCode, field: Field, vars?: Record<string, string | number>) =>
    issues.push({ code, field, severity: "error", message: message(code, vars) });

  if (!isCount(e.absenceDays)) err("ABSENCE_INVALID", "absenceDays");
  if (!isCount(e.excuseDays)) err("EXCUSE_INVALID", "excuseDays");
  if (isCount(e.absenceDays) && isCount(e.excuseDays) && e.absenceDays + e.excuseDays > ctx.meetingDays) {
    err("DAYS_EXCEED_MEETING", "absenceDays", { total: e.absenceDays + e.excuseDays, meetingDays: ctx.meetingDays });
  }

  if (!e.hifz) err("HIFZ_REQUIRED", "hifz");
  else if (!isValidRange(e.hifz)) err("HIFZ_RANGE", "hifz");

  if (e.review && !isValidRange(e.review)) err("REVIEW_RANGE", "review");
  if (!ctx.gradeCodes.includes(e.grade)) err("GRADE_INVALID", "grade");
  if (e.note && e.note.length > NOTE_MAX) err("NOTE_TOO_LONG", "note", { max: NOTE_MAX });

  if (e.hifz && isValidRange(e.hifz) && ctx.previousHifz && !e.regressionConfirmed) {
    if (compareProgress(ctx.previousHifz, e.hifz, ctx.direction) === "regressed") {
      issues.push({ code: "HIFZ_REGRESSED", field: "hifz", severity: "warning", message: message("HIFZ_REGRESSED") });
    }
  }
  return issues;
}

/** يُقبل السجل إن خلا من الأخطاء. التحذيرات تحتاج تأكيداً (R8). */
export function canSubmit(issues: readonly Issue[]): boolean {
  return issues.every((i) => i.severity !== "error") && !issues.some((i) => i.code === "HIFZ_REGRESSED");
}
