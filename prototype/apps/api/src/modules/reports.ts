// التقارير المستنبطة: لوحة الفروع (ق-08)، والشهري واعتماده (ق-11)، وتقرير الداعمين (ق-12).
// كلها تُحسب من الأسابيع المرفوعة؛ لا إدخال إضافي.
import {
  completedJuz, currentMonth, currentWeekStart, deriveMonthly, isLiveIn, isMonthOver, isSaturday, latestDueWeek, liveWeeksOfMonth,
  message, monthLabel,
  monthlyConcerns, monthOfWeek, previousMonth, todayAtCenter, weekLabel, weeksOfMonth,
  type BulkApproval, type DashboardDTO, type Direction, type MonthlyDTO, type MonthlyListItem, type MonthlyStatus,
  type SupportersFigures, type SupportersReportDTO, type Unit,
} from "@alshifa/domain";
import type { Db, Queryable } from "../db/db";
import { one } from "../db/db";
import type { AuthUser } from "../auth/sessions";
import { ApiError, badRequest, conflict, notFound, requireRole, str } from "../http";
import { circleInScope, loadSettings, type CircleRow } from "./organization";
import { lockCircle, RECORD_COLS, toRange, toRecord, type RecordRow } from "./week-data";
import { deliverPushLater, notify, supervisorIds, type Created } from "./notify";

// ═══ لوحة الفروع (ق-08) ═════════════════════════════════════════

export async function dashboard(q: Queryable, user: AuthUser, week?: string, now = new Date()): Promise<DashboardDTO> {
  const weekStart = week ?? latestDueWeek((await loadSettings(q)).upload_deadline, now);
  const s = user.branchIds;
  const { dropout_weeks: threshold } = await loadSettings(q);
  const [branches, circles, students, flagged, attendance, submitted, reminders] = await Promise.all([
    // R27: الفرع الذي لم يبدأ في ذلك الأسبوع لا يظهر، فلا يُعدّ «لم يرفع»
    q.query<{ id: number; name: string }>(
      `select id, name from branches where status = 'active' and live_from <= $2 and ($1::smallint[] is null or id = any($1))
        order by id`, [s, weekStart]),
    q.query<{ id: number; branch_id: number; name: string }>(
      `select id, branch_id, name from circles where status = 'active' and ($1::smallint[] is null or branch_id = any($1))
        order by branch_id, id`, [s]),
    q.query<{ branch_id: number; counted: number }>(
      `select c.branch_id, count(*) filter (where st.status in ('regular', 'dropout'))::int as counted
         from students st join circles c on c.id = st.circle_id
        where ($1::smallint[] is null or c.branch_id = any($1)) group by c.branch_id`, [s]),
    // المنقطعون في ذلك الأسبوع (R11): من لا كشف له بعده فحالته الآن هي حالته فيه،
    // ومن له كشف بعده يُحسب من آخر كشوفه حتى ذلك الأسبوع.
    q.query<{ branch_id: number; n: number }>(
      `select c.branch_id, count(*)::int as n
         from students st join circles c on c.id = st.circle_id
        where st.status in ('regular', 'dropout') and ($1::smallint[] is null or c.branch_id = any($1))
          and case when exists (select 1 from weekly_records r where r.student_id = st.id and r.week_start > $2)
                then (select count(*) = $3::int and bool_and(x.excuse_days = 0 and x.absence_days >= x.meeting_days)
                        from (select r.absence_days, r.excuse_days, s.meeting_days
                                from weekly_records r join week_submissions s on s.id = r.submission_id
                               where r.student_id = st.id and r.week_start <= $2
                               order by r.week_start desc limit $3::int) x)
                else st.status = 'dropout' end
        group by c.branch_id`, [s, weekStart, threshold]),
    q.query<{ branch_id: number; rate: number | null }>(
      `select c.branch_id,
              sum(greatest(0, s.meeting_days - r.absence_days - r.excuse_days))::float / nullif(sum(s.meeting_days), 0) as rate
         from week_submissions s join circles c on c.id = s.circle_id join weekly_records r on r.submission_id = s.id
        where s.week_start = $2 and ($1::smallint[] is null or c.branch_id = any($1)) group by c.branch_id`, [s, weekStart]),
    q.query<{ circle_id: number }>("select circle_id from week_submissions where week_start = $1", [weekStart]),
    q.query<{ branch: string; at: Date }>(
      `select split_part(dedupe_key, ':', 2) as branch, max(created_at) as at from notifications
        where kind = 'upload_reminder' and split_part(dedupe_key, ':', 3) = $1 group by 1`, [weekStart]),
  ]);
  const done = new Set(submitted.map((x) => x.circle_id));
  return {
    weekStart,
    generatedAt: now.toISOString(),
    branches: branches.map((b) => {
      const mine = circles.filter((c) => c.branch_id === b.id);
      const st = students.find((x) => x.branch_id === b.id);
      return {
        id: b.id, name: b.name,
        students: st?.counted ?? 0,
        circles: mine.length,
        attendanceRate: attendance.find((a) => a.branch_id === b.id)?.rate ?? null,
        flagged: flagged.find((x) => x.branch_id === b.id)?.n ?? 0,
        remindedAt: reminders.find((x) => Number(x.branch) === b.id)?.at.toISOString() ?? null,
        notUploaded: mine.filter((c) => !done.has(c.id)).map((c) => ({ circleId: c.id, name: c.name })),
      };
    }),
  };
}

