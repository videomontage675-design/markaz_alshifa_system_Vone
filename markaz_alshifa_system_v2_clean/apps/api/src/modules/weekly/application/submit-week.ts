// وحدة الأسبوع (ق-03..ق-07، ق-09، ق-13): رفع أسبوع حلقة كاملاً أمراً واحداً (ADR-0003).
//   - مفتاح عدم التكرار: الأمر نفسه إن وصل مرتين لا يُنفَّذ مرتين، ولا يستبدل أمر قديم متأخر أسبوعاً أحدث.
//   - الإقفال (R16): الكشف يُقفل لحظة رفعه. والمديرة وحدها تفتحه (R20)، فيحل الرفع التالي محل الأول (R12) ويُقفل من جديد.
//   - الخادم يعيد التحقق بالقواعد نفسها (ف-2)، ويرفض الأسبوع كله إن كان فيه خطأ.
import {
  currentWeekStart, isLiveIn, isSaturday, message, monthOfWeek, readRange, saturdayLabel, validateWeeklyEntry, weekRoster,
  type MessageCode, type Range, type StoredRecord, type WeekCommand, type WeekErrorDetail, type WeekResult, type WeeklyEntry,
} from "@alshifa/domain";
import type { Queryable } from "../../../shared/db/db";
import { one } from "../../../shared/db/db";
import type { AppContext } from "../../../shared/context";
import { transaction } from "../../../shared/events";
import { positionColumns, positionSelect, positionSqlTypes, positionValues, readPosition } from "../../../shared/persistence/positions";
import type { AuthUser } from "../../identity/index";
import { ApiError, badRequest, conflict, int, invalid } from "../../../shared/http";
import { authorize } from "../../access/index";
import { isMonthApproved, reopenIfReturned } from "../../monthly/index";
import { checkDropouts } from "./dropouts";
import { circleInScope, type CircleRow } from "../../organization/index";
import { lockCircle, mapSubmission, RECORD_COLS, submissionsQuery, toRecord, type RecordRow } from "../infrastructure/week-data";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** قراءة الأمر من جسم الطلب بأمان (لا نثق بالشكل). */
export function parseCommand(body: unknown): WeekCommand {
  const b = body as Partial<WeekCommand> | null;
  if (!b || typeof b !== "object") throw badRequest("طلب غير صالح.");
  if (typeof b.idempotencyKey !== "string" || !UUID.test(b.idempotencyKey)) throw badRequest("مفتاح الرفع غير صالح.");
  if (typeof b.weekStart !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(b.weekStart)) throw badRequest("الأسبوع غير صحيح.");
  if (!Array.isArray(b.records) || b.records.length > 500) throw badRequest("سجلات الأسبوع غير صالحة.");
  // قراءة الموضع واحدة في الحزمة (readRange)، فلا تُكتب الوحدات ولا حدودها هنا
  const range = (r: unknown): Range | null => {
    const x = readRange(r);
    if (x === undefined) throw badRequest("صيغة الحفظ أو المراجعة غير صالحة.");
    return x;
  };
  return {
    idempotencyKey: b.idempotencyKey.toLowerCase(),
    circleId: int(b.circleId, "الحلقة", 1),
    weekStart: b.weekStart,
    meetingDays: int(b.meetingDays, "أيام الانعقاد", 1, 7),
    records: b.records.map((r) => {
      const x = r as WeeklyEntry & { studentId: number };
      return {
        studentId: int(x.studentId, "رقم الطالب", 1),
        absenceDays: Number(x.absenceDays),
        excuseDays: Number(x.excuseDays),
        hifz: range(x.hifz),
        review: range(x.review),
        grade: typeof x.grade === "string" ? x.grade : "",
        note: typeof x.note === "string" ? x.note.trim() : "",
        regressionConfirmed: x.regressionConfirmed === true,
      };
    }),
  };
}

const weekError = (code: MessageCode, status: 400 | 409 = 409, vars?: Record<string, string | number>) =>
  new ApiError(status, status === 409 ? "CONFLICT" : "BAD_REQUEST", message(code, vars), undefined, { reason: code });

export async function loadSubmission(q: Queryable, circleId: number, weekStart: string) {
  const [s] = await q.query(submissionsQuery("s.circle_id = $1 and s.week_start = $2"), [circleId, weekStart]);
  return s ? mapSubmission(s as never) : null;
}

