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

  // الأسبوع كاملاً (الخادم)
  WEEK_LOCKED: "هذا الأسبوع مقفل لأن تقرير شهره اعتُمد. لتعديله تعيد المديرة التقرير إلى المشرف.",
  WEEK_NOT_SATURDAY: "بداية الأسبوع يجب أن تكون سبتاً.",
  WEEK_FUTURE: "لا يُرفع أسبوع لم يبدأ بعد.",
  WEEK_STUDENTS_MISMATCH: "قائمة طلاب الحلقة تغيّرت منذ آخر تحديث. حدّث البيانات ثم راجع الأسبوع.",
  WEEK_HAS_ERRORS: "في الأسبوع أخطاء تمنع رفعه: {count}. صحّحها ثم أعد الرفع.",

  // قالب Excel (ق-04): كل خطأ برقم السطر وسببه
  XL_ROW: "السطر {row}: {reason}",
  XL_NOT_TEMPLATE: "هذا الملف ليس قالب أسبوع من النظام. نزّل القالب من صفحة الحلقة ثم املأه.",
  XL_WRONG_CIRCLE: "القالب لحلقة أو أسبوع غير الذي تحاول رفعه.",
  XL_UNKNOWN_STUDENT: "رقم الطالب {id} ليس في هذه الحلقة.",
  XL_MISSING_STUDENT: "الطالب {name} ({id}) غير موجود في الملف.",
  XL_DUPLICATE_STUDENT: "رقم الطالب {id} مكرر في الملف.",
  XL_BAD_NUMBER: "«{value}» ليس عدداً في خانة {column}.",
  XL_BAD_UNIT: "الوحدة في خانة {column} يجب أن تكون «سورة» أو «جزء»{orNone}.",
  XL_BAD_POSITION: "«{value}» في خانة {column} ليس {unit} صحيحاً.",
  XL_BAD_GRADE: "التقدير «{value}» ليس من القائمة.",

  // الكشوف الأولى (ق-02)
  ROSTER_NAME_SHORT: "الاسم يجب أن يكون رباعياً.",
  ROSTER_DUPLICATE_FILE: "الاسم مكرر في الملف نفسه (السطر {other}).",
  ROSTER_DUPLICATE_BRANCH: "يوجد في الفرع طالب بالاسم نفسه (رقمه {id}). أكّد إن كان طالباً آخر.",
  ROSTER_HIFZ_UNCLEAR: "لم يُفهم الحفظ «{value}». اختره من القائمة.",
  ROSTER_BAD_YEAR: "سنة الميلاد «{value}» غير صحيحة.",
  ROSTER_BAD_DIRECTION: "اتجاه الحفظ يجب أن يكون «من الناس» أو «من البقرة».",
} as const;

export type MessageCode = keyof typeof MESSAGES;

export function message(code: MessageCode, vars: Record<string, string | number> = {}): string {
  return MESSAGES[code].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}
