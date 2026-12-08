// التقارير: الأسبوعي للحلقة (ق-13)، والشهري المستنبط واعتماده (ق-11)، وتقرير الداعمين (ق-12).
// التصدير: Excel من الخادم، وPDF بالطباعة من المتصفح («حفظ بصيغة PDF») فتظهر العربية سليمة.
import { useEffect, useState } from "react";
import {
  currentMonth, currentWeekStart, EDIT_FIELD_LABELS, EDIT_FIELDS, fromToColumns, isMonthOver, MONTHLY_STATUS_LABELS, monthLabel, numbered, placeCells, previousMonth,
  SIGN_ALL, SIGN_MANAGER, weekLabel, weeksOfMonth,
  type EditField, type MonthlyDTO, type MonthlyListItem, type StoredRecord, type SubmissionDTO, type SupportersReportDTO, type WeeklyEntry,
} from "@alshifa/domain";
import type { User } from "../lib/api";
import { api, download, errorText } from "../lib/api";
import { useFetch } from "../lib/useFetch";
import { applySubmission, dismissFailed, refresh, useSync } from "../lib/sync";
import { isFinalRejection } from "../lib/tasks";
import { countNoun, dateTime, pct, rangeText, shortStamp, spanText } from "../lib/format";
import { absenceChip, sheetTotals } from "../lib/sheet";
import { href } from "../lib/router";
import { Badge, Empty, Notice, PageHead, Sheet, SubTabs } from "../components/ui";
import { NavIcon } from "../components/Icon";
import { Paper } from "../components/Paper";
import { Share } from "../components/Share";
import { absenceText } from "../components/WeekSummary";
import { SupervisorReportTabs } from "./Supervisor";

const months = (n: number) => {
  const out = [previousMonth(currentMonth())];
  while (out.length < n) out.push(previousMonth(out.at(-1)!));
  return [currentMonth(), ...out];
};
const printPage = () => window.print();
const Stale = ({ at }: { at: string | null }) => (at ? <Notice>دون اتصال: هذه آخر نسخة محفوظة ({shortStamp(at)}).</Notice> : null);

// ═══ التقرير الأسبوعي للحلقة (ق-13) ═════════════════════════════

/**
 * الكشف بعد رفعه: عرض وطباعة فقط (R16). المصدر: ما ينتظر الإرسال من الجهاز، ثم الخادم، ثم آخر بيانات في الجهاز.
 * ومنه يطلب المشرف التعديل إن وجد خطأ (R20).
 * الشكل (اختاره صاحب المشروع): بطاقة ملخص، ثم الأفعال، ثم سطر لكل طالب يُفتح باللمس. والجدول للطباعة.
 */