export async function loadWeekRecords(q: Queryable, circleId: number, weekStart: string): Promise<StoredRecord[]> {
  const rows = await q.query<RecordRow>(
    `select ${RECORD_COLS} from weekly_records r join week_submissions s on s.id = r.submission_id
      join students st on st.id = r.student_id
      where s.circle_id = $1 and s.week_start = $2 order by st.notebook_order, st.id`,
    [circleId, weekStart],
  );
  return rows.map(toRecord);
}

/** يرفض ما لا يُرفع: أسبوعاً لم يبدأ، وحلقة موقوفة، وكشفاً مقفلاً (R16)، وأسبوعاً من شهر معتمد. ويعيد الكشف المفتوح إن وُجد. */
export async function openSubmission(
  q: Queryable, circle: CircleRow, weekStart: string, now?: Date,
): Promise<{ id: number; meeting_days: number } | undefined> {
  const circleId = circle.id;
  if (!isSaturday(weekStart)) throw weekError("WEEK_NOT_SATURDAY", 400);
  if (weekStart > currentWeekStart(now)) throw weekError("WEEK_FUTURE", 400);
  if (circle.status !== "active") throw conflict("هذه الحلقة موقوفة. لا يُرفع لها أسبوع.");
  // R27: لا كشف قبل أسبوع إطلاق الفرع، فلا يقع أسبوع مرفوع قبل بدايته أبداً
  if (!circle.live_from) throw weekError("BRANCH_NOT_STARTED");
  if (!isLiveIn(circle.live_from, weekStart)) throw weekError("WEEK_BEFORE_LAUNCH", 409, { date: saturdayLabel(circle.live_from) });
  if (await isMonthApproved(q, circleId, weekStart)) throw weekError("WEEK_MONTH_APPROVED");
  const s = await one<{ id: number; meeting_days: number; locked: boolean }>(
    q, "select id, meeting_days, locked_at is not null as locked from week_submissions where circle_id = $1 and week_start = $2", [circleId, weekStart]);
  if (s?.locked) throw weekError("WEEK_LOCKED");
  return s;
}

/** سجلات أسبوع لطلاب بأعيانهم، في أي حلقة رُفعت: لتحديد طلاب الكشف (weekRoster). */
export const weekRecordsOf = (q: Queryable, studentIds: number[], weekStart: string) => q.query<{ studentId: number; circleId: number }>(
  `select r.student_id as "studentId", s.circle_id as "circleId" from weekly_records r join week_submissions s on s.id = r.submission_id
    where r.week_start = $2 and r.student_id = any($1::int[])`, [studentIds, weekStart]);

export interface SubmitOptions { source: "app" | "excel"; now?: Date }

