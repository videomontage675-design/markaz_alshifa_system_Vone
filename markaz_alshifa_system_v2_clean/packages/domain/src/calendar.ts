// تقويم الأسابيع (R17، ج-1): الأسبوع يبدأ السبت، وينتسب إلى شهر سبته.
// التواريخ نصوص «YYYY-MM-DD» بلا توقيت، فلا تتأثر بالمنطقة الزمنية (ف-3).

export type IsoDate = string;

function parse(d: IsoDate): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new RangeError(`تاريخ غير صحيح: ${d}`);
  const t = new Date(`${d}T00:00:00Z`);
  if (Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== d) {
    throw new RangeError(`تاريخ غير صحيح: ${d}`);
  }
  return t;
}

function fmt(t: Date): IsoDate {
  return t.toISOString().slice(0, 10);
}

const SATURDAY = 6; // getUTCDay: الأحد 0 … السبت 6

export function isSaturday(d: IsoDate): boolean {
  return parse(d).getUTCDay() === SATURDAY;
}

/** سبت الأسبوع الذي يقع فيه التاريخ. */
export function weekStartOf(d: IsoDate): IsoDate {
  const t = parse(d);
  const back = (t.getUTCDay() - SATURDAY + 7) % 7;
  t.setUTCDate(t.getUTCDate() - back);
  return fmt(t);
}

export function addWeeks(weekStart: IsoDate, n: number): IsoDate {
  const t = parse(weekStart);
  t.setUTCDate(t.getUTCDate() + 7 * n);
  return fmt(t);
}

/** الشهر الذي ينتسب إليه الأسبوع: «YYYY-MM» من سبته. */
export function monthOfWeek(weekStart: IsoDate): string {
  if (!isSaturday(weekStart)) throw new RangeError(`بداية الأسبوع يجب أن تكون سبتاً: ${weekStart}`);
  return weekStart.slice(0, 7);
}

/** أسابيع الشهر: كل سبت يقع في الشهر. */
export function weeksOfMonth(month: string): IsoDate[] {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new RangeError(`شهر غير صحيح: ${month}`);
  const first = `${month}-01`;
  let w = weekStartOf(first);
  if (w < first) w = addWeeks(w, 1);
  const out: IsoDate[] = [];
  while (w.slice(0, 7) === month) {
    out.push(w);
    w = addWeeks(w, 1);
  }
  return out;
}
