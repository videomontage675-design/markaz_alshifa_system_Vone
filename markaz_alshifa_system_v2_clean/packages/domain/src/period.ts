// فترات التقارير (R25) وعرض الأسبوع (R26). زمن العمل ثابت (أسبوع يُرفع، وشهر يُعتمد)، وزمن العرض حر.
// كل ما يتغير هنا يأتي من إعدادات يضبطها مسؤول النظام، لا من أرقام ثابتة في الكود.
import { addWeeks, monthOfWeek, weekStartOf, weeksOfMonth, type IsoDate } from "./calendar";
import { currentMonth, currentWeekStart, previousMonth, todayAtCenter } from "./time";

/** حد الفترة: عدد من الأسابيع أو الأشهر. */
export interface PeriodLimit { count: number; unit: "week" | "month" }

/** إعدادات الزمن التي يضبطها مسؤول النظام. */
export interface TimeSettings {
  /** آخر يوم دراسي في الأسبوع، بترقيم JavaScript (الأحد 0 … السبت 6). القيمة الأولية الأربعاء (R26) */
  study_last_day: number;
  /** بداية العام الدراسي (شهر ويوم). null: لم تُضبط بعد، فلا يظهر خيار «من بداية العام الدراسي» */
  school_year_start: { month: number; day: number } | null;
  /** أطول فترة تقرير لكل دور. null: بلا حد */
  report_max: { supervisor: PeriodLimit | null; manager: PeriodLimit | null };
  /** حد الحضور المنخفض بالمئة: حضور أقل منه يُنبَّه عنه. القيمة الأولية 75 */
  low_attendance: number;
  /** حد هبوط الحضور بالنقاط: هبوط بقدره أو أكثر عن الفترة السابقة يُنبَّه عنه. القيمة الأولية 10 */
  drop_alert: number;
}

export const DEFAULT_TIME_SETTINGS: TimeSettings = {
  study_last_day: 3,
  school_year_start: null,
  // [افتراض س-12] حتى تُحسم: المشرف 3 أشهر، والمديرة بلا حد
  report_max: { supervisor: { count: 3, unit: "month" }, manager: null },
  low_attendance: 75,
  drop_alert: 10,
};

export const WEEKDAY_NAMES = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

function shift(d: IsoDate, days: number): IsoDate {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + days);
  return t.toISOString().slice(0, 10);
}
const weekday = (d: IsoDate) => new Date(`${d}T00:00:00Z`).getUTCDay();

/** «12/12/2026» */
export function numericDate(d: IsoDate): string {
  const [y, m, day] = d.split("-");
  return `${day}/${m}/${y}`;
}

/** آخر يوم دراسي في أسبوع يبدأ السبت. */
export function studyEndOf(weekStart: IsoDate, lastDay: number): IsoDate {
  return shift(weekStart, (lastDay - 6 + 7) % 7);
}

/** «من السبت 12/12/2026 إلى الأربعاء 16/12/2026»: من سبت الأول إلى آخر يوم دراسي في الأخير. */
export function spanText(firstWeek: IsoDate, lastWeek: IsoDate, lastDay: number): string {
  const end = studyEndOf(lastWeek, lastDay);
  return `من ${WEEKDAY_NAMES[weekday(firstWeek)]} ${numericDate(firstWeek)} إلى ${WEEKDAY_NAMES[weekday(end)]} ${numericDate(end)}`;
}

/** «تقرير هذا الأسبوع»، أو «تقرير الأسبوع الماضي»، أو «تقرير أسبوع»: والتاريخان يُكتبان معه دائماً. */
export function weekTitle(weekStart: IsoDate, now: Date = new Date()): string {
  const cw = currentWeekStart(now);
  return weekStart === cw ? "تقرير هذا الأسبوع" : weekStart === addWeeks(cw, -1) ? "تقرير الأسبوع الماضي" : "تقرير أسبوع";
}

/** الأسابيع من أسبوع إلى أسبوع، بالترتيب. */
export function weeksBetween(from: IsoDate, to: IsoDate): IsoDate[] {
  const out: IsoDate[] = [];
  for (let w = from; w <= to; w = addWeeks(w, 1)) out.push(w);
  return out;
}

/** عدد الأشهر التي تمر بها الأسابيع (الأسبوع لشهر سبته، R17). */
export const monthsSpanned = (weeks: readonly IsoDate[]) => new Set(weeks.map(monthOfWeek)).size;

export function withinLimit(weeks: readonly IsoDate[], limit: PeriodLimit | null): boolean {
  if (!limit) return true;
  return limit.unit === "week" ? weeks.length <= limit.count : monthsSpanned(weeks) <= limit.count;
}

/** «3 أشهر»، «أسبوع واحد» */
export function limitText(l: PeriodLimit): string {
  const n = l.count;
  if (l.unit === "week") return n === 1 ? "أسبوع واحد" : n === 2 ? "أسبوعان" : n <= 10 ? `${n} أسابيع` : `${n} أسبوعاً`;
  return n === 1 ? "شهر واحد" : n === 2 ? "شهران" : n <= 10 ? `${n} أشهر` : `${n} شهراً`;
}

export type PeriodPreset = "week" | "month" | "last_month" | "last3" | "school_year";
export const PERIOD_PRESETS: { key: PeriodPreset; label: string }[] = [
  { key: "week", label: "هذا الأسبوع" },
  { key: "month", label: "هذا الشهر" },
  { key: "last_month", label: "الشهر الماضي" },
  { key: "last3", label: "آخر 3 أشهر" },
  { key: "school_year", label: "العام الدراسي" },
];

export type PeriodChoice =
  | { kind: "preset"; preset: PeriodPreset }
  | { kind: "dates"; from: IsoDate; to: IsoDate }
  | { kind: "months"; from: string; to: string };

