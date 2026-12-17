// صيغة الحفظ والمراجعة (أ-3، R7) واتجاه الحفظ (ج-2، R8).
//
// [افتراض موثق في LLD/01] «من» و«إلى» يُكتبان دائماً بترتيب المصحف (من ≤ إلى، R6) أياً كان الاتجاه،
// كما في أمثلة §6 («من النبأ إلى الناس»). والاتجاه يحدد «حدّ التقدم»:
//   - من البقرة (forward): الحد هو «إلى»، والتقدم أن يزيد.
//   - من الناس (backward): الحد هو «من»، والتقدم أن ينقص.
//
// الآيات (ADR-0008) اختيارية، ولسورة واحدة فقط. وداخل السورة يتقدم الطالب من أولها إلى آخرها أياً كان اتجاهه.
import { ayahsIn, isUnit, unitHasAyahs, unitLabel, unitMax, type Unit } from "./units";

export type Direction = "forward" | "backward";

export interface Range {
  unit: Unit;
  from: number;
  to: number;
  /** آيتا البداية والنهاية حين يكون الموضع سورة واحدة. غيابهما: السورة دون تحديد (كل سجل سابق) */
  fromAyah?: number;
  toAyah?: number;
}

export type Progress = "advanced" | "same" | "regressed" | "incomparable";

export function isValidRange(r: Range): boolean {
  const max = unitMax(r.unit);
  if (r.fromAyah !== undefined || r.toAyah !== undefined) {
    if (!unitHasAyahs(r.unit) || r.from !== r.to || !Number.isInteger(r.fromAyah) || !Number.isInteger(r.toAyah)
      || r.fromAyah! < 1 || r.fromAyah! > r.toAyah! || r.toAyah! > (ayahsIn(r.unit, r.from) ?? 0)) return false;
  }
  return (
    Number.isInteger(r.from) && Number.isInteger(r.to) &&
    r.from >= 1 && r.to <= max && r.from <= r.to
  );
}

/** السورة كاملة: من أول آية إلى آخرها. */
export const wholeSurah = (n: number): Range => ({ unit: "surah", from: n, to: n, fromAyah: 1, toAyah: ayahsIn("surah", n)! });

/** بلغ آخر السورة. undefined: لا آيات، فلا يُعرف. */
export const reachedEnd = (r: Range): boolean | undefined => (r.toAyah === undefined ? undefined : r.toAyah >= (ayahsIn(r.unit, r.to) ?? 0));

/** «النبأ»، أو «البقرة 15 إلى 25». sep: بين سورتين. */
export function rangeLabel(r: Range, sep: string): string {
  const a = unitLabel(r.unit, r.from);
  if (r.from !== r.to) return `${a}${sep}${unitLabel(r.unit, r.to)}`;
  if (r.fromAyah === undefined || r.toAyah === undefined || (r.fromAyah === 1 && reachedEnd(r))) return a;
  return r.fromAyah === r.toAyah ? `${a} ${r.toAyah}` : `${a} ${r.fromAyah} إلى ${r.toAyah}`;
}

/** خانة واحدة من موضع: «عبس 42»، أو «عبس»، أو «الجزء 30». */
export const placeText = (unit: Range["unit"], n: number, ayah?: number): string =>
  `${unitLabel(unit, n)}${unitHasAyahs(unit) && ayah !== undefined ? ` ${ayah}` : ""}`;
/** خليتا «من» و«إلى» في الكشوف والتقارير. */
export const placeCells = (r: Range | null, none = "لا مراجعة"): [string, string] =>
  r ? [placeText(r.unit, r.from, r.fromAyah), placeText(r.unit, r.to, r.toAyah)] : [none, none === "—" ? none : ""];

/** ما وصل إليه: «النبأ»، أو «البقرة 25». */
export const reachedLabel = (r: Range, direction: Direction): string =>
  `${unitLabel(r.unit, frontier(r, direction))}${reachedEnd(r) === false ? ` ${r.toAyah}` : ""}`;

export function frontier(r: Range, direction: Direction): number {
  return direction === "forward" ? r.to : r.from;
}

/** مقارنة حفظ هذا الأسبوع بالسابق. اختلاف الوحدة (سورة/جزء) لا يُقارن: [افتراض] لا تنبيه. */
export function compareProgress(prev: Range, next: Range, direction: Direction): Progress {
  if (prev.unit !== next.unit) return "incomparable";
  const a = frontier(prev, direction);
  const b = frontier(next, direction);
  if (a === b) {
    // السورة نفسها: آية النهاية تحكم إن عُرفت. ومن لم تُعرف آيته قبل هذا الأسبوع لا يُحكم له بشيء.
    if (next.toAyah === undefined) return "same";
    if (prev.toAyah === undefined) return "incomparable";
    return next.toAyah === prev.toAyah ? "same" : next.toAyah > prev.toAyah ? "advanced" : "regressed";
  }
  const forwardMove = b > a;
  return (direction === "forward") === forwardMove ? "advanced" : "regressed";
}

/** موضعه كما هو، لمن لم يتقدّم: ما انتهى إليه (ق-03). */
export function prefillHifz(prev: Range, direction: Direction): Range {
  const f = frontier(prev, direction);
  if (reachedEnd(prev)) return wholeSurah(f);
  return { unit: prev.unit, from: f, to: f, ...(prev.toAyah !== undefined && { fromAyah: prev.toAyah, toAyah: prev.toAyah }) };
}

/**
 * قراءة موضع من مدخل غير موثوق (جسم طلب، ملف) إلى الشكل الواحد: الشكل فقط، والحدود يفحصها isValidRange.
 * كانت هذه القراءة مكتوبة مرتين في الخادم (الأسبوع والطلاب) بوحدات وحدود ثابتة فيهما.
 * null: لا موضع (مثل «لا مراجعة»). undefined: الشكل غير صالح.
 */
export function readRange(v: unknown): Range | null | undefined {
  if (v === null || v === undefined) return null;
  const x = v as Partial<Range>;
  if (!isUnit(x.unit) || !Number.isInteger(x.from) || !Number.isInteger(x.to)) return undefined;
  // الآيات اختيارية (ADR-0008): تطبيق لم يتحدّث بعد يرفع دونها
  const ayat = x.fromAyah != null || x.toAyah != null;
  if (ayat && (!Number.isInteger(x.fromAyah) || !Number.isInteger(x.toAyah))) return undefined;
  return { unit: x.unit, from: x.from!, to: x.to!, ...(ayat && { fromAyah: x.fromAyah!, toAyah: x.toAyah! }) };
}
