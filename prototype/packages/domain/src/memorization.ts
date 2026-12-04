// صيغة الحفظ والمراجعة (أ-3، R7) واتجاه الحفظ (ج-2، R8).
//
// [افتراض موثق في LLD/01] «من» و«إلى» يُكتبان دائماً بترتيب المصحف (من ≤ إلى، R6) أياً كان الاتجاه،
// كما في أمثلة §6 («من النبأ إلى الناس»). والاتجاه يحدد «حدّ التقدم»:
//   - من البقرة (forward): الحد هو «إلى»، والتقدم أن يزيد.
//   - من الناس (backward): الحد هو «من»، والتقدم أن ينقص.
import { unitMax, type Unit } from "./quran";

export type Direction = "forward" | "backward";

export interface Range {
  unit: Unit;
  from: number;
  to: number;
}

export type Progress = "advanced" | "same" | "regressed" | "incomparable";

export function isValidRange(r: Range): boolean {
  const max = unitMax(r.unit);
  return (
    Number.isInteger(r.from) && Number.isInteger(r.to) &&
    r.from >= 1 && r.to <= max && r.from <= r.to
  );
}

export function frontier(r: Range, direction: Direction): number {
  return direction === "forward" ? r.to : r.from;
}

/** مقارنة حفظ هذا الأسبوع بالسابق. اختلاف الوحدة (سورة/جزء) لا يُقارن: [افتراض] لا تنبيه. */
export function compareProgress(prev: Range, next: Range, direction: Direction): Progress {
  if (prev.unit !== next.unit) return "incomparable";
  const a = frontier(prev, direction);
  const b = frontier(next, direction);
  if (a === b) return "same";
  const forwardMove = b > a;
  return (direction === "forward") === forwardMove ? "advanced" : "regressed";
}

/** التعبئة المسبقة (ق-03): «من» الحفظ يبدأ مما انتهى إليه الطالب. */
export function prefillHifz(prev: Range, direction: Direction): Range {
  const f = frontier(prev, direction);
  return { unit: prev.unit, from: f, to: f };
}