export interface ResolvedPeriod {
  /** أسابيع الفترة كاملة، الأقدم أولاً. فارغة إن لم يقع فيها أسبوع بعد */
  weeks: IsoDate[];
  /** «آخر 3 أشهر»، أو «فترة مختارة» */
  name: string;
  /** سبب عدم صلاحها، إن وُجد */
  error: string | null;
}

/** بداية العام الدراسي الجاري: آخر موعد للبداية لم يأتِ بعده اليوم. */
export function schoolYearStart(start: { month: number; day: number }, today: IsoDate): IsoDate {
  const y = Number(today.slice(0, 4));
  const at = (year: number) => `${year}-${String(start.month).padStart(2, "0")}-${String(start.day).padStart(2, "0")}`;
  return at(y) <= today ? at(y) : at(y - 1);
}

const monthsFrom = (from: string, to: string) => {
  const out: string[] = [];
  for (let m = to; m >= from && out.length < 240; m = previousMonth(m)) out.unshift(m);
  return out;
};

/**
 * تحويل اختيار المستخدم إلى أسابيع كاملة (R25): يدخل الأسبوع إن وقع سبته في الفترة، ولا يدخل المستقبل.
 * ومن اختار أياماً لا سبت بينها، فله الأسبوع الذي فيه أول يوم.
 */
export function resolvePeriod(choice: PeriodChoice, settings: Pick<TimeSettings, "school_year_start">, now: Date = new Date()): ResolvedPeriod {
  const cw = currentWeekStart(now);
  const cur = currentMonth(now);
  const upToNow = (ws: IsoDate[]) => ws.filter((w) => w <= cw);
  const ok = (name: string, weeks: IsoDate[]): ResolvedPeriod =>
    ({ name, weeks, error: weeks.length ? null : "لا يقع في هذه الفترة أسبوع بعد." });
  if (choice.kind === "preset") {
    const label = PERIOD_PRESETS.find((p) => p.key === choice.preset)!.label;
    switch (choice.preset) {
      case "week": return ok(label, [cw]);
      case "month": return ok(label, upToNow(weeksOfMonth(cur)));
      case "last_month": return ok(label, weeksOfMonth(previousMonth(cur)));
      case "last3": return ok(label, upToNow(monthsFrom(previousMonth(previousMonth(cur)), cur).flatMap(weeksOfMonth)));
      case "school_year": {
        if (!settings.school_year_start) return { name: label, weeks: [], error: "لم يضبط مسؤول النظام بداية العام الدراسي بعد." };
        const start = schoolYearStart(settings.school_year_start, todayAtCenter(now));
        const first = weekStartOf(start) < start ? addWeeks(weekStartOf(start), 1) : start;
        return ok(label, first <= cw ? weeksBetween(first, cw) : []);
      }
    }
  }
  if (choice.kind === "months") {
    if (!/^\d{4}-\d{2}$/.test(choice.from) || !/^\d{4}-\d{2}$/.test(choice.to)) return { name: "فترة مختارة", weeks: [], error: "اختر الشهرين." };
    if (choice.from > choice.to) return { name: "فترة مختارة", weeks: [], error: "شهر البداية بعد شهر النهاية." };
    return ok("فترة مختارة", upToNow(monthsFrom(choice.from, choice.to).flatMap(weeksOfMonth)));
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(choice.from) || !/^\d{4}-\d{2}-\d{2}$/.test(choice.to)) return { name: "فترة مختارة", weeks: [], error: "اختر التاريخين." };
  if (choice.from > choice.to) return { name: "فترة مختارة", weeks: [], error: "تاريخ البداية بعد تاريخ النهاية." };
  const first = weekStartOf(choice.from) < choice.from ? addWeeks(weekStartOf(choice.from), 1) : choice.from;
  const last = weekStartOf(choice.to);
  const weeks = first <= last ? weeksBetween(first, last) : [weekStartOf(choice.from)];
  return ok("فترة مختارة", upToNow(weeks));
}

/** الفترة السابقة بالطول نفسه، للمقارنة. */
export function previousWeeks(weeks: readonly IsoDate[]): IsoDate[] {
  if (!weeks.length) return [];
  return weeksBetween(addWeeks(weeks[0]!, -weeks.length), addWeeks(weeks[0]!, -1));
}

/** حد الفترة لدور. المسؤول لا يرى تقارير. */
/** أطول فترة للتقارير بحسب مساحة العمل، لا الدور: الدور الجديد يأخذ حد مساحته دون تعديل هنا. */
export function limitFor(workspace: string, s: Pick<TimeSettings, "report_max">): PeriodLimit | null {
  return workspace === "supervisor" ? s.report_max.supervisor : workspace === "manager" ? s.report_max.manager : null;
}

/** قراءة إعدادات الزمن من المخزن، مع القيم الأولية لما لم يُضبط. */
export function timeSettingsFrom(raw: Record<string, unknown>): TimeSettings {
  const max = (raw.report_max ?? undefined) as TimeSettings["report_max"] | undefined;
  return {
    study_last_day: raw.study_last_day === undefined ? DEFAULT_TIME_SETTINGS.study_last_day : Number(raw.study_last_day),
    school_year_start: (raw.school_year_start as TimeSettings["school_year_start"] | undefined) ?? DEFAULT_TIME_SETTINGS.school_year_start,
    report_max: max ?? DEFAULT_TIME_SETTINGS.report_max,
    low_attendance: raw.low_attendance === undefined ? DEFAULT_TIME_SETTINGS.low_attendance : Number(raw.low_attendance),
    drop_alert: raw.drop_alert === undefined ? DEFAULT_TIME_SETTINGS.drop_alert : Number(raw.drop_alert),
  };
}