export function WeekReport({ circleId, week, supervisor = false }: { circleId: number; week: string; supervisor?: boolean }) {
  const { data: boot, outbox } = useSync();
  const inBox = outbox.find((i) => i.cmd.circleId === circleId && i.cmd.weekStart === week);
  const queued = inBox && !inBox.failed ? inBox : undefined;
  const { data: server, error, staleAt } = useFetch<{
    circle: { id: number; name: string; branchName: string; teacherName: string };
    submission: SubmissionDTO | null; records: StoredRecord[]; names: Record<number, string>;
  }>(queued ? null : `/weeks/${circleId}/${week}`);
  const [msg, setMsg] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const local = boot?.submissions.find((s) => s.circleId === circleId && s.weekStart === week);
  // الخادم أحدث من الجهاز (ردّت المديرة مثلاً): نحدّث الجهاز ليُفتح الكشف فيه
  const behind = supervisor && !staleAt && server?.submission && local
    && (server.submission.locked !== local.locked || server.submission.revision > local.revision);
  useEffect(() => { if (behind) void refresh(); }, [behind]);

  const circle = boot?.circles.find((c) => c.id === circleId);
  // بيانات الجهاز تسبق النسخة المخبأة بعد رفع جديد أو طلب تعديل
  const s = queued ? null : local && (!server?.submission || staleAt || local.revision >= server.submission.revision) ? local : server?.submission ?? null;
  const fresh = server?.submission && s && server.submission.revision === s.revision;
  const records: (WeeklyEntry & { studentId: number })[] = queued ? queued.cmd.records
    : (fresh ? server.records : (boot?.records ?? []).filter((r) => r.circleId === circleId && r.weekStart === week))
      .map((r) => ({ ...r, note: r.note ?? "" }));
  const order = new Map((boot?.students ?? []).map((x) => [x.id, x.notebookOrder]));
  if (!fresh) records.sort((a, b) => (order.get(a.studentId) ?? 0) - (order.get(b.studentId) ?? 0));
  const name = (id: number) => server?.names?.[id] ?? boot?.students.find((x) => x.id === id)?.fullName ?? "—";
  const grade = (c: string) => boot?.grades.find((g) => g.code === c)?.label ?? c;

  if (!circle && !server) return error ? <Notice tone="error">{error}</Notice> : <p className="sub">جارٍ التحميل…</p>;
  const title = circle?.name ?? server!.circle.name;
  const branch = boot?.branches.find((b) => b.id === circle?.branchId)?.name ?? server?.circle.branchName;
  const teacher = boot?.teachers.find((t) => t.id === circle?.teacherId)?.fullName ?? server?.circle.teacherName;
  const meetingDays = queued?.cmd.meetingDays ?? s?.meetingDays ?? 0;
  const req = s?.editRequest;
  const fieldsOf = (f: EditField[]) => f.map((x) => EDIT_FIELD_LABELS[x]).join("، ");

  const female = circle?.gender === "female";
  const totals = sheetTotals(records, meetingDays);
  const open = supervisor && s && !s.locked;
  const state = queued ? "بانتظار الإرسال" : !s?.locked ? "مفتوح للتعديل" : req?.status === "pending" ? "طُلب تعديله" : "✓ رُفع الكشف";
  const origin = s ? <>رُفع {dateTime(s.submittedAt)} بواسطة {s.submittedBy}{s.revision > 1 && ` (بعد التعديل، النسخة ${s.revision})`} · </> : "لم يُرسل بعد · ";
  const days = <>أيام الانعقاد <span className="num">{meetingDays}</span></>;

  return (
    <div className="narrow sheet-view">
      <PageHead back={href(supervisor ? `sheets/${week}` : circle ? `branch/${circle.branchId}` : "")} stepBack={!supervisor} title={`كشف ${title}`}
        sub={<>{weekLabel(week)} · فرع {branch} · {teacher}</>} />
      {inBox && isFinalRejection(inBox) && (
        <Notice tone="error">لم يُقبل ما رفعته من هذا الجهاز: {inBox.failed!.message} وهذا هو الكشف المرفوع.
          <button className="btn btn-quiet btn-sm" onClick={() => dismissFailed(inBox.cmd, true)}>فهمت</button></Notice>
      )}
      {msg && <Notice tone="error">{msg}</Notice>}
      {queued && <Notice tone="warn">حُفظ هذا الكشف على جهازك، وسيُرسل وحده حين يتوفر الاتصال.</Notice>}
      {/* الحال المعتاد «رُفع» في البطاقة، فلا تنبيه له */}
      {supervisor && s && (
        !s.locked ? <Notice tone="warn">هذا الكشف مفتوح للتعديل. عدّله ثم ارفعه من جديد.</Notice>
          : req?.status === "pending" ? <Notice tone="warn">أُرسل طلب التعديل إلى المديرة، لتصحيح: {fieldsOf(req.fields)}. سيصلك إشعار بردّها.</Notice>
            : req?.status === "denied" && <Notice>لم توافق المديرة على التعديل. الكشف باقٍ كما رفعته.</Notice>
      )}
      {!s && !queued ? (error ? <Notice tone="error">{error}</Notice> : !server ? <p className="sub">جارٍ التحميل…</p> : <Empty>لم ترفع هذه الحلقة {weekLabel(week)} بعد.</Empty>) : (
        <>
          {records.length > 0 && (
            <section className="week-card no-print" aria-label="ملخص الكشف">
              <p className="week-name">{state}</p>
              <dl className="sheet-totals">
                <div><dt>الحضور</dt><dd className="num">{pct(s?.attendanceRate ?? totals.rate, "—")}</dd></div>
                <div><dt>{female ? "طالبة" : "طالب"}</dt><dd className="num">{totals.students}</dd></div>
                <div><dt>{female ? "غبن" : "غابوا"}</dt><dd className="num">{totals.missed}</dd></div>
              </dl>
            </section>
          )}
          {/* الأفعال قبل القائمة: لا ينزل المشرف إلى آخر الكشف ليطبعه أو ليطلب تعديله */}
          <div className="sheet-actions no-print">
            {open && <a className="btn btn-primary" href={href(`week/${circleId}/${week}`)}>عدّل الكشف</a>}
            <button type="button" className="btn btn-quiet" disabled={!records.length} onClick={printPage}><NavIcon name="print" />طباعة</button>
            {supervisor && s?.locked && req?.status !== "pending" && <button type="button" className="btn btn-quiet" onClick={() => setAsking(true)}><NavIcon name="pen" />اطلب التعديل</button>}
          </div>
          {records.length ? (
            <>
              {/* على الشاشة: سطر لكل طالب بترتيب الدفتر، وتفاصيله باللمس */}
              <ol className="sheet-rows no-print">
                {records.map((r, i) => {
                  const chip = absenceChip(r, meetingDays, female);
                  return (
                    <li key={r.studentId}>
                      <details>
                        <summary>
                          <span className="ec-n num">{i + 1}</span>
                          <span className="sr-name"><b>{name(r.studentId)}</b><small>{spanText(r.hifz, "لا حفظ")}</small></span>
                          {chip && <span className="badge sr-closed" data-tone="warn">{chip}</span>}
                          <span className="badge sr-opened">{grade(r.grade)}</span>
                        </summary>
                        <dl>
                          <div><dt>الحفظ</dt><dd>{spanText(r.hifz, "لا حفظ")}</dd></div>
                          <div><dt>المراجعة</dt><dd>{spanText(r.review, "لا مراجعة")}</dd></div>
                          <div><dt>الغياب</dt><dd>{chip ? absenceText(r, female) : female ? "لم تغب" : "لم يغب"}</dd></div>
                          {r.note && <div><dt>ملاحظة</dt><dd>{r.note}</dd></div>}
                        </dl>
                      </details>
                    </li>
                  );
                })}
              </ol>
              <Paper doc={{
                title: "التقرير الأسبوعي للحلقة", sub: `${weekLabel(week)} ${week.slice(0, 4)}`,
                info: [["الفرع", branch ?? "—"], ["الحلقة", title], ["المعلم", teacher ?? "—"],
                  ["أيام الانعقاد", meetingDays], ["عدد الطلاب", totals.students], ["الرفع", s ? `${dateTime(s.submittedAt)}، ${s.submittedBy}` : "لم يُرسل بعد"]],
                ...numbered({
                  columns: ["اسم الطالب", ...["حضور", "غياب", "عذر"].map((t) => ({ group: "الحضور", title: t })), ...fromToColumns("الحفظ"), ...fromToColumns("المراجعة"), "التقدير", "ملاحظة"],
                  rows: records.map((r) => [name(r.studentId), Math.max(0, meetingDays - r.absenceDays - r.excuseDays), r.absenceDays, r.excuseDays,
                    ...placeCells(r.hifz, "—"), ...placeCells(r.review), grade(r.grade), r.note ?? ""]),
                }),
                summary: `مجموع الغياب: ${records.reduce((n, r) => n + r.absenceDays, 0)}     مجموع العذر: ${records.reduce((n, r) => n + r.excuseDays, 0)}     نسبة الحضور: ${pct(s?.attendanceRate ?? totals.rate, "—")}`,
                signatures: SIGN_ALL,
              }} />
            </>
          ) : error || staleAt ? <Notice tone="error">أسماء هذا الكشف ليست على جهازك. افتحه حين يتوفر الاتصال.</Notice> : <p className="sub">جارٍ التحميل…</p>}
          <footer className="sheet-origin no-print">
            <p className="meta">{origin}{days}</p>
            {s && <button className="link" onClick={() => download(`/weeks/${circleId}/${week}/export.xlsx`).catch((e) => setMsg(errorText(e)))}>تنزيل الكشف بصيغة Excel</button>}
          </footer>
        </>
      )}
      <AskEdit open={asking} onClose={() => setAsking(false)} circleId={circleId} week={week} />
    </div>
  );
}

