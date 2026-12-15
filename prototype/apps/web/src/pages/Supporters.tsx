// تقرير الداعمين (ق-12): أرقام مجمّعة لفترة وفروع تختارها المديرة.
import { useState } from "react";
import { currentMonth, monthLabel, numbered, SIGN_MANAGER, type SupportersReportDTO } from "@alshifa/domain";
import { api, errorText } from "../lib/api";
import { useSync } from "../lib/sync";
import { dateTime, pct } from "../lib/format";
import { href } from "../lib/router";
import { Notice, PageHead } from "../components/ui";
import { Share } from "../components/Share";
import { months } from "./report-parts";

// ═══ تقرير الداعمين (ق-12) ═══════════════════════════════════════

export function Supporters() {
  const { data: boot } = useSync();
  const ms = months(12);
  const [from, setFrom] = useState(ms[2]!);
  const [to, setTo] = useState(ms[1]!);
  const [branchIds, setBranchIds] = useState<number[] | null>(null);
  const [report, setReport] = useState<SupportersReportDTO | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const all = boot?.branches.filter((b) => b.status === "active") ?? [];
  const chosen = branchIds ?? all.map((b) => b.id);

  const run = async () => {
    setBusy(true); setMsg(null);
    try { setReport(await api<SupportersReportDTO>("/reports/supporters", { body: { from, to, branchIds: chosen } })); }
    catch (e) { setMsg(errorText(e)); } finally { setBusy(false); }
  };
  const Fig = ({ label, value }: { label: string; value: string | number }) => (
    <div><dt>{label}</dt><dd className="num">{value}</dd></div>
  );
  return (
    <>
      <PageHead back={href("reports")} stepBack title="تقرير الداعمين" />
      <p className="sub no-print">أرقام مجمّعة فقط، لا أسماء ولا صور. اختاري الفترة والفروع ثم أنشئي التقرير.</p>
      <form className="form no-print" onSubmit={(e) => { e.preventDefault(); void run(); }}>
        <div className="form-row">
          <label className="field"><span>من شهر</span>
            <input className="input ltr" lang="en-GB" type="month" max={currentMonth()} value={from} required onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="field"><span>إلى شهر</span>
            <input className="input ltr" lang="en-GB" type="month" max={currentMonth()} value={to} required onChange={(e) => setTo(e.target.value)} /></label>
        </div>
        <fieldset className="checks"><legend>الفروع</legend>
          {all.map((b) => (
            <label key={b.id}><input type="checkbox" checked={chosen.includes(b.id)}
              onChange={(e) => setBranchIds(e.target.checked ? [...chosen, b.id] : chosen.filter((x) => x !== b.id))} /> {b.name}</label>
          ))}
        </fieldset>
        <button className="btn btn-primary" disabled={busy || !chosen.length || from > to}>{busy ? "جارٍ الإعداد…" : "أنشئي التقرير"}</button>
        {from > to && <p className="field-error">بداية الفترة بعد نهايتها.</p>}
      </form>
      {msg && <Notice tone="error">{msg}</Notice>}
      {report && (
        <article className="supporters">
          <header className="print-head">
            <img src={`${import.meta.env.BASE_URL}logo-96.webp`} alt="" width={56} height={56} />
            <div>
              <h2>مركز الشفاء لتعليم القرآن الكريم وعلومه</h2>
              <p>تقرير الحلقات من {monthLabel(report.from)} إلى {monthLabel(report.to)} · {report.branches.length === all.length ? "كل الفروع" : `فروع: ${report.branches.join("، ")}`}</p>
            </div>
          </header>
          <dl className="totals big">
            <Fig label="الطلاب" value={report.totals.students} />
            <Fig label="الحلقات" value={report.totals.circles} />
            <Fig label="نسبة الحضور" value={pct(report.totals.attendanceRate, "—")} />
            <Fig label="متوسط الأجزاء المحفوظة للطالب" value={report.totals.avgCompletedJuz ?? "—"} />
            <Fig label="أجزاء أُكملت في الفترة" value={report.totals.juzGained} />
            <Fig label="ختموا في الفترة" value={report.totals.khatim} />
          </dl>
          <div className="table-wrap">
            <table className="report">
              <thead><tr><th>الفرع</th><th>الطلاب</th><th>الحلقات</th><th>الحضور</th><th>متوسط الأجزاء</th><th>أجزاء أُكملت</th><th>ختموا</th></tr></thead>
              <tbody>{report.perBranch.map((b) => (
                <tr key={b.branch}><td>{b.branch}</td><td className="num">{b.students}</td><td className="num">{b.circles}</td>
                  <td className="num">{pct(b.attendanceRate, "—")}</td><td className="num">{b.avgCompletedJuz ?? "—"}</td>
                  <td className="num">{b.juzGained}</td><td className="num">{b.khatim}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <p className="meta">أُعدّ في {dateTime(report.generatedAt)}. «الأجزاء المحفوظة» تُحسب من موضع حفظ كل طالب آخر الفترة. وعدد الطلاب والحلقات كما هو يوم إعداد التقرير.</p>
          <Share doc={{
            title: "تقرير الداعمين", sub: report.from === report.to ? monthLabel(report.from) : `من ${monthLabel(report.from)} إلى ${monthLabel(report.to)}`,
            info: [["الطلاب", report.totals.students], ["الحلقات", report.totals.circles], ["نسبة الحضور", pct(report.totals.attendanceRate, "—")],
              ["متوسط الأجزاء للطالب", report.totals.avgCompletedJuz ?? "—"], ["أجزاء أُكملت في الفترة", report.totals.juzGained], ["ختموا في الفترة", report.totals.khatim]],
            ...numbered({
              columns: ["الفرع", "الطلاب", "الحلقات", "الحضور", "متوسط الأجزاء", "أجزاء أُكملت", "ختموا"],
              rows: report.perBranch.map((b) => [b.branch, b.students, b.circles, pct(b.attendanceRate, "—"), b.avgCompletedJuz ?? "—", b.juzGained, b.khatim]),
            }),
            note: "الأجزاء المحفوظة تُحسب من موضع حفظ كل طالب آخر الفترة. وعدد الطلاب والحلقات كما هو يوم إعداد التقرير.",
            signatures: SIGN_MANAGER,
          }} />
        </article>
      )}
    </>
  );
}
