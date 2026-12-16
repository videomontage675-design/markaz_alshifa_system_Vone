// الإدخال الأسبوعي (ق-03، ق-05، ق-06، ق-13): بطاقة لكل طالب كسطر الدفتر، معبأة من آخر تسميع (ADR-0008).
// «حفظ» يطويها إلى سطر وينتقل إلى التالي، ومن بقي في الأعلى دائماً.
// كل لمسة تُحفظ على الجهاز فوراً، والرفع يمر بالطابور فيعمل دون اتصال. وما رُفع صار للعرض فقط (R16).
import { useEffect, useMemo, useRef, useState } from "react";
import {
  canSubmit, compareProgress, currentWeekStart, EDIT_FIELD_LABELS, normalizeArabic, shortNames, validateWeeklyEntry, weekLabel,
  weekRoster, type Bootstrap, type CircleDTO, type Issue, type Range, type StoredRecord, type StudentDTO, type SubmissionDTO,
  type WeeklyEntry,
} from "@alshifa/domain";
import { dismissFailed, enqueue, refresh, useSync } from "../lib/sync";
import { loadDraft, saveDraft, type Draft, type OutboxItem } from "../lib/store";
import { asEntry, beforeOf, missedDays, missing, startEntry, type DraftEntry } from "../lib/entry";
import { branchOf, isFinalRejection, nextTask } from "../lib/tasks";
import { go, href } from "../lib/router";
import { Notice } from "../components/ui";
import { Star } from "../components/Star";
import { WeekReport } from "./WeekReport";
import { Card, summary } from "./week-entry/Card";
import { Review } from "./week-entry/Review";

/** البحث يظهر حين يطول الكشف فقط. */
const SEARCH_FROM = 10;

export function WeekEntry({ circleId, week, reviewing }: { circleId: number; week: string; reviewing: boolean }) {
  const { data, outbox } = useSync();
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const circle = data?.circles.find((c) => c.id === circleId);
  const submission = data?.submissions.find((s) => s.circleId === circleId && s.weekStart === week);
  const queued = outbox.find((i) => i.cmd.circleId === circleId && i.cmd.weekStart === week);

  if (!data || !circle) {
    return (
      <Notice tone="error">
        هذه الحلقة ليست في بيانات جهازك.
        <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => { setBusy(true); void refresh().finally(() => setBusy(false)); }}>
          {busy ? "جارٍ التحديث…" : "حدّث البيانات"}
        </button>
        <a href={href("circles")}>العودة إلى الحلقات</a>
      </Notice>
    );
  }
  if (sent) return <Sent circle={circle} week={week} queued={queued} onFix={() => { setSent(false); go(`week/${circleId}/${week}`); }} />;
  if ((queued && (!queued.failed || isFinalRejection(queued))) || submission?.locked) return <WeekReport circleId={circleId} week={week} supervisor />;
  return (
    <EntryForm key={submission?.revision ?? 0} data={data} circle={circle} week={week} submission={submission} failed={queued}
      reviewing={reviewing} onSend={() => setSent(true)} />
  );
}

// ═══ بعد الرفع ═══════════════════════════════════════════════════

