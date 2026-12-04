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
