// المنقطع (ق-09، R11): بعد كل رفع تُحسب الغيابات المتتالية دون عذر من الأسابيع المرفوعة،
// فتتبع حالة الطالب آخر أسبوع مرفوع، ويُنبَّه المشرف والإدارة مرة واحدة حين تبلغ المدة.
// الحالة نفسها تكتبها وحدة الطلاب.
import { dropoutStreak, shouldAlertDropout } from "@alshifa/domain";
import type { Queryable } from "../db/db";
import { loadSettings, type CircleRow } from "./organization";
import { setStatus } from "./students";
import { managerIds, notify, supervisorIds, type Created } from "./notify";

export async function checkDropouts(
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
      await setStatus(q, st.id, "dropout");
    } else if (latest === 0 && st.status === "dropout") {
      await setStatus(q, st.id, "regular");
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