function Sent({ circle, week, queued, onFix }: { circle: CircleDTO; week: string; queued?: OutboxItem; onFix: () => void }) {
  const { data, outbox, online } = useSync();
  useEffect(() => { window.scrollTo(0, 0); }, []);
  if (queued?.failed) {
    return (
      <section className="done" aria-live="polite">
        <h1>لم يُقبل الكشف</h1>
        <Notice tone="error">{queued.failed.message}</Notice>
        <button className="btn btn-primary btn-big" onClick={onFix}>{isFinalRejection(queued) ? "اعرض الكشف المرفوع" : "صحّح الكشف"}</button>
        <a className="btn btn-quiet btn-big" href={href("circles")}>العودة إلى الحلقات</a>
      </section>
    );
  }
  // أسبوع سابق: نعود إلى قائمته، فقد يكون شهر حلقة أخرى فيه معتمداً
  const past = week !== currentWeekStart();
  const next = past ? undefined : nextTask(data!, outbox, week);
  const branch = next && branchOf(data!, next.circle);
  return (
    <section className="done" aria-live="polite">
      <Star state={queued ? "pending" : "submitted"} />
      <h1>{queued ? "حُفظت" : "رُفعت"} {circle.name}</h1>
      {queued && <p className="sub">{online ? "جارٍ الإرسال…" : "لا يوجد اتصال الآن. سيُرسل الكشف وحده حين يعود الاتصال."}</p>}
      {next ? (
        <>
          <a className="btn btn-primary btn-big" href={href(`week/${next.circle.id}/${next.week}`)}>التالية: {next.circle.name}{branch && `، ${branch}`}</a>
          <a className="btn btn-quiet btn-big" href={href("")}>يكفي الآن</a>
        </>
      ) : <a className="btn btn-primary btn-big" href={href(past ? `at/${week}` : "")}>{past ? `العودة إلى ${weekLabel(week)}` : "انتهيت من كل الحلقات"}</a>}
    </section>
  );
}

// ═══ البطاقات ════════════════════════════════════════════════════

/** كل ما يلزم البطاقة عن طالب واحد، محسوباً من البيانات والمسودة معاً: لا حالة ناقصة إن تغيّرت القائمة. */
export interface Row {
  s: StudentDTO;
  name: string;
  history: StoredRecord[];
  /** موضعه قبل هذا الأسبوع: آخر أسبوع، أو الكشف الأول */
  before: Range | null;
  entry: DraftEntry;
  issues: Issue[];
  /** ما ينقصها لتُحفظ */
  missing: string | null;
  done: boolean;
  fullyAbsent: boolean;
}

