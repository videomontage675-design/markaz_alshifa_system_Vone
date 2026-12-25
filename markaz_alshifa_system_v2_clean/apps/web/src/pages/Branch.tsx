// النزول من «المتابعة» إلى الفرع ثم الحلقة (docs/03-design/ux/ux-research-and-ia.md §4): لا بيانات جديدة،
// بل عرض ما في الجهاز (الحلقات، ورفع آخر 12 أسبوعاً، والطلاب) بحسب سؤال المديرة: «أي حلقة في هذا الفرع تحتاجني؟»
import { useState } from "react";
import { currentWeekStart, isLiveIn, latestDueWeek, numbered, SIGN_MANAGER, weekLabel, type Bootstrap, type ReportSection } from "@alshifa/domain";
import { useSync } from "../lib/sync";
import { href } from "../lib/router";
import { pct, shortStamp, studentsWord } from "../lib/format";
import { api, errorText } from "../lib/api";
import { NavIcon } from "../components/Icon";
import { arCount, isPastDeadline, lowOf } from "../lib/insights";
import { Share } from "../components/Share";
import { Empty, Notice, PageHead, SectionHead } from "../components/ui";
import { deadlineText, useDashboard, WeekPicker } from "./Home";
import { launchLine } from "./Launch";

export function BranchPage({ branchId, excel }: { branchId: number; excel: boolean }) {
  const { data, online } = useSync();
  const deadline = data!.settings.upload_deadline;
  const [week, setWeek] = useState(() => latestDueWeek(deadline));
  const cur = useDashboard(week);
  const [reminded, setReminded] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const branch = data?.branches.find((b) => b.id === branchId);
  if (!data || !branch) return <Notice tone="error">الفرع غير موجود أو ليس من صلاحيتك.</Notice>;

  // R27: أسبوع قبل بداية الفرع لا يُطالَب فيه بكشف
  const live = isLiveIn(branch.liveFrom, week);
  const late = live && isPastDeadline(week, deadline);
  const b = cur.d?.weekStart === week ? cur.d.branches.find((x) => x.id === branchId) : undefined;
  const circles = data.circles.filter((c) => c.branchId === branchId && c.status === "active");
  const enrolled = (circleId: number) => data.students.filter((s) => s.circleId === circleId && (s.status === "regular" || s.status === "dropout"));
  const subOf = (circleId: number) => data.submissions.find((s) => s.circleId === circleId && s.weekStart === week);

  // الحلقات بحسب الحاجة: لم ترفع، ثم الأدنى حضوراً
  const rows = circles.map((c) => ({ c, sub: subOf(c.id), students: enrolled(c.id) }))
    .sort((x, y) => (x.sub ? 1 : 0) - (y.sub ? 1 : 0) || (x.sub?.attendanceRate ?? 0) - (y.sub?.attendanceRate ?? 0));
  const dropouts = data.students.filter((s) => s.status === "dropout" && circles.some((c) => c.id === s.circleId));
  const sent = rows.filter((r) => r.sub).length;
  const missing = live && sent < circles.length;
  const remindedAt = reminded ?? b?.remindedAt ?? null;
  const today = Boolean(remindedAt) && new Date(remindedAt!).toDateString() === new Date().toDateString();
  const remind = async () => {
    setBusy(true); setFailed(null);
    try { setReminded((await api<{ remindedAt: string }>("/reminders", { body: { branchId, weekStart: week } })).remindedAt); }
    catch (e) { setFailed(errorText(e)); } finally { setBusy(false); }
  };

  return (
    <div className="branch-page">
      <PageHead back={href("")} stepBack title={`فرع ${branch.name}`}
        sub={<>{arCount(circles.length, { one: "حلقة واحدة", two: "حلقتان", few: "حلقات", many: "حلقة" })} · {studentsWord(rows.reduce((a, r) => a + r.students.length, 0))}</>} />
      {cur.stale && <Notice tone="warn">دون اتصال: آخر نسخة محفوظة ({shortStamp(cur.stale)}).</Notice>}
      <WeekPicker value={week} onChange={setWeek} />

      <dl className="mr-kpis">
        <div><dd className="num" data-tone={late && missing ? "error" : undefined}>{sent}/{circles.length}</dd><dt>حلقات رفعت</dt></div>
        <div><dd className={b?.attendanceRate == null ? "mr-none" : "num"} dir={b?.attendanceRate == null ? undefined : "ltr"}
          data-tone={b?.attendanceRate != null && b.attendanceRate < lowOf(data.settings) ? "warn" : undefined}>{b?.attendanceRate == null ? (live ? "لم يُرفع" : "—") : pct(b.attendanceRate)}</dd><dt>الحضور</dt></div>
        <div><dd className="num" data-tone={dropouts.length ? "warn" : undefined}>{dropouts.length}</dd><dt>{dropouts.length === 1 ? "منقطع" : "منقطعون"}</dt></div>
      </dl>

      {missing && (
        <section className="sup-card" aria-label="مشرف الفرع">
          <div className="decide-text">
            <b>مشرف {branch.name}</b>
            <small>{today ? `ذُكّر اليوم ${shortStamp(remindedAt!)}` : remindedAt ? `آخر تذكير ${shortStamp(remindedAt)}` : late ? "انتهى الموعد" : <>الموعد {deadlineText(week, deadline)}</>}</small>
          </div>
          {today ? <span className="badge" data-tone="ok" role="status">✓ ذُكّر</span>
            : <button className="btn btn-primary btn-sm" disabled={busy || !online} onClick={remind}>{!online ? "يحتاج اتصالاً" : busy ? "…" : "ذكّريه"}</button>}
          {failed && <p className="field-error" role="alert">{failed}</p>}
        </section>
      )}

      <section aria-labelledby="br-circles">
        <h2 id="br-circles" className="group-title">الحلقات <span className="num count-soft">({rows.length})</span></h2>
        {rows.length === 0 ? <Empty>لا حلقات نشطة في هذا الفرع.</Empty> : (
          <ul className="decide-rows">
            {rows.map(({ c, sub, students }) => {
              const teacher = data.teachers.find((t) => t.id === c.teacherId)?.fullName;
              const drop = students.filter((s) => s.status === "dropout").length;
              const [label, tone] = sub ? (sub.locked ? ["رُفع", "ok"] : ["مفتوح للتعديل", "warn"]) : late ? ["متأخرة", "error"] : live ? ["لم ترفع", "warn"] : ["قبل البداية", undefined];
              return (
                <li key={c.id}>
                  <a className="decide-row" href={href(sub ? `report/week/${c.id}/${week}` : `circle/${c.id}`)}>
                    <span className="decide-icon"><NavIcon name="book" /></span>
                    <span className="decide-text">
                      <b>{c.name}</b>
                      <small>{teacher} · {studentsWord(students.length, c.gender)}{sub?.attendanceRate != null && <> · حضور <span className="num" dir="ltr">{pct(sub.attendanceRate)}</span></>}{drop > 0 && ` · ${drop} منقطع`}</small>
                    </span>
                    <span className="badge" data-tone={tone}>{label}</span>
                  </a>
                </li>
              );
            })}
          </ul>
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
        info: [["حضور الفرع", pct(b?.attendanceRate, "—")], ["الحلقات التي رفعت", `${sent} من ${circles.length}`], ["المنقطعون", dropouts.length]],
        ...numbered({
          heading: "الحلقات", columns: ["الحلقة", "المعلم", "الكشف", "الحضور", "المنقطعون", "الطلاب"],
          rows: rows.map(({ c, sub, students }) => [c.name, data.teachers.find((t) => t.id === c.teacherId)?.fullName ?? "—",
            sub ? (sub.locked ? "رُفع" : "مفتوح للتعديل") : late ? "متأخر" : "لم يُرفع", pct(sub?.attendanceRate, "—"), students.filter((s) => s.status === "dropout").length, students.length]),
        }),
        more: dropouts.length ? [dropoutSection(data, dropouts.map((s) => s.id))] : [],
        signatures: SIGN_MANAGER,
      }} />}
      {excel && <p className="launch-line"><a href={href("launch")}>{launchLine(branch, currentWeekStart())}</a></p>}
    </div>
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