/** المديرة تذكّر مشرف الفرع بكشوف لم تُرفع. مرة في اليوم على الأكثر. */
export async function remindBranch(db: Db, user: AuthUser, branchId: number, weekStart: string, now = new Date()): Promise<{ remindedAt: string }> {
  requireRole(user, "manager");
  if (!isSaturday(weekStart) || weekStart > currentWeekStart(now)) throw badRequest("الأسبوع غير صحيح.");
  const pushes: Created[] = [];
  await db.tx(async (q) => {
    const branch = await one<{ name: string; live_from: string | null }>(
      q, "select name, live_from from branches where id = $1 and status = 'active'", [branchId]);
    if (!branch) throw notFound("الفرع غير موجود.");
    if (!isLiveIn(branch.live_from, weekStart)) throw conflict("لم يكن هذا الفرع قد بدأ في النظام في ذلك الأسبوع.");
    const missing = await q.query<{ name: string }>(
      `select name from circles c where branch_id = $1 and status = 'active'
          and not exists (select 1 from week_submissions s where s.circle_id = c.id and s.week_start = $2)
          and not exists (select 1 from monthly_reports m where m.circle_id = c.id and m.month = $3 and m.status = 'approved') order by id`,
      [branchId, weekStart, monthOfWeek(weekStart)]);
    if (!missing.length) throw conflict("لم يبق في هذا الفرع كشف ينتظر الرفع.");
    const to = await supervisorIds(q, branchId);
    if (!to.length) throw conflict("لا يوجد حساب مشرف لهذا الفرع. يضيفه مسؤول النظام.");
    pushes.push(...await notify(q, to, {
      kind: "upload_reminder", title: `تذكير: كشوف ${weekLabel(weekStart)}`,
      body: `فرع ${branch.name}: لم يُرفع كشف ${missing.map((c) => c.name).join("، ")}.`,
      link: weekStart === currentWeekStart(now) ? "#/" : `#/at/${weekStart}`,
      dedupeKey: `remind:${branchId}:${weekStart}:${todayAtCenter(now)}`,
    }));
    if (!pushes.length) throw conflict("ذكّرتِ مشرف هذا الفرع اليوم.");
  });
  deliverPushLater(db, pushes);
  return { remindedAt: now.toISOString() };
}

// ═══ التقرير الشهري (ق-11) ══════════════════════════════════════

interface MonthlyRow {
  status: MonthlyStatus; snapshot: MonthlyDTO["report"] | null;
  manager_approved_at: Date | null; mgr_name: string | null;
  returned_at: Date | null; ret_name: string | null; return_note: string | null;
}

