// وحدة الأسبوع (weekly): كيف تُقرأ الكشوف وسجلات الطلاب فيها، ويُسلسل ما يغيّرها.
// تقرؤها وحدات أخرى (التقارير، التصدير، بيانات الجهاز) بهذه الدوال، ولا تكتب جداولها.
import type { Range, StoredRecord, SubmissionDTO, Unit } from "@alshifa/domain";
import type { Queryable } from "../db/db";

/** أعمدة السجل الأسبوعي بالأسماء التي يقرؤها toRecord. يلزم ربط الرفع باسم s. */
export const RECORD_COLS = `r.student_id, s.circle_id, r.week_start, r.absence_days, r.excuse_days,
  r.hifz_unit, r.hifz_from, r.hifz_to, r.hifz_from_ayah, r.hifz_to_ayah,
  r.review_unit, r.review_from, r.review_to, r.review_from_ayah, r.review_to_ayah, r.grade, r.note`;

export interface RecordRow {
  student_id: number; circle_id: number; week_start: string; absence_days: number; excuse_days: number;
  hifz_unit: Unit; hifz_from: number; hifz_to: number; hifz_from_ayah: number | null; hifz_to_ayah: number | null;
  review_unit: Unit | null; review_from: number | null; review_to: number | null; review_from_ayah: number | null; review_to_ayah: number | null;
  grade: string; note: string | null;
}

export const toRecord = (r: RecordRow): StoredRecord => ({
  studentId: r.student_id,
  circleId: r.circle_id,
  weekStart: r.week_start,
  absenceDays: r.absence_days,
  excuseDays: r.excuse_days,
  hifz: toRange(r.hifz_unit, r.hifz_from, r.hifz_to, r.hifz_from_ayah, r.hifz_to_ayah)!,
  review: toRange(r.review_unit, r.review_from, r.review_to, r.review_from_ayah, r.review_to_ayah),
  grade: r.grade,
  note: r.note,
});

export function toRange(unit: Unit | null, from: number | null, to: number | null, fromAyah: number | null = null, toAyah: number | null = null): Range | null {
  if (!unit) return null;
  return { unit, from: from!, to: to!, ...(fromAyah !== null && toAyah !== null && { fromAyah, toAyah }) };
}

/**
 * يُسلسل كل ما يغيّر كشوف الحلقة (الرفع، وقرار التعديل، واعتماد الشهر)، فلا يتداخل أمران على الكشف نفسه.
 * يُستدعى أول المعاملة قبل قراءة الحالة.
 */
export const lockCircle = (q: Queryable, circleId: number) => q.query("select 1 from circles where id = $1 for update", [circleId]);

/** رفع الأسابيع مع نسبة الحضور. الشرط يُمرَّر بأسماء s (الرفع) و c (الحلقة). */
export function submissionsQuery(where: string): string {
  return `select s.circle_id as "circleId", s.week_start as "weekStart", s.meeting_days as "meetingDays",
                 s.submitted_at as "submittedAt", u.display_name as "submittedBy", s.revision,
                 (s.locked_at is not null) as locked,
                 (select json_build_object('id', e.id, 'status', e.status, 'fields', e.fields) from week_edit_requests e
                   where e.submission_id = s.id and e.revision = s.revision order by e.id desc limit 1) as "editRequest",
                 (select sum(greatest(0, s.meeting_days - r.absence_days - r.excuse_days))::float
                         / nullif(count(*) * s.meeting_days, 0)
                    from weekly_records r where r.submission_id = s.id) as "attendanceRate"
            from week_submissions s
            join circles c on c.id = s.circle_id
            join users u on u.id = s.submitted_by
           where ${where}`;
}

export const mapSubmission = (r: Omit<SubmissionDTO, "submittedAt"> & { submittedAt: string | Date }): SubmissionDTO => ({
  ...r,
  submittedAt: r.submittedAt instanceof Date ? r.submittedAt.toISOString() : r.submittedAt,
});

/** كشف (باسم s) طُلب تعديله ولم يُردّ عليه، أو فُتح ولم يُرفع بعد. */
export const EDIT_BUSY = `exists (select 1 from week_edit_requests e
  where e.submission_id = s.id and e.revision = s.revision
    and (e.status = 'pending' or (e.status = 'allowed' and s.locked_at is null)))`;

/** اعتماد الشهر يُقفل أسابيعه: ما بقي مفتوحاً من شهر أُعيد ثم اعتُمد. */
export const lockWeeks = (q: Queryable, circleId: number, weeks: string[]) => q.query(
  "update week_submissions set locked_at = now() where circle_id = $1 and week_start = any($2::date[]) and locked_at is null",
  [circleId, weeks]);

/** إعادة التقرير الشهري تفتح أسابيعه للمشرف (ج-5). */
export const unlockWeeks = (q: Queryable, circleId: number, weeks: string[]) => q.query(
  "update week_submissions set locked_at = null where circle_id = $1 and week_start = any($2::date[])",
  [circleId, weeks]);
