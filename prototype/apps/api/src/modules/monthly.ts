// وحدة الشهر (monthly، ق-11): التقرير الشهري يُستنبط من الأسابيع المرفوعة، وتعتمده المديرة أو تعيده (R21).
// تملك جدول monthly_reports وحدها. قفل أسابيع الشهر وفتحها تطلبه من وحدة الأسبوع.
import {
  currentMonth, deriveMonthly, isMonthOver, liveWeeksOfMonth, message, monthLabel, monthlyConcerns, monthOfWeek, previousMonth,
  weekLabel, weeksOfMonth, type BulkApproval, type MonthlyDTO, type MonthlyListItem, type MonthlyStatus,
} from "@alshifa/domain";
import { one, type Db, type Queryable } from "../db/db";
import type { AuthUser } from "../auth/sessions";
import { ApiError, conflict, requireRole, str } from "../http";
import { circleInScope, loadSettings, type CircleRow } from "./organization";
import { EDIT_BUSY, lockCircle, lockWeeks, RECORD_COLS, toRecord, unlockWeeks, type RecordRow } from "./week-data";
import { deliverPushLater, notify, supervisorIds, type Created } from "./notify";

export async function isMonthApproved(q: Queryable, circleId: number, weekStart: string): Promise<boolean> {
  return Boolean(await one(
    q, "select 1 from monthly_reports where circle_id = $1 and month = $2 and status = 'approved'",
    [circleId, monthOfWeek(weekStart)]));
}

/** تصحيح شهر أعادته المديرة يعيد تقريره إلى انتظار اعتمادها (R21). */
export async function reopenIfReturned(q: Queryable, circleId: number, month: string): Promise<void> {
  await q.query(
    "update monthly_reports set status = 'draft', updated_at = now() where circle_id = $1 and month = $2 and status = 'returned'",
    [circleId, month]);
}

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
    await lockWeeks(q, circleId, weeks);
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
    await unlockWeeks(q, circleId, weeksOfMonth(month));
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
