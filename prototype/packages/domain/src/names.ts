// تطبيع النص العربي للمقارنة والبحث (R2: كشف تكرار الاسم الرباعي).
// [افتراض] قواعد التطبيع: إزالة التشكيل والتطويل، وتوحيد الألف والياء والتاء المربوطة، وضغط المسافات.

const DIACRITICS = /[ً-ٰٟۖ-ۭ]/g;
const TATWEEL = /ـ/g;

export function normalizeArabic(input: string): string {
  return input
    .replace(DIACRITICS, "")
    .replace(TATWEEL, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\s+/g, " ")
    .trim();
}

/** مفتاح المقارنة لاسم الطالب: يُخزَّن في students.name_key ويُقارَن داخل الفرع. */
export function nameKey(fullName: string): string {
  return normalizeArabic(fullName);
}

/** الاسم الرباعي: أربعة أجزاء على الأقل (§4). */
export function isFourPartName(fullName: string): boolean {
  return normalizeArabic(fullName).split(" ").filter(Boolean).length >= 4;
}

/**
 * الاسم المختصر للبطاقات: الأول واللقب، ويُضاف اسم الأب إن تشابه اثنان، ثم الاسم كاملاً إن بقي التشابه.
 * التقارير تعرض الاسم الرباعي دائماً.
 */
export function shortNames(students: readonly { id: number; fullName: string }[]): Map<number, string> {
  // «عبد الله» و«أبو بكر» اسم واحد
  const parts = (n: string) => n.trim().replace(/(^|\s)(عبد|أبو|ابو)\s+/g, "$1$2\u00a0").split(/[^\S\u00a0]+/);
  const forms = [
    (p: string[]) => [p[0], p.length > 1 ? p.at(-1) : ""],
    (p: string[]) => (p.length > 2 ? [p[0], p[1], p.at(-1)] : p),
    (p: string[]) => p,
  ].map((pick) => new Map(students.map((s) => [s.id, pick(parts(s.fullName)).filter(Boolean).join(" ")])));
  return new Map(students.map((s) => {
    const unique = forms.find((m) => students.every((o) => o.id === s.id || nameKey(m.get(o.id)!) !== nameKey(m.get(s.id)!)));
    return [s.id, (unique ?? forms[2]!).get(s.id)!];
  }));
}