async function monthlyRow(q: Queryable, circleId: number, month: string): Promise<MonthlyRow | undefined> {
  return one<MonthlyRow>(
    q,
    `select m.status, m.snapshot, m.manager_approved_at, mu.display_name as mgr_name, m.returned_at, ru.display_name as ret_name, m.return_note
       from monthly_reports m
       left join users mu on mu.id = m.manager_approved_by
       left join users ru on ru.id = m.returned_by
      where m.circle_id = $1 and m.month = $2`,
    [circleId, month],
  );
}

/** يحسب التقرير من الأسابيع الآن (ADR-0010: يُجمَّد عند اعتماد المديرة فقط). */
export async function computeMonthly(q: Queryable, circle: CircleRow, month: string): Promise<MonthlyDTO["report"]> {
  // R27: أول شهر للفرع جزئي، يبدأ من أسبوع إطلاقه، فلا تُعدّ أسابيعه السابقة ناقصة
  const weeks = liveWeeksOfMonth(month, circle.live_from);
  const [records, submitted] = await Promise.all([
    q.query<RecordRow>(
      `select ${RECORD_COLS} from weekly_records r join week_submissions s on s.id = r.submission_id
        where s.circle_id = $1 and s.week_start = any($2::date[])`, [circle.id, weeks]),
    q.query<{ week_start: string }>(
      "select week_start from week_submissions where circle_id = $1 and week_start = any($2::date[])", [circle.id, weeks]),
  ]);
  // الطلاب: من في الحلقة الآن (عدا من غادر ولا سجل له)، ومن له سجل فيها هذا الشهر ثم نُقل
  const withRecords = [...new Set(records.map((r) => r.student_id))];
  const students = await q.query<{ id: number; full_name: string }>(
    `select id, full_name from students
      where (circle_id = $1 and status in ('regular', 'dropout')) or id = any($2::int[])
      order by (circle_id <> $1), notebook_order, id`,
    [circle.id, withRecords],
  );
  const report = deriveMonthly(month, students.map((s) => s.id), records.map(toRecord), submitted.map((s) => s.week_start), weeks);
  const names = new Map(students.map((s) => [s.id, s.full_name]));
  return { ...report, rows: report.rows.map((r) => ({ ...r, fullName: names.get(r.studentId) ?? "" })) };
}

const stamp = (by: string | null, at: Date | null) => (by && at ? { by, at: at.toISOString() } : null);

export async function getMonthly(q: Queryable, user: AuthUser, circleId: number, month: string, now = new Date()): Promise<MonthlyDTO> {
  const circle = await circleInScope(q, user, circleId);
  const m = await monthlyRow(q, circleId, month);
  const status = m?.status ?? "draft";
  const frozen = status === "approved" && !!m?.snapshot;
  return {
    circleId, circleName: circle.name, branchName: circle.branch_name, teacherName: circle.teacher_name, month,
    status,
    monthOver: isMonthOver(month, now),
    managerApproved: stamp(m?.mgr_name ?? null, m?.manager_approved_at ?? null),
    returned: status === "returned" && m?.returned_at
      ? { by: m.ret_name ?? "", at: m.returned_at.toISOString(), note: m.return_note ?? "" } : null,
    frozen,
    report: frozen ? m!.snapshot! : await computeMonthly(q, circle, month),
  };
}

/** كشف (باسم s) طُلب تعديله ولم يُردّ عليه، أو فُتح ولم يُرفع بعد. */
const EDIT_BUSY = `exists (select 1 from week_edit_requests e
  where e.submission_id = s.id and e.revision = s.revision
    and (e.status = 'pending' or (e.status = 'allowed' and s.locked_at is null)))`;

