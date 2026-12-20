// بيانات العمل دون اتصال (ADR-0003): كل ما يلزم الجهاز في طلب واحد، مقيداً بنطاق المستخدم (ADR-0006).
import { addWeeks, can, currentWeekStart, isValidRange, readRange, type Bootstrap } from "@alshifa/domain";
import type { Queryable } from "../../../shared/db/db";
import type { AuthUser } from "../../identity/index";
import { loadSettings } from "../../organization/index";
import { mapSubmission, RECORD_COLS, submissionsQuery, toRecord, type RecordRow } from "../../weekly/index";
import { unreadCount } from "../../notifications/index";
import { positionSelect, takePosition, type PositionFields } from "../../../shared/persistence/positions";

/** null = كل الفروع. يُمرَّر إلى SQL مصفوفةً أو null. */
const scope = (u: AuthUser) => u.branchIds;
const circleScope = (u: AuthUser) => u.circleIds ?? null;

/** عدد الأسابيع المرفوعة لكل طالب في ذاكرة الجهاز: للتعبئة، و«لم يتقدم منذ 3 أسابيع»، والمقارنة. */
const RECORDS_PER_STUDENT = 4;

export async function bootstrap(q: Queryable, user: AuthUser, now = new Date()): Promise<Bootstrap> {
  const s = scope(user);
  const cs = circleScope(user);
  const since = addWeeks(currentWeekStart(now), -12);
  const [branches, teachers, circles, students, studentPaths, grades, dailyRecitationTypes, settings, submissions, records, unread, lasts] = await Promise.all([
    q.query<Bootstrap["branches"][number]>(
      `select id, name, status, live_from as "liveFrom", official_at as "officialAt" from branches
        where ($1::smallint[] is null or id = any($1)) order by id`, [s]),
    q.query<Bootstrap["teachers"][number]>(
      `select id, full_name as "fullName", phone, branch_id as "branchId", is_active as "isActive" from teachers
        where ($1::smallint[] is null or branch_id = any($1)) order by id`, [s]),
    q.query<Bootstrap["circles"][number]>(
      `select id, branch_id as "branchId", teacher_id as "teacherId", name, gender,
              meeting_days as "meetingDays", status
         from circles
        where ($1::smallint[] is null or branch_id = any($1))
          and ($2::int[] is null or id = any($2)) order by branch_id, id`, [s, cs]),
    q.query<Omit<Bootstrap["students"][number], "baseline"> & PositionFields<"base">>(
      `select st.id, st.full_name as "fullName", st.gender, st.birth_year as "birthYear",
              st.circle_id as "circleId", st.guardian_phone as "guardianPhone",
              st.enrolled_on as "enrolledOn", st.status,
              st.memorization_direction as "direction", st.notebook_order as "notebookOrder",
              ${positionSelect("st", "baseline", "base")}
         from students st join circles c on c.id = st.circle_id
        where ($1::smallint[] is null or c.branch_id = any($1))
          and ($2::int[] is null or c.id = any($2))
        order by st.circle_id, st.notebook_order, st.id`, [s, cs]),
    q.query<{
      studentId: number; pathCode: string; label: string; kind: string; unit: string | null;
      startNumber: number | null; startAyah: number | null; startPage: number | null; changedAt: string;
    }>(
      `select distinct on (p.student_id) p.student_id as "studentId", p.path_code as "pathCode",
              m.label, m.kind, p.start_unit as unit, p.start_number as "startNumber",
              p.start_ayah as "startAyah", p.start_page as "startPage", p.changed_at as "changedAt"
         from student_memorization_paths p join memorization_paths m on m.code = p.path_code
         join students st on st.id = p.student_id join circles c on c.id = st.circle_id
        where ($1::smallint[] is null or c.branch_id = any($1))
          and ($2::int[] is null or c.id = any($2))
        order by p.student_id, p.changed_at desc, p.id desc`, [s, cs]),
    q.query<{ code: string; label: string }>(`select code, label from grade_scale where is_active order by sort_order`),
    q.query<Bootstrap["dailyRecitationTypes"][number]>(
      `select code, label, is_active as "isActive", sort_order as "sortOrder"
         from daily_recitation_types where is_active order by sort_order, code`,
    ),
    loadSettings(q),
    q.query(submissionsQuery(`($1::smallint[] is null or c.branch_id = any($1))
                              and ($3::int[] is null or c.id = any($3))
                              and s.week_start >= $2
                              order by s.week_start desc, s.circle_id`), [s, since, cs]),
    // السجلات لمن يُدخل الأسابيع دون اتصال (إذن الرفع)، أياً كان دوره
    can(user, "week.submit")
      ? q.query<RecordRow>(
          `select * from (
              select ${RECORD_COLS},
                     row_number() over w as n, s.locked_at is null as open, lag(s.locked_at is null) over w as before_open,
                     lag(r.week_start) over w > r.week_start + 7 as before_gap
                from weekly_records r join week_submissions s on s.id = r.submission_id join students st on st.id = r.student_id
                join circles c on c.id = st.circle_id
               where ($1::smallint[] is null or c.branch_id = any($1))
                 and ($3::int[] is null or c.id = any($3))
                 and st.status in ('regular', 'dropout')
              window w as (partition by r.student_id order by r.week_start desc)) r
            where n <= $2 or open or before_open or before_gap`, [s, RECORDS_PER_STUDENT, cs])
      : Promise.resolve([] as RecordRow[]),
    unreadCount(q, user.id),
    q.query<{ studentId: number; typeCode: string } & PositionFields<"range">>(
      `select distinct on (r.student_id, r.type_code) r.student_id as "studentId", r.type_code as "typeCode",
              ${positionSelect("r", "daily", "range")}
         from daily_recitations r join students st on st.id = r.student_id join circles c on c.id = st.circle_id
        where ($1::smallint[] is null or c.branch_id = any($1))
          and ($2::int[] is null or c.id = any($2))
        order by r.student_id, r.type_code, r.recitation_date desc, r.recorded_at desc`, [s, cs]),
  ]);
  return {
    syncedAt: now.toISOString(),
    branches, teachers, circles,
    students: students.map((row) => {
      const [baseline, st] = takePosition(row, "base");
      return { ...(st as Omit<Bootstrap["students"][number], "baseline">), baseline };
    }),
    studentPaths: studentPaths.map((path) => {
      const start = path.unit === "page"
        ? readRange({ unit: "page", from: path.startPage, to: path.startPage })
        : readRange(path.unit ? {
          unit: path.unit, from: path.startNumber, to: path.startNumber,
          ...(path.startAyah != null && { fromAyah: path.startAyah, toAyah: path.startAyah }),
        } : null);
      return {
        studentId: path.studentId, pathCode: path.pathCode, label: path.label, kind: path.kind,
        start: start && start !== undefined && isValidRange(start) ? start : null, changedAt: path.changedAt,
      };
    }),
    grades, dailyRecitationTypes, settings,
    submissions: submissions.map((x) => mapSubmission(x as never)),
    records: records.map(toRecord),
    unreadNotifications: unread,
    lastRecitations: lasts.flatMap((row) => {
      const [range, rest] = takePosition(row, "range");
      return range ? [{ ...(rest as { studentId: number; typeCode: string }), range }] : [];
    }),
  };
}
