// كيف يُخزَّن موضع الحفظ والمراجعة في القاعدة (سيناريو 4): الموضع الوحيد الذي يعرف أسماء الأعمدة.
//
// كانت الأعمدة الخمسة (unit، from، to، from_ayah، to_ayah) مكتوبة بأسمائها في ثمانية ملفات من ست وحدات
// (الأسبوع، والإحصاء، والداعمين، وبيانات الجهاز، وقالب Excel، والطلاب)، وكل واحد يعيد بناء Range بنفسه.
// وإضافة الآيات (ADR-0008، ترحيل 0007) مسّت 18 ملفاً غير اختباري في إيداع واحد: 5 في الخادم و7 في الواجهة و5 في الحزمة وترحيل. الآن:
//   - وحدة جديدة بالشكل نفسه (صفحة، حزب): لا تغيير هنا ولا في أي استعلام (سجل الوحدات + position_units).
//   - شكل جديد للموضع (مثل رقم صفحة بجانب السورة): هذا الملف وحده + ترحيل، والاستعلامات تبقى كما هي.
import type { Range, Unit } from "@alshifa/domain";

type Part = "unit" | "from" | "to" | "from_ayah" | "to_ayah";

/** الأعمدة في كل جدول يحمل موضعاً، ونوعها في SQL. */
const STORED = {
  hifz: { unit: "hifz_unit", from: "hifz_from", to: "hifz_to", from_ayah: "hifz_from_ayah", to_ayah: "hifz_to_ayah" },
  review: { unit: "review_unit", from: "review_from", to: "review_to", from_ayah: "review_from_ayah", to_ayah: "review_to_ayah" },
  /** موضع الكشف الأول للطالب (ق-02): دون آيات */
  baseline: { unit: "initial_hifz_unit", from: "initial_hifz_from", to: "initial_hifz_to" },
  daily: {
    unit: "range_unit", from: "range_from", to: "range_to",
    from_ayah: "range_from_ayah", to_ayah: "range_to_ayah",
  },
} as const satisfies Record<string, Partial<Record<Part, string>>>;

export type Slot = keyof typeof STORED;
const SQL_TYPE: Record<Part, string> = { unit: "text", from: "smallint", to: "smallint", from_ayah: "smallint", to_ayah: "smallint" };
const parts = (slot: Slot) => Object.entries(STORED[slot]) as [Part, string][];

/** حقول الموضع في صف مقروء بالاسم المستعار as: as_unit، as_from... */
export type PositionFields<A extends string> = { [K in `${A}_${Part}`]?: unknown };

/**
 * جزء SELECT لموضع: `r.hifz_unit as "hifz_unit", ...`. wrap يلفّ كل عمود (مثل lag(...) over w).
 * table: الاسم المستعار للجدول في الاستعلام.
 */
export function positionSelect(table: string, slot: Slot, as: string, wrap: (column: string) => string = (c) => c): string {
  return parts(slot).map(([part, column]) => `${wrap(`${table}.${column}`)} as "${as}_${part}"`).join(", ");
}

/** يعيد بناء Range من صف قرأه positionSelect. null: لا موضع. */
export function readPosition(row: object, as: string): Range | null {
  const r = row as Record<string, unknown>;
  const unit = r[`${as}_unit`] as Unit | null | undefined;
  if (!unit) return null;
  const fromAyah = r[`${as}_from_ayah`] as number | null | undefined;
  const toAyah = r[`${as}_to_ayah`] as number | null | undefined;
  return {
    unit, from: r[`${as}_from`] as number, to: r[`${as}_to`] as number,
    ...(fromAyah != null && toAyah != null && { fromAyah, toAyah }),
  };
}

/** يفصل الموضع عن بقية الصف (لإرسال الصف إلى الواجهة دون أعمدته الخام). */
export function takePosition<T extends object>(row: T, as: string): [Range | null, Omit<T, `${typeof as}_${Part}`>] {
  const rest = Object.fromEntries(Object.entries(row).filter(([k]) => !k.startsWith(`${as}_`)));
  return [readPosition(row, as), rest as Omit<T, `${typeof as}_${Part}`>];
}

/** قيم الأعمدة لموضع، بترتيب positionColumns. */
export function positionValues(r: Range | null, slot: Slot): unknown[] {
  return parts(slot).map(([part]) => {
    if (!r) return null;
    switch (part) {
      case "unit": return r.unit;
      case "from": return r.from;
      case "to": return r.to;
      case "from_ayah": return r.fromAyah ?? null;
      case "to_ayah": return r.toAyah ?? null;
    }
  });
}

export const positionColumns = (slot: Slot): string[] => parts(slot).map(([, c]) => c);

/** أنواع SQL لأعمدة الموضع (للإدراج الجماعي بـ unnest). */
export const positionSqlTypes = (slot: Slot): string[] => parts(slot).map(([p]) => SQL_TYPE[p]);