export async function listMonthly(q: Queryable, user: AuthUser, month: string, circleId: number | null = null): Promise<MonthlyListItem[]> {
  const weeks = weeksOfMonth(month);
  return q.query<MonthlyListItem>(
    `with rates as (
        select s.circle_id, to_char(s.week_start, 'YYYY-MM') as m,
               sum(greatest(0, s.meeting_days - r.absence_days - r.excuse_days))::float / nullif(sum(s.meeting_days), 0) as rate
          from week_submissions s join weekly_records r on r.submission_id = s.id
         where s.week_start = any($3::date[] || $4::date[]) and ($5::int is null or s.circle_id = $5) group by 1, 2)
     select c.id as "circleId", c.name as "circleName", b.id as "branchId", b.name as "branchName", $2::text as month,
            coalesce(m.status, 'draft') as status,
            -- R27: المطلوب أسابيع الشهر من أسبوع إطلاق الفرع، وما رُفع لا يسبقه أبداً
            ((select count(*) from unnest($3::date[]) w where w >= b.live_from)
              - (select count(*) from week_submissions s where s.circle_id = c.id and s.week_start = any($3::date[])))::int
              as "missingWeeks",
            (select count(*) from unnest($3::date[]) w where w >= b.live_from)::int as "weeks",
            exists (select 1 from week_submissions s where s.circle_id = c.id and s.week_start = any($3::date[]) and ${EDIT_BUSY}) as "editOpen",
            (select rate from rates where circle_id = c.id and rates.m = $2) as "attendanceRate",
            (select rate from rates where circle_id = c.id and rates.m <> $2) as "previousRate"
       from circles c join branches b on b.id = c.branch_id
       left join monthly_reports m on m.circle_id = c.id and m.month = $2
      where c.status = 'active' and ($1::smallint[] is null or c.branch_id = any($1)) and ($5::int is null or c.id = $5)
        and exists (select 1 from unnest($3::date[]) w where w >= b.live_from)
      order by b.id, c.id`,
    [user.branchIds, month, weeks, weeksOfMonth(previousMonth(month)), circleId],
  );
}

/** الأشهر التي انتهت وفيها تقارير تنتظر اعتماد المديرة، الأقدم أولاً: شهر أُعيد ثم صُحّح لا يُنسى. */
export async function waitingMonths(q: Queryable, user: AuthUser, now = new Date()): Promise<{ month: string; count: number }[]> {
  requireRole(user, "manager");
  return q.query<{ month: string; count: number }>(
    `select x.month, count(*)::int as count
       from (select distinct s.circle_id, to_char(s.week_start, 'YYYY-MM') as month from week_submissions s) x
       join circles c on c.id = x.circle_id and c.status = 'active'
       left join monthly_reports m on m.circle_id = x.circle_id and m.month = x.month
      where x.month < $1 and coalesce(m.status, 'draft') = 'draft' group by x.month order by x.month`, [currentMonth(now)]);
}

/** R21: التقرير يُستخرج تلقائياً من الكشوف التي اعتمدها المشرف برفعها، وتعتمده المديرة مباشرة. */
export async function approveMonthly(db: Db, user: AuthUser, circleId: number, month: string, now = new Date()): Promise<MonthlyDTO> {
  const pushes: Created[] = [];
  await approveOne(db, user, circleId, month, now, {
    after: async (q, circle) => {
      pushes.push(...await notify(q, await supervisorIds(q, circle.branch_id), {
        kind: "monthly_approved", title: `اعتُمد تقرير ${monthLabel(month)}`,
        body: `${circle.name}، فرع ${circle.branch_name}.`, link: `#/month/${circleId}/${month}`,
        dedupeKey: `monthly-ok:${circleId}:${month}`,
      }));
    },
  });
  deliverPushLater(db, pushes);
  return getMonthly(db, user, circleId, month, now);
}

/**
 * اعتماد التقارير السليمة دفعة واحدة. كل تقرير في معاملته: انقطاع الاتصال لا يضيّع ما اعتُمد.
 * ويُفحص كل تقرير من جديد، فما تغيّر منذ عُرض على المديرة لا يُعتمد دون نظرها.
 */