export async function submitWeek(ctx: AppContext, user: AuthUser, cmd: WeekCommand, opts: SubmitOptions): Promise<WeekResult> {
  // الإدخال الأسبوعي (§3) لمن يملك إذن الرفع. المديرة لا تعدّل أسبوعاً إلا بإعادته إليه.
  authorize(user, "week.submit");

  return transaction(ctx, async (q, publish) => {
    const circle = await circleInScope(q, user, cmd.circleId);
    // إعادة الإرسال قد تصل والأمر الأول ما زال ينفَّذ: ننتظره، ثم نجد نتيجته
    await lockCircle(q, circle.id);
    // ١. الأمر نفسه وصل من قبل؟ نعيد نتيجته دون تنفيذ (ADR-0003)
    const seen = await one<{ circle_id: number; week_start: string }>(
      q,
      `select s.circle_id, s.week_start from processed_commands p join week_submissions s on s.id = p.submission_id
        where p.idempotency_key = $1`,
      [cmd.idempotencyKey],
    );
    if (seen) {
      return {
        submission: (await loadSubmission(q, seen.circle_id, seen.week_start))!,
        records: await loadWeekRecords(q, seen.circle_id, seen.week_start),
        duplicate: true,
      };
    }

    const existing = await openSubmission(q, circle, cmd.weekStart, opts.now);

    // ٢. طلاب الكشف (weekRoster)، وكلهم في الأمر (R15: لا خانة فارغة)
    const current = await q.query<{ id: number; full_name: string; direction: "forward" | "backward"; guardian_phone: string | null; status: string }>(
      `select id, full_name, memorization_direction as direction, guardian_phone, status from students
        where circle_id = $1 and status in ('regular', 'dropout') order by notebook_order, id`,
      [circle.id],
    );
    const students = weekRoster(current, await weekRecordsOf(q, current.map((s) => s.id), cmd.weekStart), circle.id, Boolean(existing));
    const expected = new Set(students.map((s) => s.id));
    const got = new Set(cmd.records.map((r) => r.studentId));
    if (got.size !== cmd.records.length || got.size !== expected.size || [...got].some((id) => !expected.has(id))) {
      throw weekError("WEEK_STUDENTS_MISMATCH");
    }

    // ٣. التحقق بالقواعد نفسها التي في الجوال (ق-06)
    const grades = (await q.query<{ code: string }>("select code from grade_scale where is_active")).map((g) => g.code);
    const prevRows = await q.query<{ student_id: number }>(
      `select distinct on (student_id) student_id, ${positionSelect("r", "hifz", "hifz")} from weekly_records r
        where student_id = any($1::int[]) and week_start < $2 order by student_id, week_start desc`,
      [[...expected], cmd.weekStart],
    );
    const prev = new Map(prevRows.map((p) => [p.student_id, readPosition(p, "hifz")!]));
    const byId = new Map(students.map((s) => [s.id, s]));
    const details: WeekErrorDetail[] = [];
    const daily = await dailyAttendance(q, circle.id, cmd.weekStart, [...expected]);
    for (const r of cmd.records) {
      const st = byId.get(r.studentId)!;
      const issues = validateWeeklyEntry(r, {
        meetingDays: cmd.meetingDays, gradeCodes: grades, direction: st.direction, previousHifz: prev.get(r.studentId) ?? null,
      });
      for (const i of issues) details.push({ studentId: r.studentId, message: `${st.full_name}: ${i.message}` });
      const attendance = daily.get(r.studentId);
      if (attendance && attendance.days >= cmd.meetingDays) {
        if (attendance.days > cmd.meetingDays
          || attendance.absent !== r.absenceDays
          || attendance.excused !== r.excuseDays) {
          details.push({ studentId: r.studentId, message: `${st.full_name}: لا يطابق ملخص الأسبوع سجلات الحضور اليومية.` });
        }
      }
    }
    if (details.length) throw invalid(message("WEEK_HAS_ERRORS", { count: details.length }), details);

    // ٤. الحفظ: إنشاء أو استبدال (R12)، ثم إقفال (R16). سجل من نُقل بعد الرفع الأول لا يُمس.
    let submissionId: number;
    if (existing) {
      submissionId = existing.id;
      await q.query("delete from weekly_records where submission_id = $1 and student_id = any($2::int[])", [submissionId, [...expected]]);
      await q.query(
        `update week_submissions set meeting_days = $2, idempotency_key = $3, submitted_by = $4,
                submitted_at = now(), revision = revision + 1, source = $5, locked_at = now() where id = $1`,
        [submissionId, cmd.meetingDays, cmd.idempotencyKey, user.id, opts.source],
      );
    } else {
      const [s] = await q.query<{ id: number }>(
        `insert into week_submissions (circle_id, week_start, meeting_days, idempotency_key, submitted_by, source, locked_at)
         values ($1, $2, $3, $4, $5, $6, now()) returning id`,
        [circle.id, cmd.weekStart, cmd.meetingDays, cmd.idempotencyKey, user.id, opts.source],
      );
      submissionId = s!.id;
    }
    await insertRecords(q, submissionId, cmd);
    // تصحيح شهر أعادته المديرة: يعود التقرير إلى انتظار اعتمادها (R21)
    await reopenIfReturned(q, circle.id, monthOfWeek(cmd.weekStart));
    await q.query(
      "insert into processed_commands (idempotency_key, submission_id, user_id) values ($1, $2, $3)",
      [cmd.idempotencyKey, submissionId, user.id],
    );
    await q.query(
      `insert into audit_log (user_id, action, entity, entity_id, details) values ($1, 'week_submit', 'week_submission', $2, $3)`,
      [user.id, String(submissionId), JSON.stringify({ circleId: circle.id, weekStart: cmd.weekStart, source: opts.source })],
    );

    const submission = (await loadSubmission(q, circle.id, cmd.weekStart))!;

    // ٥. الحدث (ق-07): من يُبلَّغ وبأي نص وعبر أي قناة قرار وحدة الإشعارات، لا هذه الوحدة
    await publish({
      type: "WeekSubmitted", submissionId, revision: submission.revision, weekStart: cmd.weekStart,
      attendanceRate: submission.attendanceRate,
      circleId: circle.id, circleName: circle.name, branchId: circle.branch_id, branchName: circle.branch_name,
    });

    // ٦. المنقطع (ق-09، R11): تحديث الحالة، وإعلان من بلغ المدة
    await checkDropouts(q, publish, circle, students, cmd.weekStart);

    return { submission, records: await loadWeekRecords(q, circle.id, cmd.weekStart), duplicate: false };
  });
}

