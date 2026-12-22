// التقارير الشهرية (ق-11): القائمة، والتفاصيل، والاعتماد أو الإعادة.
import { useState } from "react";
import {
  currentMonth, currentWeekStart, fromToColumns, isMonthOver, MONTHLY_STATUS_LABELS, monthLabel, numbered, placeCells,
  previousMonth, SIGN_ALL, weekLabel, type MonthlyDTO, type MonthlyListItem, can } from "@alshifa/domain";
import type { User } from "../lib/api";
import { api, download, errorText } from "../lib/api";
import { useFetch } from "../lib/useFetch";
import { useSync } from "../lib/sync";
import { countNoun, dateTime, rangeText } from "../lib/format";
import { go, href } from "../lib/router";
import { Badge, Notice, PageHead, Sheet } from "../components/ui";
import { NavIcon } from "../components/Icon";
import { Paper } from "../components/Paper";
import { SupervisorReportTabs } from "./Supervisor";
import { MonthPicker } from "../components/PeriodPicker";
import { printPage, Stale } from "./report-parts";

// ═══ التقارير الشهرية: القائمة (ق-11) ════════════════════════════

const STATUS_TONE = { draft: "warn", approved: "ok", returned: "error" } as const;

/** التقرير يُستخرج وحده (R21): المشرف يصحّح ما أُعيد إليه فقط. وقائمة المديرة في ManagerReports.tsx. */
const isMyTurn = (user: User, i: MonthlyListItem) => can(user, "week.submit") && i.status === "returned";

const statusLabel = (status: MonthlyListItem["status"], month: string) => (status === "draft" && !isMonthOver(month) ? "لم ينتهِ الشهر" : MONTHLY_STATUS_LABELS[status]);

