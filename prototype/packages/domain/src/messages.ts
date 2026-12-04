// الرسائل العربية الموحدة (§6: «رسالة عربية واضحة عند الخطأ»).
// المصدر الوحيد لنص كل رسالة: الواجهة وقارئ Excel والخادم يستعملونها كما هي.

export const MESSAGES = {
  ABSENCE_INVALID: "أيام الغياب يجب أن تكون عدداً صحيحاً من 0 فأكثر.",
  EXCUSE_INVALID: "أيام العذر يجب أن تكون عدداً صحيحاً من 0 فأكثر.",
  DAYS_EXCEED_MEETING: "مجموع الغياب والعذر ({total}) أكبر من أيام انعقاد الحلقة ({meetingDays}).",
  HIFZ_REQUIRED: "اختر الحفظ: الوحدة ثم «من» و«إلى».",
  HIFZ_RANGE: "في الحفظ: «إلى» يجب ألا يسبق «من»، والقيم ضمن السور أو الأجزاء.",
  REVIEW_RANGE: "في المراجعة: «إلى» يجب ألا يسبق «من»، والقيم ضمن السور أو الأجزاء.",
  GRADE_INVALID: "اختر التقدير من القائمة.",
  NOTE_TOO_LONG: "الملاحظة أطول من {max} حرفاً.",
  HIFZ_REGRESSED: "الحفظ تراجع عن الأسبوع السابق. أكّد إن كان هذا صحيحاً.",
} as const;

export type MessageCode = keyof typeof MESSAGES;

export function message(code: MessageCode, vars: Record<string, string | number> = {}): string {
  return MESSAGES[code].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}
