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
  const { data: boot } = useSync();
  const { data, setData, error, staleAt } = useFetch<MonthlyDTO>(`/monthly/${circleId}/${month}`);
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
  const empty = data.report.missingWeeks.length === data.report.weeks.length;
  const canApprove = can(user, "monthly.decide") && data.status !== "approved" && data.monthOver && !empty;
  const canReturn = can(user, "monthly.decide") && data.status !== "returned" && data.monthOver && !empty;
  const canFix = can(user, "week.submit") && data.status !== "approved";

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
        <p className="status-line"><Badge tone={STATUS_TONE[data.status]}>{statusLabel(data.status, month)}</Badge>
          {data.managerApproved && <span className="sub">{data.managerApproved.by}، {dateTime(data.managerApproved.at)}</span>}</p>
        {data.returned && <Notice tone="error">أعادته {data.returned.by} ({dateTime(data.returned.at)}): {data.returned.note}</Notice>}
        {data.report.missingWeeks.length > 0 && (
          <Notice tone="warn">أسابيع لم تُرفع: {data.report.missingWeeks.map(weekLabel).join("، ")}.</Notice>
        )}
        {!data.monthOver && <Notice>لم ينتهِ الشهر بعد. يُستخرج التقرير وحده من الكشوف، ويتغير مع كل كشف يُرفع.</Notice>}
        {msg && <Notice tone="error">{msg}</Notice>}
        <div className="actions-row no-print">
          {canFix && data.report.weeks.filter((w) => w <= currentWeekStart() && (data.report.missingWeeks.includes(w) || isWeekOpen(w))).map((w) => (
            <a key={w} className="btn btn-quiet" href={href(`week/${circleId}/${w}`)}>{data.report.missingWeeks.includes(w) ? "أدخل" : "عدّل"} {weekLabel(w)}</a>
          ))}
          {canApprove && <button className="btn btn-primary" disabled={busy} onClick={() => act("approve")}>اعتماد التقرير</button>}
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
          <button className="btn btn-primary" disabled={busy || !note.trim()} onClick={() => act("return", { note })}>إعادة بالملاحظة</button></>}>
        <label className="field">
          <span>ما الذي يحتاج تصحيحاً؟</span>
          <textarea className="input" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)}
            placeholder="مثل: غياب الأسبوع الثاني غير مطابق للدفتر" />
        </label>
        <p className="sub">تُفتح كشوف الشهر للمشرف ليصحّحها ويرفعها، ثم يعود التقرير إليك لاعتماده.</p>
      </Sheet>
    </>
  );
}