export async function approveSound(db: Db, user: AuthUser, month: string, circleIds: number[], now = new Date()): Promise<BulkApproval> {
  requireRole(user, "manager");
  const out: BulkApproval = { approved: [], skipped: [] };
  const byBranch = new Map<number, CircleRow[]>();
  for (const circleId of new Set(circleIds)) {
    try {
      const circle = await approveOne(db, user, circleId, month, now, {
        before: async (q) => {
          const [item] = await listMonthly(q, user, month, circleId);
          if (!item || item.status !== "draft" || monthlyConcerns(item, (await loadSettings(q)).drop_alert / 100).length) throw conflict("تغيّر هذا التقرير، ويحتاج نظرك قبل اعتماده.");
        },
      });
      out.approved.push(circleId);
      byBranch.set(circle.branch_id, [...(byBranch.get(circle.branch_id) ?? []), circle]);
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      out.skipped.push({ circleId, message: e.message });
    }
  }
  // إشعار واحد لكل فرع، لا إشعار لكل حلقة
  const pushes: Created[] = [];
  for (const [branchId, circles] of byBranch) {
    pushes.push(...await notify(db, await supervisorIds(db, branchId), {
      kind: "monthly_approved", title: `اعتُمدت تقارير ${monthLabel(month)}`,
      body: `فرع ${circles[0]!.branch_name}: ${circles.map((c) => c.name).join("، ")}.`, link: `#/monthly/${month}`,
      dedupeKey: `monthly-ok:${circles.map((c) => c.id).join("+")}:${month}`,
    }));
  }
  deliverPushLater(db, pushes);
  return out;
}

async function approveOne(
  db: Db, user: AuthUser, circleId: number, month: string, now: Date,
  hooks: { before?: (q: Queryable) => Promise<void>; after?: (q: Queryable, circle: CircleRow) => Promise<void> },
): Promise<CircleRow> {
  requireRole(user, "manager");
  if (!isMonthOver(month, now)) throw conflict(`لا يُعتمد تقرير ${monthLabel(month)} قبل انتهاء الشهر.`);
  return db.tx(async (q) => {
    const circle = await circleInScope(q, user, circleId);
    await lockCircle(q, circleId);
    const weeks = liveWeeksOfMonth(month, circle.live_from);
    const cur = await one<{ status: MonthlyStatus }>(
      q, "select status from monthly_reports where circle_id = $1 and month = $2", [circleId, month]);
    if (cur?.status === "approved") throw conflict("اعتمدتِ هذا التقرير من قبل.");
    const subs = await q.query<{ week_start: string; busy: boolean }>(
      `select s.week_start, ${EDIT_BUSY} as busy
         from week_submissions s where s.circle_id = $1 and s.week_start = any($2::date[]) order by s.week_start`, [circleId, weeks]);
    if (!subs.length) throw conflict(message("MONTH_NO_WEEKS", { month: monthLabel(month) }));
    const busy = subs.filter((s) => s.busy);
    if (busy.length) {
      throw conflict(message("MONTH_EDIT_OPEN", { month: monthLabel(month), weeks: busy.map((s) => weekLabel(s.week_start)).join("، ") }));
    }
    await hooks.before?.(q);
    await q.query(
      `insert into monthly_reports (circle_id, month, status, manager_approved_by, manager_approved_at, snapshot)
       values ($1, $2, 'approved', $3, now(), $4)
       on conflict (circle_id, month) do update set status = 'approved', manager_approved_by = $3, manager_approved_at = now(),
          snapshot = $4, return_note = null, updated_at = now()`,
      [circleId, month, user.id, JSON.stringify(await computeMonthly(q, circle, month))]);
    // كشوف شهر أُعيد ثم اعتُمد قد يبقى بعضها مفتوحاً
    await q.query(
      "update week_submissions set locked_at = now() where circle_id = $1 and week_start = any($2::date[]) and locked_at is null",
      [circleId, weeks]);
    await q.query(
      "insert into audit_log (user_id, action, entity, entity_id) values ($1, 'monthly_manager_approve', 'monthly_report', $2)",
      [user.id, `${circleId}:${month}`]);
    await hooks.after?.(q, circle);
    return circle;
  });
}

