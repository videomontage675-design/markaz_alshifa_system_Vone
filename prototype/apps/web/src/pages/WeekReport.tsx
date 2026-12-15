// التقرير الأسبوعي للحلقة (ق-13)، وطلب تعديل أسبوع مرفوع.
// التصدير: Excel من الخادم، وPDF بالطباعة من المتصفح («حفظ بصيغة PDF») فتظهر العربية سليمة.
import { useEffect, useState } from "react";
import {
  EDIT_FIELD_LABELS, EDIT_FIELDS, fromToColumns, numbered, placeCells, SIGN_ALL, weekLabel, type EditField, type StoredRecord,
  type SubmissionDTO, type WeeklyEntry,
} from "@alshifa/domain";
import { api, download, errorText } from "../lib/api";
import { useFetch } from "../lib/useFetch";
import { applySubmission, dismissFailed, refresh, useSync } from "../lib/sync";
import { isFinalRejection } from "../lib/tasks";
import { dateTime, pct, spanText } from "../lib/format";
import { absenceChip, sheetTotals } from "../lib/sheet";
import { href } from "../lib/router";
import { Empty, Notice, PageHead, Sheet } from "../components/ui";
import { NavIcon } from "../components/Icon";
import { Paper } from "../components/Paper";
import { absenceText } from "../components/WeekSummary";
import { printPage } from "./report-parts";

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
                title: "التقرير الأسبوعي للحلقة", sub: weekLabel(week),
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
