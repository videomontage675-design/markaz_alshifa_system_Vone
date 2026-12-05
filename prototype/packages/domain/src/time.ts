// وقت المركز (ف-3): كل الأيام والأسابيع والشهور تُحسب بتوقيت محلي واحد للمركز.
import { weekStartOf, type IsoDate } from "./calendar";

/** [افتراض ف-3] جبل حبشي، تعز: توقيت اليمن (UTC+3، بلا توقيت صيفي). */
export const CENTER_TZ = "Asia/Aden";

/** تاريخ اليوم «YYYY-MM-DD» بتوقيت المركز. */
export function todayAtCenter(now: Date = new Date(), tz: string = CENTER_TZ): IsoDate {
  return now.toLocaleDateString("en-CA", { timeZone: tz }); // en-CA = YYYY-MM-DD
}

/** سبت الأسبوع الجاري بتوقيت المركز. */
export function currentWeekStart(now: Date = new Date()): IsoDate {
  return weekStartOf(todayAtCenter(now));
}

/** الشهر «YYYY-MM» الذي فيه اليوم. */
export function currentMonth(now: Date = new Date()): string {
  return todayAtCenter(now).slice(0, 7);
}

/** انتهى الشهر؟ لا يُعتمد تقرير شهر لم ينتهِ (ق-11: «في أول الشهر يتولد»). */
export function isMonthOver(month: string, now: Date = new Date()): boolean {
  return currentMonth(now) > month;
}

export function previousMonth(month: string): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

/** «نوفمبر 2026» */
export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return `${MONTHS_AR[m - 1]} ${y}`;
}

/** «السبت 5 ديسمبر» — بداية الأسبوع بصيغة يفهمها المشرف. */
export function weekLabel(weekStart: IsoDate): string {
  const [, m, d] = weekStart.split("-").map(Number) as [number, number, number];
  return `أسبوع ${d} ${MONTHS_AR[m - 1]}`;
}

/** «YYYY-MM-DD HH:MM» الآن بتوقيت المركز. */
export function nowAtCenter(now: Date = new Date(), tz: string = CENTER_TZ): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now).map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

export interface UploadDeadline {
  /** يوم الأسبوع بترقيم JavaScript: الأحد 0 … الخميس 4 … السبت 6 */
  weekday: number;
  time: string;
}

/** موعد رفع الأسبوع (ج-4): «YYYY-MM-DD HH:MM» داخل الأسبوع نفسه. */
export function deadlineOf(weekStart: IsoDate, d: UploadDeadline): string {
  const offset = (d.weekday - 6 + 7) % 7;
  const t = new Date(`${weekStart}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + offset);
  return `${t.toISOString().slice(0, 10)} ${d.time}`;
}

/** آخر أسبوع حلّ موعد رفعه: تعرضه اللوحة افتراضياً (ق-08: «لآخر أسبوع»). */
export function latestDueWeek(d: UploadDeadline, now: Date = new Date()): IsoDate {
  const cw = currentWeekStart(now);
  return nowAtCenter(now) >= deadlineOf(cw, d) ? cw : weekStartOf(addDays(cw, -1));
}

function addDays(d: IsoDate, n: number): IsoDate {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
