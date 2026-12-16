// الطلاب: البحث بالاسم (للمديرة والمشرف)، وما تعرضه كل حلقة في صفحة «الطلاب» عند المشرف. دوال صرفة لتُختبر وحدها.
import { isCounted, normalizeArabic, reachedLabel, type StoredRecord, type StudentDTO } from "@alshifa/domain";

/**
 * كل كلمة في أي موضع من الاسم: «محمد القاسمي» يجد «محمد علي عمر القاسمي». ويشمل من ختم أو غادر.
 * null = لم يُكتب ما يكفي للبحث (حرفان).
 */
export function findStudents(students: readonly StudentDTO[], text: string): StudentDTO[] | null {
  const words = normalizeArabic(text).split(" ").filter(Boolean);
  if (words.join("").length < 2) return null;
  return students.filter((s) => { const n = normalizeArabic(s.fullName); return words.every((w) => n.includes(w)); });
}

/** طلاب الحلقة المحسوبون (R18) بترتيب الدفتر الورقي. */
export const rosterOf = (students: readonly StudentDTO[], circleId: number): StudentDTO[] =>
  students.filter((s) => s.circleId === circleId && isCounted(s.status)).sort((a, b) => a.notebookOrder - b.notebookOrder || a.id - b.id);

/** أين وصل في الحفظ: من آخر كشف مرفوع، وإلا فمن الكشف الأول. */
export function reachedIn(s: StudentDTO, records: readonly StoredRecord[]): string {
  const last = records.filter((r) => r.studentId === s.id && r.hifz).reduce<StoredRecord | null>((a, r) => (a && a.weekStart > r.weekStart ? a : r), null);
  const at = last?.hifz ?? s.baseline;
  return at ? reachedLabel(at, s.direction) : "لم يُسجَّل حفظ بعد";
}

/** أول ما يُعرض من الحلقة المفتوحة، والباقي بزر. ولا زر لاسم واحد. */
export const FIRST = 4;
export const firstOf = <T>(list: readonly T[], all: boolean): readonly T[] => (all || list.length <= FIRST + 1 ? list : list.slice(0, FIRST));