/** المديرة تعيد التقرير بملاحظة محددة (§6)، فتُفتح أسابيعه للمشرف (ج-5). */
export async function returnMonthly(
  db: Db, user: AuthUser, circleId: number, month: string, noteIn: unknown, now = new Date(),
): Promise<MonthlyDTO> {
  requireRole(user, "manager");
  if (!isMonthOver(month, now)) throw conflict(`لا يُعاد تقرير ${monthLabel(month)} قبل انتهاء الشهر.`);
  const note = str(noteIn, "ملاحظة الإرجاع", 500);
  const pushes: Created[] = [];
  await db.tx(async (q) => {
    const circle = await circleInScope(q, user, circleId);
    await lockCircle(q, circleId);
    const cur = await one<{ status: MonthlyStatus }>(
      q, "select status from monthly_reports where circle_id = $1 and month = $2", [circleId, month]);
    if (cur?.status === "returned") throw conflict("أُعيد هذا التقرير إلى المشرف من قبل.");
    await q.query(
      `insert into monthly_reports (circle_id, month, status, returned_by, returned_at, return_note)
       values ($1, $2, 'returned', $3, now(), $4)
       on conflict (circle_id, month) do update set status = 'returned', returned_by = $3, returned_at = now(), return_note = $4,
          snapshot = null, manager_approved_by = null, manager_approved_at = null, updated_at = now()`,
      [circleId, month, user.id, note],
    );
    await q.query(
      "update week_submissions set locked_at = null where circle_id = $1 and week_start = any($2::date[])",
      [circleId, weeksOfMonth(month)],
    );
    pushes.push(...await notify(q, await supervisorIds(q, circle.branch_id), {
      kind: "monthly_returned", title: `أُعيد تقرير ${monthLabel(month)}`,
      body: `${circle.name}: ${note}`, link: `#/month/${circleId}/${month}`,
      dedupeKey: `monthly-ret:${circleId}:${month}:${Date.now()}`,
    }));
    await q.query(
      `insert into audit_log (user_id, action, entity, entity_id, details) values ($1, 'monthly_return', 'monthly_report', $2, $3)`,
      [user.id, `${circleId}:${month}`, JSON.stringify({ note })],
    );
  });
  deliverPushLater(db, pushes);
  return getMonthly(db, user, circleId, month, now);
}

// ═══ تقرير الداعمين (ق-12) ═════════════════════════════════════
// أرقام مجمّعة فقط (أ-9): الاستعلامات لا تُرجع إلى هنا اسماً، والناتج لا يحمل رقم طالب.

