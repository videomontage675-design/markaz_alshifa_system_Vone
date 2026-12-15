// متابعة الرفع (ق-08): لوحة الفروع لأسبوع، وتذكير مشرف فرع بما لم يُرفع.
// تقرأ الكشوف ولا تكتب جدولاً؛ التذكير يمر بوحدة الإشعارات.
import {
  currentWeekStart, isLiveIn, isSaturday, latestDueWeek, monthOfWeek, todayAtCenter, weekLabel, type DashboardDTO,
} from "@alshifa/domain";
import type { Db, Queryable } from "../db/db";
import { one } from "../db/db";
import type { AuthUser } from "../auth/sessions";
import { badRequest, conflict, notFound, requireRole } from "../http";
import { loadSettings } from "./organization";
import { deliverPushLater, notify, supervisorIds, type Created } from "./notify";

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
