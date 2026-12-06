// التقارير: الأسبوعي للحلقة (ق-13)، والشهري المستنبط واعتماده (ق-11)، وتقرير الداعمين (ق-12).
// التصدير: Excel من الخادم، وPDF بالطباعة من المتصفح («حفظ بصيغة PDF») فتظهر العربية سليمة.
import { useState } from "react";
import {
  currentMonth, MONTHLY_STATUS_LABELS, monthLabel, previousMonth, weekLabel,
  type MonthlyDTO, type MonthlyListItem, type StoredRecord, type SubmissionDTO, type SupportersReportDTO,
} from "@alshifa/domain";
import type { User } from "../lib/api";
import { api, download, errorText } from "../lib/api";
import { useFetch } from "../lib/useFetch";
import { useSync } from "../lib/sync";
import { dateTime, pct, rangeText, shortStamp } from "../lib/format";
import { href } from "../lib/router";
import { Badge, Empty, Notice, PageHead, Sheet, SubTabs } from "../components/ui";

const months = (n: number) => {
  const out = [previousMonth(currentMonth())];
  while (out.length < n) out.push(previousMonth(out.at(-1)!));
  return [currentMonth(), ...out];
};
const printPage = () => window.print();
/** «التقارير» قسم واحد: الشهرية للجميع، وتقرير الداعمين للمديرة (§4 من وثيقة هندسة المعلومات). */
const REPORT_TABS: [string, string][] = [["monthly", "التقارير الشهرية"], ["supporters", "تقرير الداعمين"]];
const ReportTabs = ({ current }: { current: string }) => <SubTabs items={REPORT_TABS} current={current} label="أنواع التقارير" />;
const Stale = ({ at }: { at: string | null }) => (at ? <Notice>دون اتصال: هذه آخر نسخة محفوظة ({shortStamp(at)}).</Notice> : null);

// ═══ التقرير الأسبوعي للحلقة (ق-13) ═════════════════════════════

