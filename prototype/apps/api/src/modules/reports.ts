// التقارير المستنبطة: لوحة الفروع (ق-08)، والشهري واعتماده (ق-11)، وتقرير الداعمين (ق-12).
// كلها تُحسب من الأسابيع المرفوعة؛ لا إدخال إضافي.
import {
  completedJuz, deriveMonthly, isMonthOver, latestDueWeek, monthLabel, weeksOfMonth,
  type DashboardDTO, type Direction, type MonthlyDTO, type MonthlyListItem, type MonthlyStatus,
  type SupportersFigures, type SupportersReportDTO,
} from "@alshifa/domain";
import type { Db, Queryable } from "../db/db";
import { one } from "../db/db";
import type { AuthUser } from "../auth/sessions";
import { badRequest, conflict, forbidden, requireRole, str } from "../http";
import { circleInScope, loadSettings, RECORD_COLS, toRecord, type CircleRow, type RecordRow } from "./common";
import { deliverPushLater, managerIds, notify, supervisorIds, type Created } from "./notify";

// ═══ لوحة الفروع (ق-08) ═════════════════════════════════════════

export async function dashboard(q: Queryable, user: AuthUser, week?: string, now = new Date()): Promise<DashboardDTO> {
  const weekStart = week ?? latestDueWeek((await loadSettings(q)).upload_deadline, now);
  const s = user.branchIds;
  const [branches, circles, students, attendance, submitted] = await Promise.all([
    q.query<{ id: number; name: string }>(
      `select id, name from branches where status = 'active' and ($1::smallint[] is null or id = any($1)) order by id`, [s]),
    q.query<{ id: number; branch_id: number; name: string }>(
      `select id, branch_id, name from circles where status = 'active' and ($1::smallint[] is null or branch_id = any($1))
        order by branch_id, id`, [s]),
    q.query<{ branch_id: number; counted: number; flagged: number }>(
      `select c.branch_id,
              count(*) filter (where st.status in ('regular', 'dropout'))::int as counted,
              count(*) filter (where st.status = 'dropout')::int as flagged
         from students st join circles c on c.id = st.circle_id
        where ($1::smallint[] is null or c.branch_id = any($1)) group by c.branch_id`, [s]),
    q.query<{ branch_id: number; rate: number | null }>(
      `select c.branch_id,
              sum(greatest(0, s.meeting_days - r.absence_days - r.excuse_days))::float / nullif(sum(s.meeting_days), 0) as rate
         from week_submissions s join circles c on c.id = s.circle_id join weekly_records r on r.submission_id = s.id
        where s.week_start = $2 and ($1::smallint[] is null or c.branch_id = any($1)) group by c.branch_id`, [s, weekStart]),
    q.query<{ circle_id: number }>("select circle_id from week_submissions where week_start = $1", [weekStart]),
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
        flagged: st?.flagged ?? 0,
        notUploaded: mine.filter((c) => !done.has(c.id)).map((c) => ({ circleId: c.id, name: c.name })),
      };
    }),
  };
}

// ═══ التقرير الشهري (ق-11) ══════════════════════════════════════

interface MonthlyRow {
  status: MonthlyStatus; snapshot: MonthlyDTO["report"] | null;
  supervisor_approved_at: Date | null; sup_name: string | null;
  manager_approved_at: Date | null; mgr_name: string | null;
  returned_at: Date | null; ret_name: string | null; return_note: string | null;
}

async function monthlyRow(q: Queryable, circleId: number, month: string): Promise<MonthlyRow | undefined> {
  return one<MonthlyRow>(
    q,
    `select m.status, m.snapshot, m.supervisor_approved_at, su.display_name as sup_name,
            m.manager_approved_at, mu.display_name as mgr_name, m.returned_at, ru.display_name as ret_name, m.return_note
       from monthly_reports m
       left join users su on su.id = m.supervisor_approved_by
       left join users mu on mu.id = m.manager_approved_by
       left join users ru on ru.id = m.returned_by
      where m.circle_id = $1 and m.month = $2`,
    [circleId, month],
  );
}

/** يحسب التقرير من الأسابيع الآن (ADR-0010: يُجمَّد عند اعتماد المديرة فقط). */
export async function computeMonthly(q: Queryable, circle: CircleRow, month: string): Promise<MonthlyDTO["report"]> {
  const weeks = weeksOfMonth(month);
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
  const report = deriveMonthly(month, students.map((s) => s.id), records.map(toRecord), submitted.map((s) => s.week_start));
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
    supervisorApproved: status === "draft" ? null : stamp(m?.sup_name ?? null, m?.supervisor_approved_at ?? null),
    managerApproved: stamp(m?.mgr_name ?? null, m?.manager_approved_at ?? null),
    returned: status === "returned" && m?.returned_at
      ? { by: m.ret_name ?? "", at: m.returned_at.toISOString(), note: m.return_note ?? "" } : null,
    frozen,
    report: frozen ? m!.snapshot! : await computeMonthly(q, circle, month),
  };
}

