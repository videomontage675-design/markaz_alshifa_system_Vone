// الطلاب: البحث بالاسم (للمديرة والمشرف)، وما تعرضه كل حلقة في صفحة «الطلاب» عند المشرف. دوال صرفة لتُختبر وحدها.
import { compareProgress, isCounted, normalizeArabic, reachedLabel, type StoredRecord, type StudentDTO } from "@alshifa/domain";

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

export type FollowKey = "dropout" | "stuck" | "absent";
export interface FollowUp { key: FollowKey; title: string; about: string; students: StudentDTO[] }

/** من يحتاج متابعة المشرف: المنقطعون، ومن لم يتقدّم حفظه ثلاثة أسابيع، ومن غاب أكثر من يومين في آخر أسبوع. */
export function followUps(students: readonly StudentDTO[], records: readonly StoredRecord[]): FollowUp[] {
  const last = (s: StudentDTO) => records.filter((r) => r.studentId === s.id).sort((a, b) => b.weekStart.localeCompare(a.weekStart));
  const stuck = (s: StudentDTO) => {
    const [a, b, c] = last(s);
    return Boolean(a?.hifz && b?.hifz && c?.hifz && compareProgress(b.hifz, a.hifz, s.direction) === "same" && compareProgress(c.hifz, b.hifz, s.direction) === "same");
  };
  const lists: FollowUp[] = [
    { key: "dropout", title: "منقطعون", about: "", students: students.filter((s) => s.status === "dropout") },
    { key: "stuck", title: "لم يتقدّم حفظهم", about: "3 أسابيع متتالية", students: students.filter((s) => s.status !== "dropout" && stuck(s)) },
    { key: "absent", title: "غيابهم كثير", about: "أكثر من يومين في الأسبوع", students: students.filter((s) => s.status !== "dropout" && (last(s)[0]?.absenceDays ?? 0) > 2) },
  ];
  return lists.filter((l) => l.students.length > 0);
}