export function WeekReport({ circleId, week }: { circleId: number; week: string }) {
  const { data: boot } = useSync();
  const { data, error, staleAt } = useFetch<{
    circle: { id: number; name: string; branchName: string; teacherName: string };
    submission: SubmissionDTO | null; records: StoredRecord[];
  }>(`/weeks/${circleId}/${week}`);
  const names = new Map((boot?.students ?? []).map((s) => [s.id, s.fullName]));
  const grade = (c: string) => boot?.grades.find((g) => g.code === c)?.label ?? c;
  const [msg, setMsg] = useState<string | null>(null);
  if (!data) return error ? <Notice tone="error">{error}</Notice> : <p className="sub">جارٍ التحميل…</p>;
  const s = data.submission;
  return (
    <>
      <PageHead back={href("")} title={`التقرير الأسبوعي · ${data.circle.name}`}
        sub={<>{weekLabel(week)} · فرع {data.circle.branchName} · {data.circle.teacherName}</>}
        actions={s && <>
          <button className="btn btn-quiet btn-sm" onClick={() => download(`/weeks/${circleId}/${week}/export.xlsx`).catch((e) => setMsg(errorText(e)))}>Excel</button>
          <button className="btn btn-quiet btn-sm" onClick={printPage}>طباعة أو PDF</button>
        </>} />
      <Stale at={staleAt} />
      {msg && <Notice tone="error">{msg}</Notice>}
      {!s ? <Empty>لم ترفع هذه الحلقة {weekLabel(week)} بعد.</Empty> : (
        <>
          <p className="meta">رُفع {dateTime(s.submittedAt)} بواسطة {s.submittedBy}{s.revision > 1 && ` (رفع معدّل رقم ${s.revision})`} ·
            أيام الانعقاد <span className="num">{s.meetingDays}</span> · الحضور <b>{pct(s.attendanceRate)}</b>{s.locked && " · مقفل"}</p>
          <div className="table-wrap">
            <table className="report">
              <thead><tr><th>الرقم</th><th>الاسم</th><th>الحضور</th><th>الغياب</th><th>العذر</th><th>الحفظ</th><th>المراجعة</th><th>التقدير</th><th>ملاحظة</th></tr></thead>
              <tbody>
                {data.records.map((r) => (
                  <tr key={r.studentId}>
                    <td className="num">{r.studentId}</td><td>{names.get(r.studentId) ?? "—"}</td>
                    <td className="num">{Math.max(0, s.meetingDays - r.absenceDays - r.excuseDays)}</td>
                    <td className="num" data-tone={r.absenceDays ? "warn" : undefined}>{r.absenceDays}</td>
                    <td className="num">{r.excuseDays}</td>
                    <td>{rangeText(r.hifz)}</td><td>{rangeText(r.review)}</td><td>{grade(r.grade)}</td><td>{r.note ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

// ═══ التقارير الشهرية: القائمة (ق-11) ════════════════════════════

const STATUS_TONE = { draft: "neutral", supervisor_approved: "warn", approved: "ok", returned: "error" } as const;

// ما ينتظر إجراء صاحب الدور يظهر أولاً، والبقية تحته مجمّعة بالفرع.
const MY_TURN: Record<User["role"], MonthlyListItem["status"][]> = {
  supervisor: ["draft", "returned"],
  manager: ["supervisor_approved"],
  admin: [],
};

export function MonthlyList({ month: m, user }: { month?: string; user: User }) {
  const month = m ?? previousMonth(currentMonth());
  const { data, error, staleAt } = useFetch<{ items: MonthlyListItem[] }>(`/monthly?month=${month}`);
  const items = data?.items ?? [];
  const mine = items.filter((i) => MY_TURN[user.role].includes(i.status));
  const rest = items.filter((i) => !mine.includes(i));
  const branches = [...new Map(rest.map((i) => [i.branchId, i.branchName])).entries()];
  const many = new Set(items.map((i) => i.branchId)).size > 1;
  const row = (i: MonthlyListItem, withBranch: boolean) => (
    <li key={i.circleId}>
      <a className="circle-card" href={href(`month/${i.circleId}/${month}`)}>
        <span className="row-main">
          <span className="title">{i.circleName}</span>
          <span className="sub">{withBranch && many ? `فرع ${i.branchName} · ` : ""}{i.missingWeeks ? `${i.missingWeeks} أسبوع لم يُرفع` : "كل الأسابيع مرفوعة"}</span>
        </span>
        <span className="pill" data-tone={mine.includes(i) ? "action" : STATUS_TONE[i.status] === "ok" ? "done" : STATUS_TONE[i.status] === "error" ? "error" : undefined}>
          {mine.includes(i) ? (i.status === "returned" ? "أُرجع إليك" : "راجِع واعتمد") : MONTHLY_STATUS_LABELS[i.status]}
        </span>
      </a>
    </li>
  );
  return (
    <>
      <PageHead title="التقارير" />
      {user.role === "manager" && <ReportTabs current="monthly" />}
      <div className="week-picker" role="radiogroup" aria-label="الشهر">
        {months(4).map((x) => (
          <a key={x} role="radio" aria-checked={x === month} data-on={x === month} href={href(`monthly/${x}`)}>{monthLabel(x)}</a>
        ))}
      </div>
      <Stale at={staleAt} />
      {error && !data && <Notice tone="error">{error}</Notice>}
      {data && MY_TURN[user.role].length > 0 && (
        <section className="group">
          <h2 className="group-title">بانتظارك <span className="num">({mine.length})</span></h2>
          {mine.length ? <ul className="cards">{mine.map((i) => row(i, true))}</ul>
            : <p className="sub">لا شيء ينتظر اعتمادك لهذا الشهر.</p>}
        </section>
      )}
      {branches.length > 0 && (
        <details className="others" open={mine.length === 0 || items.length <= 6}>
          <summary>بقية الحلقات{" "}<span className="num">({rest.length})</span></summary>
          {branches.map(([id, name]) => (
            <section key={id} className="group">
              {many && <h3 className="group-title">فرع {name}</h3>}
              <ul className="cards">{rest.filter((i) => i.branchId === id).map((i) => row(i, false))}</ul>
            </section>
          ))}
        </details>
      )}
    </>
  );
}

// ═══ التقرير الشهري: التفاصيل والاعتماد (ق-11) ═════════════════════

export function MonthlyReport({ user, circleId, month }: { user: User; circleId: number; month: string }) {
  const { data: boot } = useSync();
  const { data, setData, error, staleAt } = useFetch<MonthlyDTO>(`/monthly/${circleId}/${month}`);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [returning, setReturning] = useState(false);
  const [note, setNote] = useState("");
  const grade = (c: string | null) => (c ? boot?.grades.find((g) => g.code === c)?.label ?? c : "—");
  if (!data) return error ? <Notice tone="error">{error}</Notice> : <p className="sub">جارٍ التحميل…</p>;

  const act = async (path: string, body?: unknown) => {
    setBusy(true); setMsg(null);
    try {
      setData(await api<MonthlyDTO>(`/monthly/${circleId}/${month}/${path}`, { method: "POST", body: body ?? {} }));
      setReturning(false);
    } catch (e) { setMsg(errorText(e)); } finally { setBusy(false); }
  };
  const canSup = user.role === "supervisor" && (data.status === "draft" || data.status === "returned");
  const canMgr = user.role === "manager" && data.status === "supervisor_approved";
  const canReturn = user.role === "manager" && (data.status === "supervisor_approved" || data.status === "approved");

  return (
    <>
      <PageHead back={href(`monthly/${month}`)} title={`تقرير ${monthLabel(month)} · ${data.circleName}`}
        sub={<>فرع {data.branchName} · {data.teacherName}</>}
        actions={<>
          <button className="btn btn-quiet btn-sm" onClick={() => download(`/monthly/${circleId}/${month}/export.xlsx`).catch((e) => setMsg(errorText(e)))}>Excel</button>
          <button className="btn btn-quiet btn-sm" onClick={printPage}>طباعة أو PDF</button>
        </>} />
      <Stale at={staleAt} />
      <div className="approval">
        <Badge tone={STATUS_TONE[data.status]}>{MONTHLY_STATUS_LABELS[data.status]}</Badge>
        <ol className="trail">
          <li data-done={Boolean(data.supervisorApproved)}>المشرف{data.supervisorApproved && `: ${data.supervisorApproved.by}، ${dateTime(data.supervisorApproved.at)}`}</li>
          <li data-done={Boolean(data.managerApproved)}>المديرة{data.managerApproved && `: ${data.managerApproved.by}، ${dateTime(data.managerApproved.at)}`}</li>
        </ol>
        {data.returned && <Notice tone="error">أعادته {data.returned.by} ({dateTime(data.returned.at)}): {data.returned.note}</Notice>}
        {data.report.missingWeeks.length > 0 && (
          <Notice tone="warn">أسابيع لم تُرفع: {data.report.missingWeeks.map(weekLabel).join("، ")}.{user.role === "supervisor" && data.status !== "approved" && " يمكنك رفعها من صفحة الحلقات قبل الاعتماد."}</Notice>
        )}
        {!data.monthOver && <Notice>لم ينتهِ الشهر بعد. يُعتمد التقرير في أول الشهر التالي، وما تراه الآن يتغير مع كل أسبوع يُرفع.</Notice>}
        {msg && <Notice tone="error">{msg}</Notice>}
        <div className="actions-row no-print">
          {canSup && <button className="btn btn-primary" disabled={busy || !data.monthOver} onClick={() => act("approve")}>اعتماد التقرير</button>}
          {canMgr && <button className="btn btn-primary" disabled={busy} onClick={() => act("approve")}>اعتماد التقرير</button>}
          {canReturn && <button className="btn btn-quiet" disabled={busy} onClick={() => setReturning(true)}>إعادة إلى المشرف</button>}
        </div>
      </div>
      <div className="table-wrap">
        <table className="report">
          <thead><tr><th>الرقم</th><th>الاسم</th><th>ما وصل إليه في الحفظ</th><th>في المراجعة</th><th>مجموع الغياب</th><th>مجموع العذر</th><th>آخر تقدير</th><th>الأسابيع</th></tr></thead>
          <tbody>
            {data.report.rows.map((r) => (
              <tr key={r.studentId}>
                <td className="num">{r.studentId}</td><td>{r.fullName}</td>
                <td>{r.hifz ? rangeText(r.hifz) : "—"}</td><td>{r.weeksRecorded ? rangeText(r.review) : "—"}</td>
                <td className="num" data-tone={r.absenceTotal ? "warn" : undefined}>{r.absenceTotal}</td>
                <td className="num">{r.excuseTotal}</td><td>{grade(r.lastGrade)}</td>
                <td className="num">{r.weeksRecorded}/{data.report.weeks.length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.frozen && <p className="meta">نسخة مجمّدة يوم الاعتماد: لا تتغير بعده.</p>}
      <Sheet open={returning} title="إعادة التقرير إلى المشرف" onClose={() => setReturning(false)}
        footer={<><button className="btn btn-quiet" onClick={() => setReturning(false)}>إلغاء</button>
          <button className="btn btn-primary" disabled={busy || !note.trim()} onClick={() => act("return", { note })}>إعادة بالملاحظة</button></>}>
        <label className="field">
          <span>ما الذي يحتاج تصحيحاً؟</span>
          <textarea className="input" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)}
            placeholder="مثل: غياب الأسبوع الثاني غير مطابق للدفتر" />
        </label>
        <p className="sub">تُفتح أسابيع الشهر للمشرف ليصحّحها، ثم يعتمد التقرير من جديد.</p>
      </Sheet>
    </>
  );
}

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
      <PageHead title="التقارير" />
      <ReportTabs current="supporters" />
      <p className="sub no-print">أرقام مجمّعة فقط، لا أسماء ولا صور. اختر الفترة والفروع ثم أنشئ التقرير.</p>
      <form className="form no-print" onSubmit={(e) => { e.preventDefault(); void run(); }}>
        <div className="form-row">
          <label className="field"><span>من شهر</span>
            <select className="input" value={from} onChange={(e) => setFrom(e.target.value)}>{ms.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</select></label>
          <label className="field"><span>إلى شهر</span>
            <select className="input" value={to} onChange={(e) => setTo(e.target.value)}>{ms.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</select></label>
        </div>
        <fieldset className="checks"><legend>الفروع</legend>
          {all.map((b) => (
            <label key={b.id}><input type="checkbox" checked={chosen.includes(b.id)}
              onChange={(e) => setBranchIds(e.target.checked ? [...chosen, b.id] : chosen.filter((x) => x !== b.id))} /> {b.name}</label>
          ))}
        </fieldset>
        <button className="btn btn-primary" disabled={busy || !chosen.length || from > to}>{busy ? "جارٍ الإعداد…" : "إنشاء التقرير"}</button>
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
            <Fig label="الخاتمون" value={report.totals.khatim} />
          </dl>
          <div className="table-wrap">
            <table className="report">
              <thead><tr><th>الفرع</th><th>الطلاب</th><th>الحلقات</th><th>الحضور</th><th>متوسط الأجزاء</th><th>أجزاء أُكملت</th><th>الخاتمون</th></tr></thead>
              <tbody>{report.perBranch.map((b) => (
                <tr key={b.branch}><td>{b.branch}</td><td className="num">{b.students}</td><td className="num">{b.circles}</td>
                  <td className="num">{pct(b.attendanceRate, "—")}</td><td className="num">{b.avgCompletedJuz ?? "—"}</td>
                  <td className="num">{b.juzGained}</td><td className="num">{b.khatim}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <p className="meta">أُعدّ في {dateTime(report.generatedAt)}. «الأجزاء المحفوظة» تُحسب من موضع حفظ كل طالب آخر الفترة.</p>
          <div className="actions-row no-print"><button className="btn btn-primary" onClick={printPage}>طباعة أو حفظ PDF</button></div>
        </article>
      )}
    </>
  );
}

