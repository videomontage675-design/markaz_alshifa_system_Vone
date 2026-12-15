// وحدة الأسبوع (ق-03..ق-07، ق-09، ق-13): رفع أسبوع حلقة كاملاً أمراً واحداً (ADR-0003).
//   - مفتاح عدم التكرار: الأمر نفسه إن وصل مرتين لا يُنفَّذ مرتين، ولا يستبدل أمر قديم متأخر أسبوعاً أحدث.
//   - الإقفال (R16): الكشف يُقفل لحظة رفعه. والمديرة وحدها تفتحه (R20)، فيحل الرفع التالي محل الأول (R12) ويُقفل من جديد.
//   - الخادم يعيد التحقق بالقواعد نفسها (ف-2)، ويرفض الأسبوع كله إن كان فيه خطأ.
import {
  currentWeekStart, percentText, dropoutStreak, isLiveIn, isSaturday, message, monthOfWeek, saturdayLabel, shouldAlertDropout,
  rangeLabel, validateWeeklyEntry, weekLabel, weekRoster,
  type MessageCode, type Range, type StoredRecord, type WeekCommand, type WeekErrorDetail, type WeekResult, type WeeklyEntry,
} from "@alshifa/domain";
import type { Db, Queryable } from "../db/db";
import { one } from "../db/db";
import type { AuthUser } from "../auth/sessions";
import { ApiError, badRequest, conflict, forbidden, int, invalid } from "../http";
import { isMonthApproved } from "./monthly";
import { circleInScope, loadSettings, type CircleRow } from "./organization";
import { lockCircle, mapSubmission, RECORD_COLS, submissionsQuery, toRange, toRecord, type RecordRow } from "./week-data";
import { deliverPushLater, managerIds, notify, supervisorIds, type Created } from "./notify";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** قراءة الأمر من جسم الطلب بأمان (لا نثق بالشكل). */
export function parseCommand(body: unknown): WeekCommand {
  const b = body as Partial<WeekCommand> | null;
  if (!b || typeof b !== "object") throw badRequest("طلب غير صالح.");
  if (typeof b.idempotencyKey !== "string" || !UUID.test(b.idempotencyKey)) throw badRequest("مفتاح الرفع غير صالح.");
  if (typeof b.weekStart !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(b.weekStart)) throw badRequest("الأسبوع غير صحيح.");
  if (!Array.isArray(b.records) || b.records.length > 500) throw badRequest("سجلات الأسبوع غير صالحة.");
  const range = (r: unknown): Range | null => {
    if (r === null || r === undefined) return null;
    const x = r as Range;
    if ((x.unit !== "surah" && x.unit !== "juz") || !Number.isInteger(x.from) || !Number.isInteger(x.to)) {
      throw badRequest("صيغة الحفظ أو المراجعة غير صالحة.");
    }
    // الآيات اختيارية (ADR-0008): تطبيق لم يتحدّث بعد يرفع دونها
    const ayat = x.fromAyah != null || x.toAyah != null;
    if (ayat && (!Number.isInteger(x.fromAyah) || !Number.isInteger(x.toAyah))) throw badRequest("أرقام الآيات غير صالحة.");
    return { unit: x.unit, from: x.from, to: x.to, ...(ayat && { fromAyah: x.fromAyah, toAyah: x.toAyah }) };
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

export async function submitWeek(db: Db, user: AuthUser, cmd: WeekCommand, opts: SubmitOptions): Promise<WeekResult> {
  // الإدخال الأسبوعي للمشرف (§3). المديرة لا تعدّل أسبوعاً إلا بإعادته إليه.
  if (user.role !== "supervisor") throw forbidden();

  const pushes: Created[] = [];
  const result = await db.tx(async (q) => {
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
    const prevRows = await q.query<{ student_id: number; hifz_unit: "surah" | "juz"; hifz_from: number; hifz_to: number; hifz_from_ayah: number | null; hifz_to_ayah: number | null }>(
      `select distinct on (student_id) student_id, hifz_unit, hifz_from, hifz_to, hifz_from_ayah, hifz_to_ayah from weekly_records
        where student_id = any($1::int[]) and week_start < $2 order by student_id, week_start desc`,
      [[...expected], cmd.weekStart],
    );
    const prev = new Map(prevRows.map((p) => [p.student_id, toRange(p.hifz_unit, p.hifz_from, p.hifz_to, p.hifz_from_ayah, p.hifz_to_ayah)!]));
    const byId = new Map(students.map((s) => [s.id, s]));
    const details: WeekErrorDetail[] = [];
    for (const r of cmd.records) {
      const st = byId.get(r.studentId)!;
      const issues = validateWeeklyEntry(r, {
        meetingDays: cmd.meetingDays, gradeCodes: grades, direction: st.direction, previousHifz: prev.get(r.studentId) ?? null,
      });
      for (const i of issues) details.push({ studentId: r.studentId, message: `${st.full_name}: ${i.message}` });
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
    await q.query(
      "update monthly_reports set status = 'draft', updated_at = now() where circle_id = $1 and month = $2 and status = 'returned'",
      [circle.id, monthOfWeek(cmd.weekStart)]);
    await q.query(
      "insert into processed_commands (idempotency_key, submission_id, user_id) values ($1, $2, $3)",
      [cmd.idempotencyKey, submissionId, user.id],
    );
    await q.query(
      `insert into audit_log (user_id, action, entity, entity_id, details) values ($1, 'week_submit', 'week_submission', $2, $3)`,
      [user.id, String(submissionId), JSON.stringify({ circleId: circle.id, weekStart: cmd.weekStart, source: opts.source })],
    );

    const submission = (await loadSubmission(q, circle.id, cmd.weekStart))!;

    // ٥. إشعار الإدارة بكل رفع (ق-07): الفرع والحلقة والأسبوع ونسبة الحضور
    pushes.push(...await notify(q, await managerIds(q), {
      kind: "week_submitted",
      title: `رُفع أسبوع ${circle.name}`,
      body: `فرع ${circle.branch_name}، ${weekLabel(cmd.weekStart)}، الحضور ${percentText(submission.attendanceRate)}` +
        (submission.revision > 1 ? ` (رفع معدّل رقم ${submission.revision})` : ""),
      link: `#/report/week/${circle.id}/${cmd.weekStart}`,
      dedupeKey: `week:${submissionId}:${submission.revision}`,
    }));

    // ٦. المنقطع (ق-09، R11): تنبيه عند بلوغ المدة، وتحديث الحالة
    pushes.push(...await checkDropouts(q, circle, students, cmd.weekStart));

    return { submission, records: await loadWeekRecords(q, circle.id, cmd.weekStart), duplicate: false };
  });
  deliverPushLater(db, pushes);
  return result;
}

async function insertRecords(q: Queryable, submissionId: number, cmd: WeekCommand) {
  const rs = cmd.records;
  await q.query(
    `insert into weekly_records (submission_id, student_id, week_start, absence_days, excuse_days,
        hifz_unit, hifz_from, hifz_to, review_unit, review_from, review_to, grade, note, regression_confirmed,
        hifz_from_ayah, hifz_to_ayah, review_from_ayah, review_to_ayah)
     select $1, u.student_id, $2, u.absence_days, u.excuse_days, u.hifz_unit, u.hifz_from, u.hifz_to,
            u.review_unit, u.review_from, u.review_to, u.grade, u.note, u.confirmed,
            u.hifz_from_ayah, u.hifz_to_ayah, u.review_from_ayah, u.review_to_ayah
       from unnest($3::int[], $4::smallint[], $5::smallint[], $6::text[], $7::smallint[], $8::smallint[],
                   $9::text[], $10::smallint[], $11::smallint[], $12::text[], $13::text[], $14::boolean[],
                   $15::smallint[], $16::smallint[], $17::smallint[], $18::smallint[])
         as u(student_id, absence_days, excuse_days, hifz_unit, hifz_from, hifz_to,
              review_unit, review_from, review_to, grade, note, confirmed,
              hifz_from_ayah, hifz_to_ayah, review_from_ayah, review_to_ayah)`,
    [
      submissionId, cmd.weekStart,
      rs.map((r) => r.studentId), rs.map((r) => r.absenceDays), rs.map((r) => r.excuseDays),
      rs.map((r) => r.hifz!.unit), rs.map((r) => r.hifz!.from), rs.map((r) => r.hifz!.to),
      rs.map((r) => r.review?.unit ?? null), rs.map((r) => r.review?.from ?? null), rs.map((r) => r.review?.to ?? null),
      rs.map((r) => r.grade), rs.map((r) => r.note || null), rs.map((r) => r.regressionConfirmed === true),
      rs.map((r) => r.hifz!.fromAyah ?? null), rs.map((r) => r.hifz!.toAyah ?? null), rs.map((r) => r.review?.fromAyah ?? null), rs.map((r) => r.review?.toAyah ?? null),
    ],
  );
}

async function checkDropouts(
  q: Queryable, circle: CircleRow,
  students: { id: number; full_name: string; guardian_phone: string | null; status: string }[],
  weekStart: string,
): Promise<Created[]> {
  const { dropout_weeks: threshold } = await loadSettings(q);
  // الأسابيع المرفوعة فقط (ج-8): آخر threshold+1 لكل طالب تكفي للحساب
  const rows = await q.query<{ student_id: number; week_start: string; meeting_days: number; absence_days: number; excuse_days: number }>(
    `select student_id, week_start, meeting_days, absence_days, excuse_days from (
        select r.student_id, r.week_start, s.meeting_days, r.absence_days, r.excuse_days,
               row_number() over (partition by r.student_id order by r.week_start desc) as n
          from weekly_records r join week_submissions s on s.id = r.submission_id
         where r.student_id = any($1::int[])) x
      where n <= $2`,
    [students.map((s) => s.id), threshold + 1],
  );
  const created: Created[] = [];
  let recipients: number[] | null = null;
  for (const st of students) {
    const weeks = rows.filter((r) => r.student_id === st.id)
      .map((r) => ({ weekStart: r.week_start, meetingDays: r.meeting_days, absenceDays: r.absence_days, excuseDays: r.excuse_days }));
    const latest = dropoutStreak(weeks);
    // الحالة تتبع آخر أسبوع مرفوع
    if (latest >= threshold && st.status === "regular") {
      await q.query("update students set status = 'dropout', updated_at = now() where id = $1", [st.id]);
    } else if (latest === 0 && st.status === "dropout") {
      await q.query("update students set status = 'regular', updated_at = now() where id = $1", [st.id]);
    }
    // التنبيه مرة واحدة: حين يبلغ التتابع المدة في هذا الأسبوع بالذات
    const upToThis = dropoutStreak(weeks.filter((w) => w.weekStart <= weekStart));
    if (weeks.some((w) => w.weekStart === weekStart) && shouldAlertDropout(upToThis, threshold)) {
      recipients ??= [...await supervisorIds(q, circle.branch_id), ...await managerIds(q)];
      created.push(...await notify(q, recipients, {
        kind: "dropout",
        title: `انقطاع: ${st.full_name}`,
        body: `غاب ${threshold} أسابيع متتالية دون عذر. حلقة ${circle.name}، فرع ${circle.branch_name}. ` +
          `جوال ولي الأمر: ${st.guardian_phone ?? "غير مسجل"}`,
        link: `#/circle/${circle.id}`,
        dedupeKey: `dropout:${st.id}:${weekStart}`,
      }));
    }
  }
  return created;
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