interface DailyAttendanceTotals {
  days: number;
  absent: number;
  excused: number;
}

async function dailyAttendance(
  q: Queryable,
  circleId: number,
  weekStart: string,
  studentIds: number[],
): Promise<Map<number, DailyAttendanceTotals>> {
  const end = new Date(`${weekStart}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 6);
  const rows = await q.query<{ studentId: number; status: string; count: number }>(
    `select student_id as "studentId", status, count(*)::int as count
       from daily_attendance
      where circle_id = $1 and attendance_date between $2 and $3 and student_id = any($4::int[])
      group by student_id, status`,
    [circleId, weekStart, end.toISOString().slice(0, 10), studentIds],
  );
  const totals = new Map<number, DailyAttendanceTotals>();
  for (const row of rows) {
    const total = totals.get(row.studentId) ?? { days: 0, absent: 0, excused: 0 };
    total.days += row.count;
    if (row.status === "absent") total.absent += row.count;
    if (row.status === "excused") total.excused += row.count;
    totals.set(row.studentId, total);
  }
  return totals;
}

/** إدراج سجلات الأسبوع دفعة واحدة. أعمدة الموضعين من positions.ts، فشكل الموضع لا يُكتب هنا. */
async function insertRecords(q: Queryable, submissionId: number, cmd: WeekCommand) {
  const rs = cmd.records;
  const columns: [string, string, unknown[]][] = [
    ["student_id", "int", rs.map((r) => r.studentId)],
    ["absence_days", "smallint", rs.map((r) => r.absenceDays)],
    ["excuse_days", "smallint", rs.map((r) => r.excuseDays)],
    ["grade", "text", rs.map((r) => r.grade)],
    ["note", "text", rs.map((r) => r.note || null)],
    ["regression_confirmed", "boolean", rs.map((r) => r.regressionConfirmed === true)],
    ...(["hifz", "review"] as const).flatMap((slot) => {
      const values = rs.map((r) => positionValues(r[slot], slot));
      const types = positionSqlTypes(slot);
      return positionColumns(slot).map((c, i): [string, string, unknown[]] => [c, types[i]!, values.map((v) => v[i])]);
    }),
  ];
  const names = columns.map(([c]) => c).join(", ");
  await q.query(
    `insert into weekly_records (submission_id, week_start, ${names})
     select $1, $2, ${names} from unnest(${columns.map(([, t], i) => `$${i + 3}::${t}[]`).join(", ")}) as u(${names})`,
    [submissionId, cmd.weekStart, ...columns.map(([, , v]) => v)],
  );
}

/** كشف أسبوع للعرض: الحلقة، والرفع، والسجلات، وأسماء الطلاب. */
export async function weekSheet(q: Queryable, user: AuthUser, circleId: number, week: string) {
  const circle = await circleInScope(q, user, circleId);
  const records = await loadWeekRecords(q, circleId, week);
  // الأسماء من هنا لا من قائمة الجهاز: في الكشف من نُقل بعده إلى فرع آخر
  const names = await q.query<{ id: number; name: string }>(
    "select id, full_name as name from students where id = any($1::int[])", [records.map((r) => r.studentId)]);
  return {
    names: Object.fromEntries(names.map((n) => [n.id, n.name])),
    circle: { id: circle.id, name: circle.name, branchName: circle.branch_name, teacherName: circle.teacher_name },
    submission: await loadSubmission(q, circleId, week),
    records,
  };
}
