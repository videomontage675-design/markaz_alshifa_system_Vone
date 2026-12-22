// «التقارير» عند المشرف بالتصميم المعتمد: كشوف الأسبوع المرفوعة، وما لم يُرفع، ثم أنواع التقارير الأخرى.
import { addWeeks, currentWeekStart, weekLabel } from "@alshifa/domain";
import { useSync } from "../lib/sync";
import { liveCircles } from "../lib/live";
import { branchOf, sheetState } from "../lib/tasks";
import { go, href } from "../lib/router";
import { pct } from "../lib/format";
import { NavIcon, type IconName } from "../components/Icon";
import { Empty, PageHead } from "../components/ui";
import { WeekPicker } from "./Home";

/** بيانات الجهاز تحمل ما رُفع في آخر 12 أسبوعاً. */
const WEEKS_KNOWN = 12;

const OTHER: [path: string, label: string, icon: IconName][] = [
  ["monthly", "تقارير الشهر", "calendar"], ["period", "تقرير فترة", "chart"], ["weeks", "أسابيع سابقة", "clock"], ["pick/excel", "ملفات Excel", "table"],
];

export function Sheets({ week: w }: { week?: string }) {
  const { data, outbox } = useSync();
  const week = w ?? currentWeekStart();
  if (!data) return null;
  const oldest = addWeeks(currentWeekStart(), -WEEKS_KNOWN);
  const rows = data.circles
    .map((c) => ({ c, state: sheetState(data, outbox, c.id, week), sub: data.submissions.find((s) => s.circleId === c.id && s.weekStart === week) }))
    .filter((r) => r.sub || r.state === "queued");
  const left = liveCircles(data, week).filter((c) => !rows.some((r) => r.c.id === c.id));
  return (
    <div className="narrow">
      <PageHead title="التقارير" />
      <WeekPicker value={week} oldest={oldest} onChange={(x) => go(`sheets/${x}`)} />
      {(rows.length > 0 || left.length === 0) && <section aria-labelledby="sh-week">
        <h2 id="sh-week" className="home-title">كشوف {weekLabel(week)}</h2>
        {rows.length ? (
          <ul className="decide-rows">
            {rows.map(({ c, state, sub }) => {
              const queued = state === "queued";
              // نسبة الكشف المحفوظة: لا تتغيّر إن نُقل طالب بعد ذلك الأسبوع
              const r = queued ? null : sub?.attendanceRate ?? null;
              return (
                <li key={c.id}>
                  <a className="decide-row" href={href(`report/week/${c.id}/${week}`)}>
                    <span className="decide-icon" data-tone={queued ? "warn" : "ok"}><NavIcon name="check" /></span>
                    <span className="decide-text"><b>{c.name}</b>
                      <small>{[branchOf(data, c), r !== null && `الحضور \u2066${pct(r)}\u2069`].filter(Boolean).join(" · ")}</small></span>
                    {queued ? <span className="badge" data-tone="warn">بانتظار الإرسال</span> : <NavIcon name="chev" />}
                  </a>
                </li>
              );
            })}
          </ul>
        ) : <Empty>لا حلقات في {weekLabel(week)}.</Empty>}
      </section>}
      {left.length > 0 && (
        <section className="sup-card">
          <span className="decide-text"><small>لم تُرفع: {left.map((c) => c.name).join(" · ")}</small></span>
          <a className="chip chip-text" href={href(week === currentWeekStart() ? "circles" : `at/${week}`)}>أكمل</a>
        </section>
      )}
      <section aria-labelledby="sh-other">
        <h2 id="sh-other" className="home-title">تقارير أخرى</h2>
        <div className="quick-grid">
          {OTHER.map(([path, label, icon]) => (
            <a key={path} href={href(path)}><span className="quick-icon"><NavIcon name={icon} /></span>{label}</a>
          ))}
        </div>
      </section>
    </div>
  );
}
