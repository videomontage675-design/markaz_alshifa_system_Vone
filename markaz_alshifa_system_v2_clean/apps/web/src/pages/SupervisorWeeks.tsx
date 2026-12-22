// «أسابيع سابقة» عند المشرف بالتصميم المعتمد: صفوف بحلقة تقدّم لكل أسبوع.
import { useState } from "react";
import { addWeeks, attendanceRate, currentWeekStart, type CircleDTO } from "@alshifa/domain";
import { useSync } from "../lib/sync";
import { liveCircles } from "../lib/live";
import { sheetState } from "../lib/tasks";
import { arCount } from "../lib/insights";
import { daySpan, pct } from "../lib/format";
import { href } from "../lib/router";
import { PageHead } from "../components/ui";
import { NavIcon } from "../components/Icon";
import { Ring } from "../components/Ring";
import { CIRCLES, isOpen } from "./Supervisor";

/** بيانات الجهاز تحمل ما رُفع في آخر 12 أسبوعاً. */
const WEEKS_KNOWN = 12;
const FIRST = 4;

export function PastWeeks() {
  const { data, outbox } = useSync();
  const [more, setMore] = useState(false);
  if (!data) return null;
  // لا نعرض أسابيع قبل بدء العمل بالنظام، ولا أسبوعاً لم يكن فيه فرع من فروعه قد بدأ (R27)
  const first = data.submissions.reduce((a, s) => (s.weekStart < a ? s.weekStart : a), addWeeks(currentWeekStart(), -4));
  const weeks = Array.from({ length: WEEKS_KNOWN }, (_, i) => addWeeks(currentWeekStart(), -i - 1)).filter((w) => w >= first && liveCircles(data, w).length > 0);
  const rate = (w: string, live: CircleDTO[]) => {
    const days = new Map(data.students.flatMap((s) => { const c = live.find((x) => x.id === s.circleId); return c ? [[s.id, c.meetingDays] as const] : []; }));
    return attendanceRate(data.records.filter((r) => r.weekStart === w && days.has(r.studentId)).map((r) => ({ meetingDays: days.get(r.studentId)!, absenceDays: r.absenceDays, excuseDays: r.excuseDays })));
  };
  return (
    <div className="narrow">
      <PageHead back={href("sheets")} title="أسابيع سابقة" />
      <ul className="decide-rows">
        {(more ? weeks : weeks.slice(0, FIRST)).map((w) => {
          const live = liveCircles(data, w);
          const state = (c: CircleDTO) => sheetState(data, outbox, c.id, w);
          const left = live.filter((c) => isOpen(state(c))).length;
          const asked = live.filter((c) => state(c) === "asked");
          const r = rate(w, live);
          return (
            <li key={w}>
              <a className="decide-row" href={href(`at/${w}`)}>
                {asked.length > 0
                  ? <span className="decide-icon" data-tone="warn"><NavIcon name="pen" /></span>
                  : <Ring done={live.length - left} of={live.length} />}
                <span className="decide-text"><b>{daySpan(w, data.settings.study_last_day)}</b>
                  <small>{asked.length > 0 ? `طلبتَ تعديل ${asked.map((c) => c.name).join(" · ")} · بانتظار المديرة`
                    : left ? `بقي ${arCount(left, CIRCLES)}` : r !== null ? `الحضور \u2066${pct(r)}\u2069` : ""}</small></span>
                {asked.length > 0 ? <span className="badge" data-tone="warn">معلّق</span> : <NavIcon name="chev" />}
              </a>
            </li>
          );
        })}
        {!more && weeks.length > FIRST && <li><button type="button" className="decide-row row-more" onClick={() => setMore(true)}>أسابيع أقدم</button></li>}
      </ul>
    </div>
  );
}
