// إحصاء الإدارة: حقيقة واحدة لكل طالب في كل أسبوع مرفوع، وكل رقم يُحسب منها.
// الخادم يرسلها مضغوطة، والجهاز يحسب منها، فيعمل الإحصاء دون اتصال ويتغير بلمسة دون انتظار.
import { attendanceRate, isFullUnexcusedAbsence } from "./attendance";
import type { IsoDate } from "./calendar";
import { compareProgress, type Direction, type Range } from "./memorization";

export interface Fact {
  studentId: number;
  /** الحلقة التي رُفع فيها الكشف، لا حلقة الطالب الآن: فتطابق الأرقام كشوفها */
  circleId: number;
  week: IsoDate;
  meetingDays: number;
  absenceDays: number;
  excuseDays: number;
  /** وصل إلى أبعد مما قبله. null: لا يُعرف (أول أسبوع له، أو تغيّرت الوحدة) */
  advanced: boolean | null;
  reviewed: boolean;
  grade: string;
}

/** سطر لكل طالب في كل حلقة: [رقم الطالب، رقم الحلقة، أسابيعه مضغوطة]. */
export interface InsightsDTO {
  generatedAt: string;
  weeks: IsoDate[];
  grades: string[];
  rows: [number, number, string][];
}

export function advancedFrom(before: Range | null, hifz: Range, direction: Direction): boolean | null {
  const p = before ? compareProgress(before, hifz, direction) : "incomparable";
  return p === "incomparable" ? null : p === "advanced";
}

// كل أسبوع: الأيام، الغياب، العذر، التقدّم (2 = لا يُعرف)، المراجعة، ثم رقم التقدير. والأسبوع غير المرفوع فارغ.
export function packFacts(facts: readonly Fact[], weeks: IsoDate[], generatedAt: string): InsightsDTO {
  const grades = [...new Set(facts.map((f) => f.grade))];
  const at = new Map(weeks.map((w, i) => [w, i]));
  const rows = new Map<string, { s: number; c: number; cells: string[] }>();
  for (const f of facts) {
    const key = `${f.studentId}:${f.circleId}`;
    let r = rows.get(key);
    if (!r) rows.set(key, (r = { s: f.studentId, c: f.circleId, cells: weeks.map(() => "") }));
    r.cells[at.get(f.week)!] =
      `${f.meetingDays}${f.absenceDays}${f.excuseDays}${f.advanced === null ? 2 : Number(f.advanced)}${Number(f.reviewed)}${grades.indexOf(f.grade)}`;
  }
  return { generatedAt, weeks, grades, rows: [...rows.values()].map((r) => [r.s, r.c, r.cells.join(",")]) };
}

export function unpackFacts(d: InsightsDTO): Fact[] {
  return d.rows.flatMap(([studentId, circleId, cells]) => cells.split(",").flatMap((x, i): Fact[] => (x ? [{
    studentId, circleId, week: d.weeks[i]!, meetingDays: Number(x[0]), absenceDays: Number(x[1]), excuseDays: Number(x[2]),
    advanced: x[3] === "2" ? null : x[3] === "1", reviewed: x[4] === "1", grade: d.grades[Number(x.slice(5))]!,
  }] : [])));
}

/** غاب الأسبوع كله، بعذر أو دونه: لا يُسأل فيه عن حفظ ولا مراجعة ولا تقدير. */
export const missedWeek = (f: Pick<Fact, "meetingDays" | "absenceDays" | "excuseDays">) => f.absenceDays + f.excuseDays >= f.meetingDays;
export const missedUnexcused = (f: Fact) => isFullUnexcusedAbsence(f);

export type RateKey = "attendance" | "hifz" | "review" | "grade";

/** النسبة لمجموعة حقائق، أو null إن لم يوجد ما تُحسب منه (R9). good: التقديرات التي تُعدّ «جيد فأعلى». */
export function rateOf(key: RateKey, facts: readonly Fact[], good: ReadonlySet<string>): number | null {
  if (key === "attendance") return attendanceRate(facts);
  let n = 0, yes = 0;
  for (const f of facts) {
    if (missedWeek(f)) continue;
    const v = key === "hifz" ? f.advanced : key === "review" ? f.reviewed : good.has(f.grade);
    if (v === null) continue;
    n++;
    if (v) yes++;
  }
  return n ? yes / n : null;
}
