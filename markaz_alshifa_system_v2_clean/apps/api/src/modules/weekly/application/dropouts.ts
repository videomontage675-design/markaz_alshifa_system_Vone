// المنقطع (ق-09، R11): بعد كل رفع تُحسب الغيابات المتتالية دون عذر من الأسابيع المرفوعة،
// فتتبع حالة الطالب آخر أسبوع مرفوع، ويُعلَن الحدث مرة واحدة حين تبلغ المدة (والإشعار قرار وحدة الإشعارات).
// الحالة نفسها تكتبها وحدة الطلاب.
import { dropoutStreak, shouldAlertDropout } from "@alshifa/domain";
import type { Queryable } from "../../../shared/db/db";
import { loadSettings, type CircleRow } from "../../organization/index";
import { setStatus } from "../../students/index";
import type { Publish } from "../../../shared/events";

export async function checkDropouts(
  q: Queryable, publish: Publish, circle: CircleRow,
  students: { id: number; full_name: string; guardian_phone: string | null; status: string }[],
  weekStart: string,
): Promise<void> {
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
      await publish({
        type: "StudentReachedDropout", studentId: st.id, studentName: st.full_name, guardianPhone: st.guardian_phone,
        weekStart, weeks: threshold,
        circleId: circle.id, circleName: circle.name, branchId: circle.branch_id, branchName: circle.branch_name,
      });
    }
  }
}