export async function supportersReport(
  q: Queryable, user: AuthUser, from: string, to: string, branchIds: number[], now = new Date(),
): Promise<SupportersReportDTO> {
  requireRole(user, "manager");
  if (from > to) throw badRequest("بداية الفترة بعد نهايتها.");
  const firstWeek = weeksOfMonth(from)[0]!;
  const lastWeek = weeksOfMonth(to).at(-1)!;
  // R27: الفرع الذي لم يبدأ قبل نهاية الفترة لا يدخل التقرير
  const branches = await q.query<{ id: number; name: string }>(
    "select id, name from branches where id = any($1::smallint[]) and live_from <= $2 order by id", [branchIds, lastWeek]);
  if (!branches.length) throw badRequest("اختر فرعاً واحداً على الأقل.");
  const ids = branches.map((b) => b.id);

  const [students, circles, attendance, positions] = await Promise.all([
    q.query<{ id: number; branch_id: number; status: string; direction: Direction; finished: boolean; bu: Unit | null; bf: number | null; bt: number | null }>(
      `select st.id, c.branch_id, st.status, st.memorization_direction as direction,
              coalesce(st.status = 'khatim' and to_char(st.status_since, 'YYYY-MM') between $2 and $3, false) as finished,
              st.initial_hifz_unit as bu, st.initial_hifz_from as bf, st.initial_hifz_to as bt
         from students st join circles c on c.id = st.circle_id where c.branch_id = any($1::smallint[])`, [ids, from, to]),
    q.query<{ branch_id: number; n: number }>(
      `select branch_id, count(*)::int as n from circles where status = 'active' and branch_id = any($1::smallint[])
        group by branch_id`, [ids]),
    q.query<{ branch_id: number; attended: number; total: number }>(
      `select c.branch_id, sum(greatest(0, s.meeting_days - r.absence_days - r.excuse_days))::int as attended,
              sum(s.meeting_days)::int as total
         from week_submissions s join circles c on c.id = s.circle_id join weekly_records r on r.submission_id = s.id
        where c.branch_id = any($1::smallint[]) and s.week_start between $2 and $3 group by c.branch_id`,
      [ids, firstWeek, lastWeek]),
    // موضع كل طالب قبل الفترة، وفي أول كشف فيها، وفي آخر كشف
    q.query<{ student_id: number; phase: "before" | "first" | "last"; unit: Unit; from: number; to: number; fa: number | null; ta: number | null }>(
      `with r as (
          select r.student_id, r.week_start, r.hifz_unit as unit, r.hifz_from as "from", r.hifz_to as "to",
                 r.hifz_from_ayah as fa, r.hifz_to_ayah as ta
            from weekly_records r join students st on st.id = r.student_id join circles c on c.id = st.circle_id
           where c.branch_id = any($1::smallint[]) and r.week_start <= $3)
       (select distinct on (student_id) 'before' as phase, r.* from r where week_start < $2 order by student_id, week_start desc)
       union all
       (select distinct on (student_id) 'first' as phase, r.* from r where week_start >= $2 order by student_id, week_start)
       union all
       (select distinct on (student_id) 'last' as phase, r.* from r where week_start >= $2 order by student_id, week_start desc)`,
      [ids, firstWeek, lastWeek]),
  ]);
  const at = new Map(positions.map((p) => [`${p.student_id}:${p.phase}`, toRange(p.unit, p.from, p.to, p.fa, p.ta)!]));

  const figures = (branchSet: Set<number>): SupportersFigures => {
    const mine = students.filter((s) => branchSet.has(s.branch_id));
    const counted = mine.filter((s) => s.status === "regular" || s.status === "dropout");
    const att = attendance.filter((a) => branchSet.has(a.branch_id));
    const attended = att.reduce((n, a) => n + a.attended, 0);
    const total = att.reduce((n, a) => n + a.total, 0);
    let juzSum = 0, juzN = 0, gained = 0;
    for (const s of mine) {
      const last = at.get(`${s.id}:last`);
      if (!last) continue;
      const reached = completedJuz(last, s.direction);
      if (counted.includes(s)) { juzSum += reached; juzN++; }
      // ما أُكمل في الفترة: من موضعه قبلها، أو من كشفه الأول، وإلا فمن أول أسبوع له فيها. ويشمل من ختم أو غادر بعده.
      const start = at.get(`${s.id}:before`) ?? toRange(s.bu, s.bf, s.bt) ?? at.get(`${s.id}:first`)!;
      gained += Math.max(0, reached - completedJuz(start, s.direction));
    }
    return {
      students: counted.length,
      circles: circles.filter((c) => branchSet.has(c.branch_id)).reduce((n, c) => n + c.n, 0),
      attendanceRate: total ? attended / total : null,
      avgCompletedJuz: juzN ? Math.round((juzSum / juzN) * 10) / 10 : null,
      juzGained: gained,
      khatim: mine.filter((s) => s.finished).length,
    };
  };

  return {
    from, to,
    branches: branches.map((b) => b.name),
    generatedAt: now.toISOString(),
    totals: figures(new Set(ids)),
    perBranch: branches.map((b) => ({ branch: b.name, ...figures(new Set([b.id])) })),
  };
}