export function MonthlyList({ month: m, user }: { month?: string; user: User }) {
  const month = m ?? previousMonth(currentMonth());
  const { data, error, staleAt } = useFetch<{ items: MonthlyListItem[] }>(`/monthly?month=${month}`);
  const items = data?.items ?? [];
  const mine = items.filter((i) => isMyTurn(user, i));
  const rest = items.filter((i) => !mine.includes(i));
  const branches = [...new Map(rest.map((i) => [i.branchId, i.branchName])).entries()];
  const many = new Set(items.map((i) => i.branchId)).size > 1;
  const row = (i: MonthlyListItem, withBranch: boolean) => (
    <li key={i.circleId}>
      <a className="circle-card" href={href(`month/${i.circleId}/${month}`)}>
        <span className="row-main">
          <span className="title">{i.circleName}</span>
          <span className="sub">{withBranch && many ? `فرع ${i.branchName} · ` : ""}{i.missingWeeks ? `لم يُرفع ${countNoun(i.missingWeeks, { one: "أسبوع واحد", two: "أسبوعان", few: "أسابيع", many: "أسبوعاً" })}` : "كل الأسابيع مرفوعة"}</span>
        </span>
        <span className="pill" data-tone={mine.includes(i) ? "action" : STATUS_TONE[i.status] === "ok" ? "done" : STATUS_TONE[i.status] === "error" ? "error" : undefined}>
          {mine.includes(i) ? "أُرجع إليك" : statusLabel(i.status, month)}
        </span>
      </a>
    </li>
  );
  return (
    <>
      <PageHead title="التقارير" />
      {user.workspace === "supervisor" && <SupervisorReportTabs current="monthly" />}
      <MonthPicker value={month} onChange={(x) => go(`monthly/${x}`)} />
      <Stale at={staleAt} />
      {error && !data && <Notice tone="error">{error}</Notice>}
      {mine.length > 0 && (
        <section className="group">
          <h2 className="group-title">بانتظارك <span className="num">({mine.length})</span></h2>
          <ul className="cards">{mine.map((i) => row(i, true))}</ul>
        </section>
      )}
      {branches.length > 0 && (
        <details className="others" open={mine.length === 0 || items.length <= 6}>
          <summary><span>{mine.length ? "بقية الحلقات" : "الحلقات"} <span className="num">({rest.length})</span></span></summary>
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
  const { data: boot, online } = useSync();
  const { data, setData, error, staleAt } = useFetch<MonthlyDTO>(`/monthly/${circleId}/${month}`);
  const list = useFetch<{ items: MonthlyListItem[] }>(`/monthly?month=${month}`);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [returning, setReturning] = useState(false);
  const [note, setNote] = useState("");
  const grade = (c: string | null) => (c ? boot?.grades.find((g) => g.code === c)?.label ?? c : "—");
  if (!data) return error ? <Notice tone="error">{error}</Notice> : <p className="sub">جارٍ التحميل…</p>;
  const isWeekOpen = (w: string) => boot?.submissions.some((s) => s.circleId === circleId && s.weekStart === w && !s.locked);

  const act = async (path: string, body?: unknown) => {
    setBusy(true); setMsg(null);
    try {
      setData(await api<MonthlyDTO>(`/monthly/${circleId}/${month}/${path}`, { method: "POST", body: body ?? {} }));
      setReturning(false);
    } catch (e) { setMsg(errorText(e)); } finally { setBusy(false); }
  };
  const { weeks, missingWeeks, rows } = data.report;
  const empty = missingWeeks.length === weeks.length;
  const canApprove = can(user, "monthly.decide") && data.status !== "approved" && data.monthOver && !empty;
  const canReturn = can(user, "monthly.decide") && data.status !== "returned" && data.monthOver && !empty;
  const canFix = can(user, "week.submit") && data.status !== "approved";
  const fixWeeks = canFix ? weeks.filter((w) => w <= currentWeekStart() && (missingWeeks.includes(w) || isWeekOpen(w))) : [];
  // الحضور من قائمة الشهر: نسبته، وما تغيّر عن الشهر الذي قبله
  const item = list.data?.items.find((i) => i.circleId === circleId);
  const rate = item?.attendanceRate ?? null, was = item?.previousRate ?? null;
  const change = rate !== null && was !== null ? Math.round((rate - was) * 100) : null;
  const decider = canApprove || canReturn;
  const exportXlsx = () => download(`/monthly/${circleId}/${month}/export.xlsx`).catch((e) => setMsg(errorText(e)));

  return (
    <div className="month-report" data-decide={decider || undefined}>
      <PageHead back={href(`monthly/${month}`)} stepBack title={data.circleName}
        sub={<>{monthLabel(month)} · فرع {data.branchName} · {data.teacherName}</>}
        actions={<>
          <button className="icon-btn" aria-label="Excel" title="ملف Excel" onClick={exportXlsx}><NavIcon name="table" /></button>
          <button className="icon-btn" aria-label="طباعة أو PDF" title="طباعة أو PDF" onClick={printPage}><NavIcon name="print" /></button>
        </>} />
      <Stale at={staleAt} />
      <p className="status-line"><Badge tone={STATUS_TONE[data.status]}>{statusLabel(data.status, month)}</Badge>
        {data.managerApproved && <span className="sub">{data.managerApproved.by}، {dateTime(data.managerApproved.at)}</span>}</p>
      {data.returned && <Notice tone="error">أعادته {data.returned.by} ({dateTime(data.returned.at)}): {data.returned.note}</Notice>}
      {missingWeeks.length > 0 && <Notice tone="warn">لم يُرفع: {missingWeeks.map(weekLabel).join("، ")}.</Notice>}
      {msg && <Notice tone="error">{msg}</Notice>}

      <dl className="mr-kpis">
        <div><dd className="num" dir="ltr">{rate === null ? "—" : `${Math.round(rate * 100)}%`}</dd><dt>الحضور</dt>
          {change !== null && change !== 0 && <small data-dir={change < 0 ? "down" : "up"}>{change < 0 ? "▼" : "▲"} <span className="num">{countNoun(Math.abs(change), { one: "نقطة", two: "نقطتان", few: "نقاط", many: "نقطة" })}</span></small>}</div>
        <div><dd className="num">{weeks.length - missingWeeks.length}/{weeks.length}</dd><dt>أسابيع</dt></div>
        <div><dd className="num">{rows.length}</dd><dt>طلاب</dt></div>
      </dl>

      {fixWeeks.length > 0 && (
        <div className="actions-row no-print">
          {fixWeeks.map((w) => <a key={w} className="btn btn-quiet" href={href(`week/${circleId}/${w}`)}>{missingWeeks.includes(w) ? "أدخل" : "عدّل"} {weekLabel(w)}</a>)}
        </div>
      )}

      <h2 className="group-title no-print">الطلاب</h2>
      <ul className="mr-cards no-print">
        {rows.map((r) => (
          <li key={r.studentId}>
            <div className="mr-card-top"><b>{r.fullName}</b>{r.lastGrade && <Badge tone="ok">{grade(r.lastGrade)}</Badge>}</div>
            <p>حفظ: <b>{r.hifz ? rangeText(r.hifz) : "—"}</b> · مراجعة: <b>{r.weeksRecorded ? rangeText(r.review) : "—"}</b></p>
            <small data-tone={r.absenceTotal >= 3 ? "error" : undefined}>غياب <span className="num">{r.absenceTotal}</span> · عذر <span className="num">{r.excuseTotal}</span>
              {r.weeksRecorded < weeks.length && <> · <span className="num">{r.weeksRecorded}/{weeks.length}</span> أسابيع</>}</small>
          </li>
        ))}
      </ul>
      <div className="table-wrap mr-table">
        <table className="report">
          <thead><tr><th>الرقم</th><th>الاسم</th><th>ما وصل إليه في الحفظ</th><th>في المراجعة</th><th>مجموع الغياب</th><th>مجموع العذر</th><th>آخر تقدير</th><th>الأسابيع</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.studentId}>
                <td className="num">{r.studentId}</td><td>{r.fullName}</td>
                <td>{r.hifz ? rangeText(r.hifz) : "—"}</td><td>{r.weeksRecorded ? rangeText(r.review) : "—"}</td>
                <td className="num" data-tone={r.absenceTotal ? "warn" : undefined}>{r.absenceTotal}</td>
                <td className="num">{r.excuseTotal}</td><td>{grade(r.lastGrade)}</td>
                <td className="num">{r.weeksRecorded}/{weeks.length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {decider && (
        <div className="decide-bar no-print">
          {canApprove && <button className="btn btn-primary" disabled={busy || !online} onClick={() => act("approve")}>{online ? "اعتمدي التقرير" : "الاعتماد يحتاج اتصالاً"}</button>}
          {canReturn && <button className="btn btn-quiet" disabled={busy || !online} onClick={() => setReturning(true)}>أعيديه</button>}
        </div>
      )}
      <Paper doc={{
        title: "التقرير الشهري للحلقة", sub: `شهر ${monthLabel(month)}`,
        info: [["الفرع", data.branchName], ["الحلقة", data.circleName], ["المعلم", data.teacherName],
          ["الحالة", data.managerApproved ? `معتمد من ${data.managerApproved.by}` : statusLabel(data.status, month)],
          ["الأسابيع الناقصة", data.report.missingWeeks.length ? data.report.missingWeeks.map((w) => weekLabel(w).replace("أسبوع ", "")).join("، ") : "لا يوجد"],
          ["عدد الطلاب", data.report.rows.length]],
        ...numbered({
          columns: ["اسم الطالب", ...fromToColumns("آخر الحفظ"), ...fromToColumns("آخر المراجعة"), { group: "مجموع الأيام", title: "غياب" }, { group: "مجموع الأيام", title: "عذر" }, "آخر تقدير", "الأسابيع المسجلة"],
          rows: data.report.rows.map((r) => [r.fullName, ...placeCells(r.hifz, "—"), ...placeCells(r.review, r.weeksRecorded ? undefined : "—"),
            r.absenceTotal, r.excuseTotal, grade(r.lastGrade), `${r.weeksRecorded} من ${data.report.weeks.length}`]),
        }),
        summary: `مجموع الغياب: ${data.report.rows.reduce((n, r) => n + r.absenceTotal, 0)}     مجموع العذر: ${data.report.rows.reduce((n, r) => n + r.excuseTotal, 0)}`,
        signatures: SIGN_ALL,
      }} />
      {data.frozen && <p className="meta">نسخة مجمّدة يوم الاعتماد: لا تتغير بعده.</p>}
      <Sheet open={returning} title="إعادة التقرير إلى المشرف" onClose={() => setReturning(false)}
        footer={<><button className="btn btn-quiet" onClick={() => setReturning(false)}>إلغاء</button>
          <button className="btn btn-primary" disabled={busy || !note.trim() || !online} onClick={() => act("return", { note })}>أعيديه بالملاحظة</button></>}>
        <label className="field">
          <span>ما الذي يحتاج تصحيحاً؟</span>
          <textarea className="input" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)}
            placeholder="مثل: غياب الأسبوع الثاني غير مطابق للدفتر" />
        </label>
      </Sheet>
    </div>
  );
}
