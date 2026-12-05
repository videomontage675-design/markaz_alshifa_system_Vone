export { STUDENT_STATUS_LABELS, type Range, type StudentStatus } from "@alshifa/domain";

/** سنوات الميلاد المحتملة لطلاب الحلقات (أ-6: سنة الميلاد بدل العمر)، الأحدث أولاً. */
export function currentYearHint(): number[] {
  const y = new Date().getFullYear();
  return Array.from({ length: 60 }, (_, i) => y - 3 - i);
}