export async function listMonthly(q: Queryable, user: AuthUser, month: string): Promise<MonthlyListItem[]> {
  const weeks = weeksOfMonth(month);
  return q.query<MonthlyListItem>(
    `select c.id as "circleId", c.name as "circleName", b.id as "branchId", b.name as "branchName", $2 as month,
            coalesce(m.status, 'draft') as status,
            ($3::int - (select count(*) from week_submissions s where s.circle_id = c.id and s.week_start = any($4::date[])))::int
              as "missingWeeks"
       from circles c join branches b on b.id = c.branch_id
       left join monthly_reports m on m.circle_id = c.id and m.month = $2
      where c.status = 'active' and ($1::smallint[] is null or c.branch_id = any($1))
      order by b.id, c.id`,
    [user.branchIds, month, weeks.length, weeks],
  );
}

/** المشرف يعتمد ثم المديرة تعتمد (§3). مسؤول النظام لا يعتمد التقارير. */
export async function approveMonthly(db: Db, user: AuthUser, circleId: number, month: string, now = new Date()): Promise<MonthlyDTO> {
  if (user.role === "admin") throw forbidden();
  if (!isMonthOver(month, now)) throw conflict(`لا يُعتمد تقرير ${monthLabel(month)} قبل انتهاء الشهر.`);
  const pushes: Created[] = [];
  await db.tx(async (q) => {
    const circle = await circleInScope(q, user, circleId);
    const cur = (await one<{ status: MonthlyStatus }>(
      q, "select status from monthly_reports where circle_id = $1 and month = $2 for update", [circleId, month],
    ))?.status ?? "draft";
    const link = `#/month/${circleId}/${month}`;
    if (user.role === "supervisor") {
      if (cur !== "draft" && cur !== "returned") throw conflict("اعتمدتَ هذا التقرير من قبل.");
      await q.query(
        `insert into monthly_reports (circle_id, month, status, supervisor_approved_by, supervisor_approved_at)
         values ($1, $2, 'supervisor_approved', $3, now())
         on conflict (circle_id, month) do update set status = 'supervisor_approved',
            supervisor_approved_by = $3, supervisor_approved_at = now(), updated_at = now()`,
        [circleId, month, user.id],
      );
      pushes.push(...await notify(q, await managerIds(q), {
        kind: "monthly_submitted", title: `تقرير ${monthLabel(month)} بانتظار اعتمادك`,
        body: `${circle.name}، فرع ${circle.branch_name}. اعتمده المشرف.`, link,
        dedupeKey: `monthly-sub:${circleId}:${month}:${Date.now()}`,
      }));
    } else {
      if (cur !== "supervisor_approved") throw conflict("يعتمد المشرف التقرير أولاً، ثم تعتمده المديرة.");
      const snapshot = await computeMonthly(q, circle, month);
      await q.query(
        `update monthly_reports set status = 'approved', manager_approved_by = $3, manager_approved_at = now(),
                snapshot = $4, return_note = null, updated_at = now() where circle_id = $1 and month = $2`,
        [circleId, month, user.id, JSON.stringify(snapshot)],
      );
      // R16: تُقفل أسابيع الشهر
      await q.query(
        "update week_submissions set locked_at = now() where circle_id = $1 and week_start = any($2::date[])",
        [circleId, weeksOfMonth(month)],
      );
      pushes.push(...await notify(q, await supervisorIds(q, circle.branch_id), {
        kind: "monthly_approved", title: `اعتُمد تقرير ${monthLabel(month)}`,
        body: `${circle.name}، فرع ${circle.branch_name}. أُقفلت أسابيع الشهر.`, link,
        dedupeKey: `monthly-ok:${circleId}:${month}`,
      }));
    }
    await q.query(
      `insert into audit_log (user_id, action, entity, entity_id) values ($1, $2, 'monthly_report', $3)`,
      [user.id, user.role === "supervisor" ? "monthly_supervisor_approve" : "monthly_manager_approve", `${circleId}:${month}`],
    );
  });
  deliverPushLater(db, pushes);
  return getMonthly(db, user, circleId, month, now);
}

