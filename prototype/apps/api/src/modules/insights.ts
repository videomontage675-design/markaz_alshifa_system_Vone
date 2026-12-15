// بيانات إحصاء الإدارة، وسجل الطالب الكامل (ق-10). قاعدة التقدّم واحدة: compareProgress في packages/domain.
import {
  addWeeks, advancedFrom, currentMonth, currentWeekStart, isSaturday, limitFor, limitText, packFacts, previousMonth, previousWeeks, weeksBetween, weeksOfMonth, withinLimit,
  type Direction, type Fact, type InsightsDTO, type StudentHistoryDTO, type Unit,
} from "@alshifa/domain";
import { one, type Queryable } from "../db/db";
import type { AuthUser } from "../auth/sessions";
import { assertBranch, badRequest, notFound, requireRole } from "../http";
import { loadSettings } from "./organization";
import { RECORD_COLS, toRange, toRecord, type RecordRow } from "./week-data";

/** الأشهر الكاملة التي يقارن بينها الإحصاء، ومعها الشهر الجاري. */
const MONTHS = 3;

interface PrevCols { pu: Unit | null; pf: number | null; pt: number | null; pfa: number | null; pta: number | null; bu: Unit | null; bf: number | null; bt: number | null; direction: Direction }
/** موضع الطالب قبل كل أسبوع: كشفه السابق أياً كانت حلقته، وإلا الكشف الأول. */
const PREV = `lag(r.hifz_unit) over w as pu, lag(r.hifz_from) over w as pf, lag(r.hifz_to) over w as pt,
  lag(r.hifz_from_ayah) over w as pfa, lag(r.hifz_to_ayah) over w as pta,
  st.initial_hifz_unit as bu, st.initial_hifz_from as bf, st.initial_hifz_to as bt, st.memorization_direction as direction`;
const advancedOf = (r: RecordRow & PrevCols) =>
  advancedFrom(toRange(r.pu, r.pf, r.pt, r.pfa, r.pta) ?? toRange(r.bu, r.bf, r.bt), toRecord(r).hifz, r.direction);

/**
 * حقائق الأسابيع للإحصاء والتقارير. دون فترة: آخر 3 أشهر كاملة والشهر الجاري.
 * ومع فترة (R25): أسابيعها والفترة السابقة لها بطولها، للمقارنة. والحد بحسب الدور من الإعدادات.
 * المشرف يرى فروعه فقط.
 */
export async function insights(q: Queryable, user: AuthUser, now = new Date(), range?: { from: string; to: string }): Promise<InsightsDTO> {
  requireRole(user, "manager", "supervisor");
  let weeks: string[];
  if (range) {
    if (!isSaturday(range.from) || !isSaturday(range.to)) throw badRequest("بداية الأسبوع يجب أن تكون سبتاً.");
    if (range.from > range.to) throw badRequest("بداية الفترة بعد نهايتها.");
    if (range.to > currentWeekStart(now)) throw badRequest("الفترة تتجاوز الأسبوع الحالي.");
    const main = weeksBetween(range.from, range.to);
    const limit = limitFor(user.role, await loadSettings(q));
    if (!withinLimit(main, limit)) throw badRequest(`أطول فترة متاحة لك ${limitText(limit!)}. يغيّرها مسؤول النظام.`);
    weeks = [...previousWeeks(main), ...main];
  } else {
    let month = currentMonth(now);
    for (let i = 0; i < MONTHS; i++) month = previousMonth(month);
    weeks = [weeksOfMonth(month)[0]!];
    while (weeks.at(-1)! < currentWeekStart(now)) weeks.push(addWeeks(weeks.at(-1)!, 1));
  }
  const rows = await q.query<RecordRow & PrevCols & { meeting_days: number }>(
    `select * from (
        select ${RECORD_COLS}, s.meeting_days, ${PREV}
          from weekly_records r join week_submissions s on s.id = r.submission_id join students st on st.id = r.student_id
        window w as (partition by r.student_id order by r.week_start)) x
      where week_start between $1 and $2
        and ($3::smallint[] is null or exists (select 1 from circles c where c.id = x.circle_id and c.branch_id = any($3)))
      order by student_id, week_start`, [weeks[0], weeks.at(-1), user.branchIds]);
  return packFacts(rows.map((r): Fact => ({
    studentId: r.student_id, circleId: r.circle_id, week: r.week_start,
    meetingDays: r.meeting_days, absenceDays: r.absence_days, excuseDays: r.excuse_days,
    advanced: advancedOf(r), reviewed: r.review_unit !== null, grade: r.grade,
  })), weeks, now.toISOString());
}

export async function studentHistory(q: Queryable, user: AuthUser, id: number): Promise<StudentHistoryDTO> {
  const st = await one<StudentHistoryDTO["student"] & { branchId: number }>(
    q,
    `select st.id, st.full_name as "fullName", st.gender, st.birth_year as "birthYear", st.guardian_phone as "guardianPhone",
            st.enrolled_on as "enrolledOn", st.status, st.status_since as "statusSince", st.memorization_direction as direction,
            c.id as "circleId", c.name as "circleName", b.id as "branchId", b.name as "branchName", t.full_name as "teacherName"
       from students st join circles c on c.id = st.circle_id join branches b on b.id = c.branch_id join teachers t on t.id = c.teacher_id
      where st.id = $1`, [id]);
  if (!st) throw notFound("الطالب غير موجود.");
  const { branchId, ...student } = st;
  assertBranch(user, branchId);
  const [weeks, transfers] = await Promise.all([
    q.query<RecordRow & PrevCols & { meeting_days: number; circle_name: string }>(
      `select ${RECORD_COLS}, s.meeting_days, c.name as circle_name, ${PREV}
         from weekly_records r join week_submissions s on s.id = r.submission_id join students st on st.id = r.student_id
         join circles c on c.id = s.circle_id
        where r.student_id = $1 window w as (partition by r.student_id order by r.week_start) order by r.week_start desc`, [id]),
    q.query<StudentHistoryDTO["transfers"][number]>(
      `select t.transferred_on as "on", a.name || '، ' || ab.name as "from", b.name || '، ' || bb.name as "to"
         from student_transfers t join circles a on a.id = t.from_circle_id join branches ab on ab.id = a.branch_id
         join circles b on b.id = t.to_circle_id join branches bb on bb.id = b.branch_id
        where t.student_id = $1 order by t.transferred_on desc, t.id desc`, [id]),
  ]);
  return {
    student,
    weeks: weeks.map((r) => ({ ...toRecord(r), meetingDays: r.meeting_days, circleName: r.circle_name, advanced: advancedOf(r) })),
    transfers,
  };
}