function EntryForm({ data, circle, week, submission, failed, reviewing, onSend }: {
  data: Bootstrap; circle: CircleDTO; week: string; submission?: SubmissionDTO; failed?: OutboxItem; reviewing: boolean; onSend: () => void;
}) {
  const circleId = circle.id;
  const revision = submission?.revision ?? 0;
  // R19: أيام الانعقاد من الكشف نفسه عند تعديله
  const meetingDays = submission?.meetingDays ?? circle.meetingDays;
  const female = circle.gender === "female";
  const w = (m: string, f: string) => (female ? f : m);

  const [draft, setDraft] = useState<Draft | null>(null);
  const [tried, setTried] = useState<number | null>(null);
  /** بطاقة محفوظة فُتحت للتصحيح: تبقى في مكانها حتى تُحفظ من جديد */
  const [reopened, setReopened] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [saveFailed, setSaveFailed] = useState(false);
  const sending = useRef(false);

  useEffect(() => {
    let alive = true;
    const empty: Draft = { circleId, weekStart: week, revision, entries: {}, done: {} };
    void loadDraft(circleId, week).catch(() => undefined).then((saved) => {
      if (!alive) return;
      if (saved?.revision === revision) return setDraft(saved);
      // كشف مرفوض ضاعت مسودته: ما أُرسل هو المسودة
      if (failed) {
        return setDraft({
          ...empty,
          entries: Object.fromEntries(failed.cmd.records.map(({ studentId, ...e }) => [studentId, e])),
          done: Object.fromEntries(failed.cmd.records.map((r) => [r.studentId, true])),
        });
      }
      setDraft(empty);
    });
    return () => { alive = false; };
  }, [circleId, week, revision]); // eslint-disable-line react-hooks/exhaustive-deps

  const gradeCodes = useMemo(() => data.grades.map((g) => g.code), [data.grades]);
  const base = useMemo(() => {
    const weekRecords = data.records.filter((r) => r.weekStart === week);
    const current = data.students
      .filter((s) => s.circleId === circleId && (s.status === "regular" || s.status === "dropout"))
      .sort((a, b) => a.notebookOrder - b.notebookOrder || a.id - b.id);
    const students = weekRoster(current, weekRecords, circleId, Boolean(submission));
    const names = shortNames(students);
    return students.map((s) => {
      const history = data.records.filter((r) => r.studentId === s.id && r.weekStart < week).sort((a, b) => b.weekStart.localeCompare(a.weekStart));
      const up = submission && weekRecords.find((r) => r.studentId === s.id);
      const uploaded: WeeklyEntry | undefined = up && {
        absenceDays: up.absenceDays, excuseDays: up.excuseDays, hifz: up.hifz, review: up.review, grade: up.grade, note: up.note ?? "",
        // أكّده حين رفعه أول مرة
        regressionConfirmed: Boolean(history[0] && compareProgress(history[0].hifz, up.hifz, s.direction) === "regressed"),
      };
      return { s, name: names.get(s.id)!, history, before: beforeOf(s, history), initial: uploaded ?? startEntry(s, history, meetingDays) };
    });
  }, [data, circleId, week, submission, meetingDays]);

  const rows = useMemo<Row[]>(() => base.map(({ initial, ...r }) => {
    const entry = draft?.entries[r.s.id] ?? initial;
    const issues = validateWeeklyEntry(asEntry(entry), { meetingDays, gradeCodes, direction: r.s.direction, previousHifz: r.history[0]?.hifz ?? null });
    const lacks = missing(entry, issues, female);
    // كشف أُعيد فتحه: كله محفوظ من قبل، ويُصحَّح منه موضع الخطأ
    const done = !lacks && canSubmit(issues) && (draft?.done[r.s.id] ?? Boolean(submission));
    return { ...r, entry, issues, missing: lacks, done, fullyAbsent: missedDays(entry) >= meetingDays };
  }), [base, draft, meetingDays, gradeCodes, submission, female]);

  if (!draft) return <p className="sub">جارٍ تجهيز الكشف…</p>;
  const left = rows.filter((r) => !r.done);
  const showReview = reviewing && rows.length > 0 && !left.length;

  const change = (patch: { id: number; entry: DraftEntry; done: boolean }) => {
    const next: Draft = { ...draft, entries: { ...draft.entries, [patch.id]: patch.entry }, done: { ...draft.done, [patch.id]: patch.done } };
    setDraft(next);
    saveDraft(next).then(() => setSaveFailed(false), () => setSaveFailed(true));
  };
  /** أي تغيير يُحفظ على الجهاز فوراً، والبطاقة تنتظر «حفظ» من جديد */
  const edit = (r: Row, entry: DraftEntry) => change({ id: r.s.id, entry, done: false });
  /** إلى بطاقة الطالب، بعد أن يأخذ من حُفظ مكانه في الأسفل */
  const show = (id: number | undefined) => setTimeout(() => {
    const el = id === undefined ? null : document.getElementById(`st-${id}`);
    el?.scrollIntoView({ block: "start", behavior: "smooth" });
    el?.focus({ preventScroll: true });
  }, 60);
  const save = (r: Row) => {
    if (r.missing) return setTried(r.s.id);
    setTried(null); setReopened(null); setText("");
    change({ id: r.s.id, entry: r.entry, done: true });
    // التالي بعده في الدفتر، وإلا أول من بقي
    const at = rows.indexOf(r);
    show((rows.slice(at + 1).find((x) => !x.done) ?? left.find((x) => x !== r))?.s.id);
  };

  async function send() {
    if (sending.current) return;
    sending.current = true;
    try {
      await enqueue({
        idempotencyKey: crypto.randomUUID(), circleId, weekStart: week, meetingDays,
        records: rows.map((r) => ({ studentId: r.s.id, ...asEntry(r.entry) })),
      });
      onSend();
    } catch {
      setSaveFailed(true);
    } finally {
      sending.current = false;
    }
  }

  const bar = (
    <header className="entry-bar">
      <a href={href(showReview ? `week/${circleId}/${week}` : "circles")}>→ {showReview ? "تعديل" : "رجوع"}</a>
      <strong>{circle.name}</strong>
      <span>{weekLabel(week)}</span>
    </header>
  );
  const saveNotice = saveFailed && <Notice tone="error">تعذّر الحفظ على هذا الجهاز. أفرغ مساحة فيه، ولا تغلق الصفحة قبل الرفع.</Notice>;

  if (showReview) return <>{bar}{saveNotice}<Review rows={rows} female={female} meetingDays={meetingDays} gradeCodes={gradeCodes} onSend={send} /></>;

  const asked = submission?.editRequest?.status === "allowed" ? submission.editRequest.fields : null;
  const current = left[0]?.s.id;
  const searching = rows.length > SEARCH_FROM;
  const key = normalizeArabic(text);
  const shown = rows.filter((r) => !searching || normalizeArabic(r.s.fullName).includes(key));
  // من بقي في الأعلى، ومن حُفظ سطر في الأسفل
  const saved = shown.filter((r) => r.done || r.s.id === reopened);
  const card = (r: Row) => (
    <Card key={r.s.id} r={r} n={rows.indexOf(r) + 1} female={female} meetingDays={meetingDays} grades={data.grades}
      current={r.s.id === (reopened ?? current)} problem={tried === r.s.id ? r.missing : null} onEdit={(e) => edit(r, e)} onSave={() => save(r)} />
  );
  return (
    <>
      {bar}
      {saveNotice}
      {failed?.failed && (
        <Notice tone="error">
          لم يُقبل آخر رفع: {failed.failed.message}
          {failed.failed.details.length > 0 && <ul>{failed.failed.details.slice(0, 6).map((d, i) => <li key={i}>{d.message}</li>)}</ul>}
          <button className="btn btn-quiet btn-sm" onClick={() => dismissFailed(failed.cmd)}>فهمت</button>
        </Notice>
      )}
      {submission
        ? <p className="entry-hint"><b>الكشف مفتوح للتعديل.</b> {asked && <>موضع الخطأ: {asked.map((f) => EDIT_FIELD_LABELS[f]).join("، ")}. </>}صحّح الخطأ واضغط «حفظ»، ثم ارفع الكشف من جديد.</p>
        : null}

      {searching && <input className="input" type="search" autoComplete="off" aria-label={`بحث عن ${w("طالب", "طالبة")}`} placeholder={`بحث عن ${w("طالب", "طالبة")}…`} value={text} onChange={(e) => setText(e.target.value)} />}

      <ol className="ec-cards" aria-label={`من بقي من ${w("طلاب", "طالبات")} الحلقة`}>{shown.filter((r) => !saved.includes(r)).map(card)}</ol>
      {saved.length > 0 && (
        <section className="group">
          <h2 className="home-title">حُفظ {w("لهم", "لهن")} (<span className="num">{saved.length}</span>)</h2>
          <ol className="ec-cards">
            {saved.map((r) => (r.s.id === reopened ? card(r) : (
              <li key={r.s.id} id={`st-${r.s.id}`} className="ec-sum">
                <button type="button" aria-label={`تعديل ${r.name}`} onClick={() => { setReopened(r.s.id); show(r.s.id); }}>
                  <span className="ec-n num">{rows.indexOf(r) + 1}</span>
                  <span><b>{r.name}</b><small>{summary(r, data.grades, female)}</small></span>
                  <span aria-hidden>✓</span>
                </button>
              </li>
            )))}
          </ol>
        </section>
      )}
      {rows.length > 0 && !shown.length && <p className="sub">لا أحد بهذا الاسم.</p>}
      {!rows.length && <Notice>لا {w("طلاب", "طالبات")} في هذه الحلقة لهذا الأسبوع. <a href={href(`circle/${circleId}`)}>أضف {w("طالباً", "طالبة")}</a></Notice>}

      {rows.length > 0 && (
        <div className="actionbar">
          {left.length ? (
            <button type="button" className="entry-left" onClick={() => show(current)}>
              <span role="status">بقي <b className="num">{left.length}</b> من <b className="num">{rows.length}</b></span>
              <span className="bar" aria-hidden><span style={{ inlineSize: `${100 - (left.length / rows.length) * 100}%` }} /></span>
            </button>
          ) : <a className="btn btn-primary btn-big" href={href(`week/${circleId}/${week}/review`)}>انتهيت، راجع الكشف</a>}
        </div>
      )}
    </>
  );
}
