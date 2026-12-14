// أدوات مشتركة بين الوحدات: قراءة السجلات، والإعدادات، والحلقة ضمن نطاق المستخدم.
import { monthOfWeek, timeSettingsFrom, type Bootstrap, type Range, type StoredRecord, type SubmissionDTO, type Unit } from "@alshifa/domain";
import { one, type Queryable } from "../db/db";
import type { AuthUser } from "../auth/sessions";
import { assertBranch, notFound } from "../http";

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

export async function loadSettings(q: Queryable): Promise<Bootstrap["settings"]> {
  const rows = await q.query<{ key: string; value: unknown }>("select key, value from settings");
  const s = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    dropout_weeks: Number(s.dropout_weeks ?? 4),
    upload_deadline: (s.upload_deadline as Bootstrap["settings"]["upload_deadline"]) ?? { weekday: 4, time: "20:00" },
    default_direction: (s.default_direction as "forward" | "backward") ?? "backward",
    ...timeSettingsFrom(s),
  };
}

export interface CircleRow {
  id: number; branch_id: number; teacher_id: number; name: string; gender: "male" | "female";
  meeting_days: number; status: string; branch_name: string; teacher_name: string;
  /** R27: سبت بداية الفرع في النظام. null: لم يبدأ */
  live_from: string | null;
}

/** الحلقة، بعد التحقق أنها في نطاق المستخدم. */
export async function circleInScope(q: Queryable, user: AuthUser, circleId: number): Promise<CircleRow> {
  const c = await one<CircleRow>(
    q,
    `select c.id, c.branch_id, c.teacher_id, c.name, c.gender, c.meeting_days, c.status,
            b.name as branch_name, t.full_name as teacher_name, b.live_from
       from circles c join branches b on b.id = c.branch_id join teachers t on t.id = c.teacher_id
      where c.id = $1`,
    [circleId],
  );
  if (!c) throw notFound("الحلقة غير موجودة.");
  assertBranch(user, c.branch_id);
  return c;
}

/**
 * يُسلسل كل ما يغيّر كشوف الحلقة (الرفع، وقرار التعديل، واعتماد الشهر)، فلا يتداخل أمران على الكشف نفسه.
 * يُستدعى أول المعاملة قبل قراءة الحالة.
 */
export const lockCircle = (q: Queryable, circleId: number) => q.query("select 1 from circles where id = $1 for update", [circleId]);

export async function isMonthApproved(q: Queryable, circleId: number, weekStart: string): Promise<boolean> {
  return Boolean(await one(
    q, "select 1 from monthly_reports where circle_id = $1 and month = $2 and status = 'approved'",
    [circleId, monthOfWeek(weekStart)]));
}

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

/** نسبة للعرض: 0.873 ← «87%». */
export const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);
