// وحدة السجل: الفروع والحلقات والمعلمون والطلاب والإعدادات، مقيدة بنطاق المستخدم.
import type { Queryable } from "../db/db";
import type { AuthUser } from "../auth/sessions";

/** null = كل الفروع. يُمرَّر إلى SQL مصفوفةً أو null. */
const scope = (u: AuthUser) => u.branchIds;

export async function bootstrap(q: Queryable, user: AuthUser) {
  const s = scope(user);
  const [branches, teachers, circles, students, grades, settings] = await Promise.all([
    q.query(
      `select id, name, status from branches
        where ($1::smallint[] is null or id = any($1)) order by id`, [s]),
    q.query(
      `select id, full_name as "fullName", phone, branch_id as "branchId" from teachers
        where is_active and ($1::smallint[] is null or branch_id = any($1)) order by id`, [s]),
    q.query(
      `select id, branch_id as "branchId", teacher_id as "teacherId", name, gender,
              meeting_days as "meetingDays", status
         from circles
        where ($1::smallint[] is null or branch_id = any($1)) order by branch_id, id`, [s]),
    q.query(
      `select st.id, st.full_name as "fullName", st.gender, st.birth_year as "birthYear",
              st.circle_id as "circleId", st.guardian_phone as "guardianPhone",
              st.enrolled_on as "enrolledOn", st.status,
              st.memorization_direction as "direction", st.notebook_order as "notebookOrder"
         from students st join circles c on c.id = st.circle_id
        where ($1::smallint[] is null or c.branch_id = any($1))
        order by st.circle_id, st.notebook_order, st.id`, [s]),
    q.query(`select code, label from grade_scale where is_active order by sort_order`),
    q.query<{ key: string; value: unknown }>(`select key, value from settings`),
  ]);
  return {
    syncedAt: new Date().toISOString(),
    branches, teachers, circles, students, grades,
    settings: Object.fromEntries(settings.map((r) => [r.key, r.value])),
  };
}
