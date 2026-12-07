// مسار إعداد الأسبوع (ق-03، ق-13، §6): التعبئة المسبقة، والأسبوع المتوقع، وملخص الاستثناءات.
// يعمل في الجوال دون اتصال، والخادم يعيد التحقق عند الرفع (ف-2).
import type { EditField } from "./contracts";
import type { IsoDate } from "./calendar";
import { compareProgress, frontier, prefillHifz, type Direction, type Range } from "./memorization";
import { unitMax } from "./quran";
import { validateWeeklyEntry, type Issue, type WeeklyContext, type WeeklyEntry } from "./weekly";

/** سجل أسبوع مرفوع لطالب (من الخادم أو من ذاكرة الجهاز). */
export interface StoredRecord {
  studentId: number;
  /** الحلقة التي رُفع فيها السجل: قد تختلف عن حلقة الطالب الآن إن نُقل (R3) */
  circleId: number;
  weekStart: IsoDate;
  absenceDays: number;
  excuseDays: number;
  hifz: Range;
  review: Range | null;
  grade: string;
  note: string | null;
}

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

// ═══ التوقع: بطاقة الطالب تأتي جاهزة، والمشرف يؤكدها بلمسة أو يغيّرها ═══

const sign = (d: Direction) => (d === "forward" ? 1 : -1);

/** سرعة الطالب المعتادة: وسيط تقدمه بين أسابيعه الأخيرة. ومن لا يكفي تاريخه يُتوقع له تقدم واحد. */
export function usualPace(history: readonly StoredRecord[], direction: Direction): number {
  const steps: number[] = [];
  for (let i = 0; i + 1 < history.length; i++) {
    const now = history[i]!.hifz, before = history[i + 1]!.hifz;
    if (now.unit === before.unit) steps.push(Math.max(0, sign(direction) * (frontier(now, direction) - frontier(before, direction))));
  }
  if (!steps.length) return 1;
  steps.sort((a, b) => a - b);
  return steps[Math.floor(steps.length / 2)]!;
}

/** نطاق من موضع إلى موضع بترتيب المصحف (R6) أياً كان الاتجاه. */
export const spanRange = (unit: Range["unit"], a: number, b: number): Range => ({ unit, from: Math.min(a, b), to: Math.max(a, b) });

/** ما يُسجَّل حين يصل الطالب إلى موضع: من بعد موضعه السابق حتى ما وصل إليه. */
export function hifzReached(prev: Range, reached: number, direction: Direction): Range {
  const f = frontier(prev, direction);
  return sign(direction) * (reached - f) > 0 ? spanRange(prev.unit, f + sign(direction), reached) : { unit: prev.unit, from: reached, to: reached };
}

/**
 * المراجعة المتوقعة، من نمط الطالب نفسه:
 * من راجع أسبوعه الأخير مما انتهى إليه قبله، يُتوقع له المقطع التالي (ويعود إلى البداية إن بلغ موضع حفظه).
 * ومن يكرر مراجعته، يُتوقع له ما راجعه آخر مرة.
 */
export function expectedReview(history: readonly StoredRecord[], direction: Direction): Range | null {
  const done = history.filter((h) => h.review).map((h) => h.review!);
  const [last, before] = done;
  if (!last) return null;
  const hifz = history[0]!.hifz;
  if (!before || before.unit !== last.unit || hifz.unit !== last.unit) return last;
  const d = sign(direction);
  const start = (r: Range) => (d > 0 ? r.from : r.to);
  const end = (r: Range) => (d > 0 ? r.to : r.from);
  const origin = d > 0 ? 1 : unitMax(last.unit);
  const continues = start(last) === end(before) + d || (start(last) === origin && start(before) !== origin);
  if (!continues) return last;
  const limit = frontier(hifz, direction) - d; // آخر ما قبل موضع الحفظ
  if (d * (limit - origin) < 0) return last;
  const next = end(last) + d;
  const from = d * (limit - next) >= 0 ? next : origin;
  const to = from + d * (last.to - last.from);
  return spanRange(last.unit, from, d * (limit - to) >= 0 ? to : limit);
}

/** الأسبوع المتوقع للطالب (ق-03، R10). التاريخ: الأسابيع السابقة لهذا الأسبوع، الأحدث أولاً. */
export function expectedEntry(history: readonly StoredRecord[], direction: Direction, baseline?: Range | null): WeeklyEntry {
  const prev = history[0];
  if (!prev) return prefillEntry(undefined, direction, baseline);
  const f = frontier(prev.hifz, direction);
  const reached = Math.min(unitMax(prev.hifz.unit), Math.max(1, f + sign(direction) * usualPace(history, direction)));
  return {
    absenceDays: 0, excuseDays: 0,
    hifz: hifzReached(prev.hifz, reached, direction),
    review: expectedReview(history, direction), grade: prev.grade, note: "",
  };
}

/** من غاب الأسبوع كله: يبقى حفظه حيث هو، ولا مراجعة (R15: لا خانة فارغة). */
export function absentEntry(history: readonly StoredRecord[], direction: Direction, baseline?: Range | null): Pick<WeeklyEntry, "hifz" | "review"> {
  const at = history[0]?.hifz ?? baseline ?? null;
  return { hifz: at && prefillHifz(at, direction), review: null };
}

/**
 * طلاب كشف الأسبوع. القاعدة نفسها في الجوال والخادم وقالب Excel:
 * الرفع الأول: طلاب الحلقة الآن، عدا من سُجّل أسبوعه في حلقة أخرى قبل نقله.
 * والتعديل: من في الكشف المرفوع وما زال في الحلقة. ومن نُقل بعده يبقى سجله كما هو.
 */
export function weekRoster<T extends { id: number }>(
  current: readonly T[], weekRecords: readonly Pick<StoredRecord, "studentId" | "circleId">[], circleId: number, uploaded: boolean,
): T[] {
  const here = new Set(weekRecords.filter((r) => r.circleId === circleId).map((r) => r.studentId));
  if (uploaded) return current.filter((s) => here.has(s.id));
  const elsewhere = new Set(weekRecords.filter((r) => r.circleId !== undefined && r.circleId !== circleId).map((r) => r.studentId));
  return current.filter((s) => !elsewhere.has(s.id));
}

/** مواضع الخطأ في طلب التعديل (R20) */
export const EDIT_FIELDS = ["hifz", "review", "attendance", "grade"] as const satisfies readonly EditField[];
export const EDIT_FIELD_LABELS: Record<EditField, string> = {
  hifz: "الحفظ", review: "المراجعة", attendance: "الغياب أو العذر", grade: "التقدير",
};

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
