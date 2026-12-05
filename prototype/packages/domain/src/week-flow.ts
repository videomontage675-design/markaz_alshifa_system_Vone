// مسار إعداد الأسبوع (ق-03، ق-13، §6): التعبئة المسبقة، وزر «لا تغيير»، وملخص الاستثناءات.
// يعمل في الجوال دون اتصال، والخادم يعيد التحقق عند الرفع (ف-2).
import type { IsoDate } from "./calendar";
import { compareProgress, prefillHifz, type Direction, type Range } from "./memorization";
import { validateWeeklyEntry, type Issue, type WeeklyContext, type WeeklyEntry } from "./weekly";

/** سجل أسبوع مرفوع لطالب (من الخادم أو من ذاكرة الجهاز). */
export interface StoredRecord {
  studentId: number;
  weekStart: IsoDate;
  absenceDays: number;
  excuseDays: number;
  hifz: Range;
  review: Range | null;
  grade: string;
  note: string | null;
}

const sameRange = (a: Range | null, b: Range | null) =>
  a === b || (!!a && !!b && a.unit === b.unit && a.from === b.from && a.to === b.to);

/**
 * التعبئة المسبقة (ق-03): الغياب والعذر صفر، و«من» الحفظ يبدأ مما انتهى إليه، والمراجعة والتقدير كما كانا.
 * baseline: موضع الحفظ من الكشف الأول للطالب الجديد الذي لا أسبوع له بعد.
 */
export function prefillEntry(prev: StoredRecord | undefined, direction: Direction, baseline?: Range | null): WeeklyEntry {
  if (!prev) {
    return {
      absenceDays: 0, excuseDays: 0,
      hifz: baseline ? prefillHifz(baseline, direction) : null,
      review: null, grade: "", note: "",
    };
  }
  return {
    absenceDays: 0, excuseDays: 0,
    hifz: prefillHifz(prev.hifz, direction),
    review: prev.review, grade: prev.grade, note: "",
  };
}

/** زر «لا تغيير» (§6): ينسخ الأسبوع السابق للطالب كما هو، عدا الملاحظة. */
export function noChangeEntry(prev: StoredRecord): WeeklyEntry {
  return {
    absenceDays: prev.absenceDays, excuseDays: prev.excuseDays,
    hifz: prev.hifz, review: prev.review, grade: prev.grade, note: "",
  };
}

export function entriesEqual(a: WeeklyEntry, b: WeeklyEntry): boolean {
  return a.absenceDays === b.absenceDays && a.excuseDays === b.excuseDays &&
    sameRange(a.hifz, b.hifz) && sameRange(a.review, b.review) &&
    a.grade === b.grade && (a.note ?? "") === (b.note ?? "");
}

export interface StudentWeek {
  studentId: number;
  name: string;
  direction: Direction;
  entry: WeeklyEntry;
  /** الأسابيع المرفوعة السابقة لهذا الأسبوع، الأحدث أولاً */
  history: readonly StoredRecord[];
}

export interface ExceptionsSummary {
  /** من غاب يوماً أو أكثر دون عذر */
  absent: number[];
  /** من له عذر */
  excused: number[];
  /** من تقدّم حفظه عن الأسبوع السابق */
  advanced: number[];
  /** من لم يتقدم حفظه منذ 3 أسابيع */
  stalled: number[];
  /** تراجع لم يؤكَّد بعد */
  unconfirmedRegressions: number[];
  /** الأخطاء التي تمنع الرفع، لكل طالب */
  errors: { studentId: number; issues: Issue[] }[];
}

export const STALL_WEEKS = 3; // ق-13

/** ملخص الاستثناءات قبل الرفع (ق-13): ما يستحق الانتباه فقط. */
export function exceptionsSummary(
  students: readonly StudentWeek[],
  ctx: Omit<WeeklyContext, "direction" | "previousHifz">,
): ExceptionsSummary {
  const s: ExceptionsSummary = { absent: [], excused: [], advanced: [], stalled: [], unconfirmedRegressions: [], errors: [] };
  for (const st of students) {
    const { entry, history, direction } = st;
    const prev = history[0];
    const issues = validateWeeklyEntry(entry, { ...ctx, direction, previousHifz: prev?.hifz ?? null });
    const errs = issues.filter((i) => i.severity === "error");
    if (errs.length) s.errors.push({ studentId: st.studentId, issues: errs });
    if (issues.some((i) => i.code === "HIFZ_REGRESSED")) s.unconfirmedRegressions.push(st.studentId);
    if (entry.absenceDays > 0) s.absent.push(st.studentId);
    if (entry.excuseDays > 0) s.excused.push(st.studentId);
    if (!entry.hifz) continue;
    if (prev && compareProgress(prev.hifz, entry.hifz, direction) === "advanced") s.advanced.push(st.studentId);
    // لم يتقدم منذ 3 أسابيع: موضعه الآن ليس أبعد من موضعه قبل 3 أسابيع مرفوعة
    const old = history[STALL_WEEKS - 1];
    const since = old ? compareProgress(old.hifz, entry.hifz, direction) : "incomparable";
    if (since === "same" || since === "regressed") s.stalled.push(st.studentId);
  }
  return s;
}
