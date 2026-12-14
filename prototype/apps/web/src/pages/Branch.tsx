// النزول من «المتابعة» إلى الفرع ثم الحلقة (docs/ux-research-and-ia.md §4): لا بيانات جديدة،
// بل عرض ما في الجهاز (الحلقات، ورفع آخر 12 أسبوعاً، والطلاب) بحسب سؤال المديرة: «أي حلقة في هذا الفرع تحتاجني؟»
import { useState } from "react";
import { addWeeks, currentWeekStart, isLiveIn, latestDueWeek, numbered, SIGN_MANAGER, weekLabel, type Bootstrap, type ReportSection } from "@alshifa/domain";
import { useSync } from "../lib/sync";
import { href } from "../lib/router";
import { pct, studentsWord } from "../lib/format";
import { arCount, circleTrend, delta, isPastDeadline, lowOf } from "../lib/insights";
import { Share } from "../components/Share";
import { Star } from "../components/Star";
import { Delta, Empty, Kpi, Meter, Notice, PageHead, SectionHead, Sparkline } from "../components/ui";
import { deadlineText, useDashboard, WeekPicker } from "./Home";
import { launchLine } from "./Launch";

const TREND_WEEKS = 8;

export function BranchPage({ branchId, excel }: { branchId: number; excel: boolean }) {
  const { data } = useSync();
  const deadline = data!.settings.upload_deadline;
  const [week, setWeek] = useState(() => latestDueWeek(deadline));
  const cur = useDashboard(week);
  const prev = useDashboard(addWeeks(week, -1));
  const branch = data?.branches.find((b) => b.id === branchId);
  if (!data || !branch) return <Notice tone="error">الفرع غير موجود أو ليس من صلاحيتك.</Notice>;

  // R27: أسبوع قبل بداية الفرع لا يُطالَب فيه بكشف
  const live = isLiveIn(branch.liveFrom, week);
  const late = live && isPastDeadline(week, deadline);
  const b = cur.d?.weekStart === week ? cur.d.branches.find((x) => x.id === branchId) : undefined;
  const pb = prev.d?.weekStart === addWeeks(week, -1) ? prev.d.branches.find((x) => x.id === branchId) : undefined;
  const trendWeeks = Array.from({ length: TREND_WEEKS }, (_, i) => addWeeks(week, i - TREND_WEEKS + 1));
  const circles = data.circles.filter((c) => c.branchId === branchId && c.status === "active");
  const enrolled = (circleId: number) => data.students.filter((s) => s.circleId === circleId && (s.status === "regular" || s.status === "dropout"));
  const subOf = (circleId: number) => data.submissions.find((s) => s.circleId === circleId && s.weekStart === week);

  // الحلقات بحسب الحاجة: لم ترفع، ثم الأدنى حضوراً
  const rows = circles.map((c) => ({ c, sub: subOf(c.id), students: enrolled(c.id) }))
    .sort((x, y) => (x.sub ? 1 : 0) - (y.sub ? 1 : 0) || (x.sub?.attendanceRate ?? 0) - (y.sub?.attendanceRate ?? 0));
  const dropouts = data.students.filter((s) => s.status === "dropout" && circles.some((c) => c.id === s.circleId));

  return (
    <>
      <PageHead back={href("")} stepBack title={`فرع ${branch.name}`}
        sub={<>{arCount(circles.length, { one: "حلقة واحدة", two: "حلقتان", few: "حلقات", many: "حلقة" })} · {studentsWord(rows.reduce((a, r) => a + r.students.length, 0))} · {late ? "انتهى موعد الرفع" : <>آخر موعد {deadlineText(week, deadline)}</>}</>} />
      {excel && <p className="launch-line"><a href={href("launch")}>{launchLine(branch, currentWeekStart())}</a></p>}
      <WeekPicker value={week} onChange={setWeek} />

      <dl className="kpis">
        <Kpi label="حضور الفرع" value={pct(b?.attendanceRate, "—")} tone={b?.attendanceRate != null && b.attendanceRate < lowOf(data!.settings) ? "warn" : undefined}
          foot={<Delta value={delta(b?.attendanceRate, pb?.attendanceRate)} />} />
        <Kpi label="الحلقات التي رفعت" value={rows.filter((r) => r.sub).length} of={circles.length}
          tone={late && rows.some((r) => !r.sub) ? "error" : undefined} />
        <Kpi label="المنقطعون" value={dropouts.length} tone={dropouts.length ? "warn" : undefined} />
      </dl>

      <section className="group">
        <SectionHead title="الحلقات" />
        <p className="sub">{weekLabel(week)}. الخط الصغير اتجاه الحضور في آخر {TREND_WEEKS} أسابيع، والفجوة فيه أسبوع لم يُرفع.</p>
        {rows.length === 0 ? <Empty>لا حلقات نشطة في هذا الفرع.</Empty> : (
          <table className="report compare">
            <thead><tr><th>الحلقة</th><th>الأسبوع</th><th>الحضور</th><th>الاتجاه</th><th>المنقطعون</th><th>الطلاب</th></tr></thead>
            <tbody>
              {rows.map(({ c, sub, students }) => {
                const teacher = data.teachers.find((t) => t.id === c.teacherId)?.fullName;
                const trend = circleTrend(data.submissions, c.id, trendWeeks);
                const drop = students.filter((s) => s.status === "dropout").length;
                return (
                  <tr key={c.id} data-tone={!sub && late ? "error" : undefined}>
                    <th scope="row">
                      <a href={href(sub ? `report/week/${c.id}/${week}` : `circle/${c.id}`)}>{c.name}</a>
                      <span className="sub cell-sub">{teacher}</span>
                    </th>
                    <td data-label="الأسبوع">
                      <span className="status-inline"><Star state={sub ? "submitted" : "pending"} />
                        {sub ? (sub.locked ? "رُفع" : "مفتوح للتعديل") : late ? "متأخرة" : live ? "لم ترفع" : "قبل بداية الفرع"}</span>
                    </td>
                    <td data-label="الحضور" data-wide><Meter value={sub?.attendanceRate ?? null} low={lowOf(data!.settings)} none={live ? undefined : "—"} /></td>
                    <td data-label="الاتجاه"><Sparkline values={trend} label={`حضور ${c.name} في آخر ${TREND_WEEKS} أسابيع: ${trend.map((v) => pct(v, "لم ترفع")).join("، ")}`} /></td>
                    <td data-label="المنقطعون" className="num" data-tone={drop ? "warn" : undefined}>{drop}</td>
                    <td data-label="الطلاب" className="num">{students.length}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {dropouts.length > 0 && (
        <section className="group">
          <SectionHead title="المنقطعون في الفرع" count={dropouts.length} />
          <DropoutRows ids={dropouts.map((s) => s.id)} />
        </section>
      )}
      {rows.length > 0 && <Share excel={excel} doc={{
        title: `التقرير الأسبوعي لفرع ${branch.name}`, sub: weekLabel(week),
        info: [["حضور الفرع", pct(b?.attendanceRate, "—")], ["الحلقات التي رفعت", `${rows.filter((r) => r.sub).length} من ${circles.length}`], ["المنقطعون", dropouts.length]],
        ...numbered({
          heading: "الحلقات", columns: ["الحلقة", "المعلم", "الكشف", "الحضور", "المنقطعون", "الطلاب"],
          rows: rows.map(({ c, sub, students }) => [c.name, data.teachers.find((t) => t.id === c.teacherId)?.fullName ?? "—",
            sub ? (sub.locked ? "رُفع" : "مفتوح للتعديل") : late ? "متأخر" : "لم يُرفع", pct(sub?.attendanceRate, "—"), students.filter((s) => s.status === "dropout").length, students.length]),
        }),
        more: dropouts.length ? [dropoutSection(data, dropouts.map((s) => s.id))] : [],
        signatures: SIGN_MANAGER,
      }} />}
    </>
  );
}

/** المنقطعون في نطاق المستخدم: القرار هنا اتصال بولي الأمر أو بالمشرف (ق-09). */
export function DropoutsPage({ canOpenBranch, excel }: { canOpenBranch: boolean; excel: boolean }) {
  const { data } = useSync();
  if (!data) return null;
  const dropouts = data.students.filter((s) => s.status === "dropout");
  const byBranch = data.branches
    .map((b) => ({ b, ids: dropouts.filter((s) => data.circles.find((c) => c.id === s.circleId)?.branchId === b.id).map((s) => s.id) }))
    .filter((x) => x.ids.length);
  return (
    <>
      <PageHead back={href("")} stepBack title="المنقطعون" sub={<>من غاب {data.settings.dropout_weeks} أسابيع متتالية دون عذر. تعود حالته «منتظم» وحدها حين يحضر.</>} />
      {byBranch.length === 0 ? <Empty>لا طلاب منقطعون الآن.</Empty> : byBranch.map(({ b, ids }) => (
        <section key={b.id} className="group">
          <SectionHead title={`فرع ${b.name}`} count={ids.length} link={canOpenBranch ? { href: href(`branch/${b.id}`), label: "افتح الفرع" } : undefined} />
          <DropoutRows ids={ids} />
        </section>
      ))}
      {dropouts.length > 0 && <Share excel={excel} doc={{
        title: "الطلاب المنقطعون", sub: `فروع: ${byBranch.map((x) => x.b.name).join("، ")}`, note: `من غاب ${data.settings.dropout_weeks} أسابيع متتالية دون عذر.`,
        ...dropoutSection(data, byBranch.flatMap((x) => x.ids)), summary: `العدد: ${dropouts.length}`,
      }} />}
    </>
  );
}

const dropoutSection = (data: Bootstrap, ids: number[]): ReportSection => numbered({
  heading: "المنقطعون", columns: ["اسم الطالب", "الحلقة", "الفرع", "هاتف ولي الأمر"],
  rows: ids.map((id) => {
    const s = data.students.find((x) => x.id === id)!;
    const c = data.circles.find((x) => x.id === s.circleId);
    return [s.fullName, c?.name ?? "—", data.branches.find((b) => b.id === c?.branchId)?.name ?? "—", s.guardianPhone ?? "—"];
  }),
});

function DropoutRows({ ids }: { ids: number[] }) {
  const { data } = useSync();
  if (!data) return null;
  return (
    <ul className="rows">
      {ids.map((id) => {
        const s = data.students.find((x) => x.id === id)!;
        const c = data.circles.find((x) => x.id === s.circleId);
        return (
          <li key={id} className="row">
            <span className="tone-dot" data-tone="warn" aria-hidden />
            <a className="row-main" href={href(`student/${s.id}`)}>
              <span className="title">{s.fullName}</span>
              <span className="sub">{c?.name} · رقم <span className="num">{s.id}</span></span>
            </a>
            {s.guardianPhone
              ? <a className="btn btn-quiet btn-sm" href={`tel:${s.guardianPhone}`}>اتصال بولي الأمر <span className="num ltr">{s.guardianPhone}</span></a>
              : <span className="sub">لا رقم لولي الأمر</span>}
          </li>
        );
      })}
    </ul>
  );
}