/** المديرة تعيد التقرير بملاحظة محددة (§6)، فتُفتح أسابيعه للمشرف (ج-5). */
export async function returnMonthly(db: Db, user: AuthUser, circleId: number, month: string, noteIn: unknown): Promise<MonthlyDTO> {
  requireRole(user, "manager");
  const note = str(noteIn, "ملاحظة الإرجاع", 500);
  const pushes: Created[] = [];
  await db.tx(async (q) => {
    const circle = await circleInScope(q, user, circleId);
    const cur = (await one<{ status: MonthlyStatus }>(
      q, "select status from monthly_reports where circle_id = $1 and month = $2 for update", [circleId, month],
    ))?.status;
    if (cur !== "supervisor_approved" && cur !== "approved") throw conflict("لا يُعاد إلا تقرير اعتمده المشرف.");
    await q.query(
      `update monthly_reports set status = 'returned', returned_by = $3, returned_at = now(), return_note = $4,
              snapshot = null, manager_approved_by = null, manager_approved_at = null, updated_at = now()
        where circle_id = $1 and month = $2`,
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
  return getMonthly(db, user, circleId, month);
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
  const branches = await q.query<{ id: number; name: string }>(
    "select id, name from branches where id = any($1::smallint[]) order by id", [branchIds]);
  if (!branches.length) throw badRequest("اختر فرعاً واحداً على الأقل.");
  const ids = branches.map((b) => b.id);

  const [students, circles, attendance, positions] = await Promise.all([
    q.query<{ id: number; branch_id: number; status: string; direction: Direction }>(
      `select st.id, c.branch_id, st.status, st.memorization_direction as direction
         from students st join circles c on c.id = st.circle_id where c.branch_id = any($1::smallint[])`, [ids]),
    q.query<{ branch_id: number; n: number }>(
      `select branch_id, count(*)::int as n from circles where status = 'active' and branch_id = any($1::smallint[])
        group by branch_id`, [ids]),
    q.query<{ branch_id: number; attended: number; total: number }>(
      `select c.branch_id, sum(greatest(0, s.meeting_days - r.absence_days - r.excuse_days))::int as attended,
              sum(s.meeting_days)::int as total
         from week_submissions s join circles c on c.id = s.circle_id join weekly_records r on r.submission_id = s.id
        where c.branch_id = any($1::smallint[]) and s.week_start between $2 and $3 group by c.branch_id`,
      [ids, firstWeek, lastWeek]),
    // موضع كل طالب آخر الفترة وقبلها (لحساب الأجزاء المكتسبة)
    q.query<{ student_id: number; phase: "end" | "start"; hifz_unit: "surah" | "juz"; hifz_from: number; hifz_to: number }>(
      `select distinct on (r.student_id, phase) r.student_id, phase, r.hifz_unit, r.hifz_from, r.hifz_to
         from (select r.*, case when r.week_start < $2 then 'start' else 'end' end as phase
                 from weekly_records r join students st on st.id = r.student_id join circles c on c.id = st.circle_id
                where c.branch_id = any($1::smallint[]) and r.week_start <= $3) r
        order by r.student_id, phase, r.week_start desc`,
      [ids, firstWeek, lastWeek]),
  ]);

  const figures = (branchSet: Set<number>): SupportersFigures => {
    const mine = students.filter((s) => branchSet.has(s.branch_id));
    const counted = mine.filter((s) => s.status === "regular" || s.status === "dropout");
    const att = attendance.filter((a) => branchSet.has(a.branch_id));
    const attended = att.reduce((n, a) => n + a.attended, 0);
    const total = att.reduce((n, a) => n + a.total, 0);
    let juzSum = 0, juzN = 0, gained = 0;
    for (const s of counted) {
      const end = positions.find((p) => p.student_id === s.id && p.phase === "end");
      const start = positions.find((p) => p.student_id === s.id && p.phase === "start");
      if (!end) continue;
      const e = completedJuz({ unit: end.hifz_unit, from: end.hifz_from, to: end.hifz_to }, s.direction);
      juzSum += e; juzN++;
      if (start) gained += Math.max(0, e - completedJuz({ unit: start.hifz_unit, from: start.hifz_from, to: start.hifz_to }, s.direction));
    }
    return {
      students: counted.length,
      circles: circles.filter((c) => branchSet.has(c.branch_id)).reduce((n, c) => n + c.n, 0),
      attendanceRate: total ? attended / total : null,
      avgCompletedJuz: juzN ? Math.round((juzSum / juzN) * 10) / 10 : null,
      juzGained: gained,
      khatim: mine.filter((s) => s.status === "khatim").length,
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