function AskEdit({ open, onClose, circleId, week }: { open: boolean; onClose: () => void; circleId: number; week: string }) {
  const [fields, setFields] = useState<EditField[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    setBusy(true); setError(null);
    try {
      const r = await api<{ submission: SubmissionDTO }>(`/weeks/${circleId}/${week}/edit-request`, { body: { fields } });
      applySubmission(r.submission);
      setFields([]);
      onClose();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={open} title="أين الخطأ؟" onClose={() => { setError(null); onClose(); }}
      footer={<button className="btn btn-primary btn-big" disabled={busy || !fields.length} onClick={send}>{busy ? "جارٍ الإرسال…" : "أرسل الطلب إلى المديرة"}</button>}>
      <p className="sub">اختر واحداً أو أكثر، ليصل إلى المديرة مع الطلب.</p>
      <div className="ask-grid">
        {EDIT_FIELDS.map((f) => {
          const on = fields.includes(f);
          return <button key={f} type="button" className="chip chip-text" data-on={on} aria-pressed={on}
            onClick={() => setFields(on ? fields.filter((x) => x !== f) : [...fields, f])}>{EDIT_FIELD_LABELS[f]}</button>;
        })}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </Sheet>
  );
}

// ═══ التقارير الشهرية: القائمة (ق-11) ════════════════════════════

const STATUS_TONE = { draft: "warn", approved: "ok", returned: "error" } as const;

/** التقرير يُستخرج وحده (R21): المشرف يصحّح ما أُعيد إليه فقط. وقائمة المديرة في ManagerReports.tsx. */
const isMyTurn = (role: User["role"], i: MonthlyListItem) => role === "supervisor" && i.status === "returned";
const statusLabel = (status: MonthlyListItem["status"], month: string) => (status === "draft" && !isMonthOver(month) ? "لم ينتهِ الشهر" : MONTHLY_STATUS_LABELS[status]);

export function MonthlyList({ month: m, user }: { month?: string; user: User }) {
  const month = m ?? previousMonth(currentMonth());
  const { data, error, staleAt } = useFetch<{ items: MonthlyListItem[] }>(`/monthly?month=${month}`);
  const items = data?.items ?? [];
  const mine = items.filter((i) => isMyTurn(user.role, i));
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
      {user.role === "supervisor" && <SupervisorReportTabs current="monthly" />}
      <div className="week-picker" role="radiogroup" aria-label="الشهر">
        {months(4).map((x) => (
          <a key={x} role="radio" aria-checked={x === month} data-on={x === month} href={href(`monthly/${x}`)}>{monthLabel(x)}</a>
        ))}
      </div>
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
  const canApprove = user.role === "manager" && data.status !== "approved" && data.monthOver && !empty;
  const canReturn = user.role === "manager" && data.status !== "returned" && data.monthOver && !empty;
  const canFix = user.role === "supervisor" && data.status !== "approved";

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

