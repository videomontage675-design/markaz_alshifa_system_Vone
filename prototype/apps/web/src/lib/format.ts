// صياغة الأعداد والأوقات بالعربية الصحيحة.
import { unitLabel, type Range } from "@alshifa/domain";

/** تمييز العدد: 1 حلقة، 2 حلقتان، 3–10 حلقات، 11+ حلقة. */
export function countNoun(n: number, forms: { one: string; two: string; few: string; many: string }): string {
  if (n === 1) return forms.one;
  if (n === 2) return forms.two;
  const lastTwo = n % 100;
  if (lastTwo >= 3 && lastTwo <= 10) return `${n} ${forms.few}`;
  return `${n} ${forms.many}`;
}

export const circlesPhrase = (n: number) =>
  n === 0 ? "لا حلقات" : countNoun(n, { one: "حلقة واحدة", two: "حلقتين", few: "حلقات", many: "حلقة" });

/** الوقت فقط إن كان اليوم، وإلا التاريخ المختصر. أرقام لاتينية (ui-design-principles §3.2). */
export function shortStamp(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay
    ? d.toLocaleTimeString("ar", { hour: "numeric", minute: "2-digit", numberingSystem: "latn" })
    : d.toLocaleDateString("ar", { day: "numeric", month: "short", numberingSystem: "latn" });
}


/** 0.873 ← «87%»؛ ولا قيمة ← «لم ترفع» (R9). */
export const pct = (v: number | null | undefined, none = "لم ترفع") => (v === null || v === undefined ? none : `${Math.round(v * 100)}%`);

/** «الملك ← القلم»، أو «الجزء 2»، أو «لا مراجعة». */
export function rangeText(r: Range | null | undefined, none = "لا مراجعة"): string {
  if (!r) return none;
  const a = unitLabel(r.unit, r.from);
  return r.from === r.to ? a : `${a} ← ${unitLabel(r.unit, r.to)}`;
}

export const studentsWord = (n: number, gender?: "male" | "female") =>
  n === 1 ? (gender === "female" ? "طالبة واحدة" : "طالب واحد")
    : n === 2 ? (gender === "female" ? "طالبتان" : "طالبان")
      : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? (gender === "female" ? "طالبات" : "طلاب") : (gender === "female" ? "طالبة" : "طالباً")}`;

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("ar", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", numberingSystem: "latn" });

/** «الملك إلى القلم»: للبطاقات. والتقارير بالسهم (rangeText). */
export const spanText = (r: Range | null, none: string) =>
  !r ? none : r.from === r.to ? unitLabel(r.unit, r.from) : `${unitLabel(r.unit, r.from)} إلى ${unitLabel(r.unit, r.to)}`;

export const daysPhrase = (n: number) => countNoun(n, { one: "يوماً واحداً", two: "يومين", few: "أيام", many: "يوماً" });
