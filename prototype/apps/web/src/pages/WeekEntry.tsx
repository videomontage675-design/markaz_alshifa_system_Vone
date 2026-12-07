// الإدخال الأسبوعي (ق-03، ق-05، ق-06، ق-13): بطاقة لكل طالب تأتي بالمتوقع، ولمسة تؤكدها، و«غيّر» يفتحها في مكانها.
// كل لمسة تُحفظ على الجهاز فوراً، والرفع يمر بالطابور فيعمل دون اتصال. وما رُفع صار للعرض فقط (R16).
import { useEffect, useMemo, useRef, useState } from "react";
import {
  canSubmit, compareProgress, currentWeekStart, EDIT_FIELD_LABELS, exceptionsSummary, shortNames, unitLabel, validateWeeklyEntry, weekLabel, weekRoster,
  type Bootstrap, type CircleDTO, type Issue, type Range, type StoredRecord, type StudentDTO, type SubmissionDTO, type WeeklyEntry,
} from "@alshifa/domain";
import { dismissFailed, enqueue, refresh, useSync } from "../lib/sync";
import { loadDraft, saveDraft, type Draft, type OutboxItem } from "../lib/store";
import { daysPhrase, rangeText, spanText } from "../lib/format";
import { expectedFor, hifzAt, hifzChoices, missedDays, notesOf, READY_NOTES, reviewAt, reviewChoices, toggleNote, withMissed } from "../lib/entry";
import { branchOf, isFinalRejection, nextTask } from "../lib/tasks";
import { go, href } from "../lib/router";
import { Notice, NumberChips, Segmented, Sheet } from "../components/ui";
import { RangeEditor } from "../components/RangePicker";
import { Star } from "../components/Star";
import { absenceText, reachedText, WeekSummary } from "../components/WeekSummary";
import { WeekReport } from "./Reports";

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
interface Row {
  s: StudentDTO;
  name: string;
  history: StoredRecord[];
  /** موضعه قبل هذا الأسبوع: آخر أسبوع، أو الكشف الأول */
  before: Range | null;
  expected: WeeklyEntry;
  entry: WeeklyEntry;
  issues: Issue[];
  valid: boolean;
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
  const [open, setOpen] = useState<number | null>(null);
  const [details, setDetails] = useState<number | null>(null);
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
      const expected = expectedFor(s, history, meetingDays);
      return { s, name: names.get(s.id)!, history, before: history[0]?.hifz ?? s.baseline, expected, initial: uploaded ?? expected };
    });
  }, [data, circleId, week, submission, meetingDays]);

  const rows = useMemo<Row[]>(() => base.map(({ initial, ...r }) => {
    const entry = draft?.entries[r.s.id] ?? initial;
    const issues = validateWeeklyEntry(entry, { meetingDays, gradeCodes, direction: r.s.direction, previousHifz: r.history[0]?.hifz ?? null });
    const valid = canSubmit(issues);
    // كشف أُعيد فتحه: كله مؤكد من قبل، ويُصحَّح منه موضع الخطأ
    const done = valid && (draft?.done[r.s.id] ?? Boolean(submission));
    return { ...r, entry, issues, valid, done, fullyAbsent: missedDays(entry) >= meetingDays };
  }), [base, draft, meetingDays, gradeCodes, submission]);

  if (!draft) return <p className="sub">جارٍ تجهيز الكشف…</p>;
  const left = rows.filter((r) => !r.done);
  const showReview = reviewing && rows.length > 0 && !left.length;

  const change = (patch: { id: number; entry: WeeklyEntry; done: boolean }) => {
    const next: Draft = { ...draft, entries: { ...draft.entries, [patch.id]: patch.entry }, done: { ...draft.done, [patch.id]: patch.done } };
    setDraft(next);
    saveDraft(next).then(() => setSaveFailed(false), () => setSaveFailed(true));
  };
  const edit = (r: Row, entry: WeeklyEntry) => change({ id: r.s.id, entry, done: true });
  /** التأكيد يثبّت ما ظهر على البطاقة، فلا يتغير إن تغيّر المتوقع بعده */
  const confirm = (r: Row, done: boolean) => change({ id: r.s.id, entry: r.entry, done });

  async function send() {
    if (sending.current) return;
    sending.current = true;
    try {
      await enqueue({
        idempotencyKey: crypto.randomUUID(), circleId, weekStart: week, meetingDays,
        records: rows.map((r) => ({ studentId: r.s.id, ...r.entry })),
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

  const chosen = rows.find((r) => r.s.id === details);
  const asked = submission?.editRequest?.status === "allowed" ? submission.editRequest.fields : null;
  const jump = () => {
    const el = document.getElementById(`st-${left[0]?.s.id}`);
    el?.scrollIntoView({ block: "center" });
    el?.querySelector("button")?.focus({ preventScroll: true });
  };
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
        ? <p className="entry-hint"><b>الكشف مفتوح للتعديل.</b> {asked && <>موضع الخطأ: {asked.map((f) => EDIT_FIELD_LABELS[f]).join("، ")}. </>}المس «غيّر» عند {w("الطالب", "الطالبة")}، ثم ارفع الكشف من جديد.</p>
        : rows.length > 0 && <p className="entry-hint">كتبنا المتوقع لكل {w("طالب", "طالبة")}. <b>صحيح؟ المس البطاقة.</b> مختلف أو {w("غاب", "غابت")}؟ المس «غيّر».</p>}

      <ol className="st-cards" aria-label={`${w("طلاب", "طالبات")} الحلقة بترتيب الدفتر`}>
        {rows.map((r, i) => (
          <Card key={r.s.id} r={r} n={i + 1} female={female} meetingDays={meetingDays} grades={data.grades} isOpen={open === r.s.id}
            onTap={() => (r.valid ? confirm(r, !r.done) : setOpen(r.s.id))}
            onToggle={() => setOpen(open === r.s.id ? null : r.s.id)}
            onEdit={(e) => edit(r, e)}
            onClose={() => { confirm(r, true); setOpen(null); }}
            onDetails={() => setDetails(r.s.id)} />
        ))}
      </ol>
      {!rows.length && <Notice>لا {w("طلاب", "طالبات")} في هذه الحلقة لهذا الأسبوع. <a href={href(`circle/${circleId}`)}>أضف {w("طالباً", "طالبة")}</a></Notice>}

      <Sheet open={Boolean(chosen)} title={chosen?.name ?? ""} onClose={() => setDetails(null)}
        footer={<button type="button" className="btn btn-primary btn-big" onClick={() => setDetails(null)}>تم</button>}>
        {chosen && <Details key={chosen.s.id} r={chosen} grades={data.grades} onEdit={(e) => edit(chosen, e)} />}
      </Sheet>

      {rows.length > 0 && (
        <div className="actionbar">
          {left.length ? (
            <button type="button" className="entry-left" onClick={jump}>
              <span role="status">بقي <b className="num">{left.length}</b> من <b className="num">{rows.length}</b></span>
              <span className="bar" aria-hidden><span style={{ inlineSize: `${100 - (left.length / rows.length) * 100}%` }} /></span>
            </button>
          ) : <a className="btn btn-primary btn-big" href={href(`week/${circleId}/${week}/review`)}>انتهيت، راجع الكشف</a>}
        </div>
      )}
    </>
  );
}

function hifzText(r: Row, female: boolean): string {
  const { hifz } = r.entry;
  if (!hifz || !r.before || compareProgress(r.before, hifz, r.s.direction) !== "same") return reachedText(r.entry, r.s.direction);
  // الجزء طويل: بقاؤه فيه ليس توقفاً
  return hifz.unit === "juz" ? reachedText(r.entry, r.s.direction) : female ? "لم تتقدّم" : "لم يتقدّم";
}

const PROBLEMS: Partial<Record<Issue["code"], string>> = {
  HIFZ_REQUIRED: "اختر الحفظ.",
  GRADE_INVALID: "اختر التقدير.",
  HIFZ_REGRESSED: "الحفظ أقل من الأسبوع السابق. أكّد ذلك من «تفاصيل أخرى».",
};

function Card({ r, n, female, meetingDays, grades, isOpen, onTap, onToggle, onEdit, onClose, onDetails }: {
  r: Row; n: number; female: boolean; meetingDays: number; grades: Bootstrap["grades"]; isOpen: boolean;
  onTap: () => void; onToggle: () => void; onEdit: (e: WeeklyEntry) => void; onClose: () => void; onDetails: () => void;
}) {
  const { entry: e, s } = r;
  const w = (m: string, f: string) => (female ? f : m);
  const missed = missedDays(e);
  const excused = e.excuseDays > 0 && e.absenceDays === 0;
  const problem = r.issues[0] && (PROBLEMS[r.issues[0].code] ?? r.issues[0].message);
  const isNew = !r.history.length;
  const hide = r.fullyAbsent && e.hifz !== null;

  return (
    <li id={`st-${s.id}`} className="st-card" data-done={r.done} data-absent={missed > 0} data-open={isOpen}>
      <button type="button" className="st-yes" aria-pressed={r.done} onClick={onTap}>
        <span className="st-name">
          <b><span className="num">{n}.</span> {r.name}{r.done && <span aria-hidden> ✓</span>}</b>
          {s.status === "dropout" && <small>{w("منقطع", "منقطعة")}</small>}
          {missed > 0 && <small>{absenceText(e, female)}</small>}
        </span>
        {!hide && (
          <span className="st-facts">
            <span><small>الحفظ</small><b>{hifzText(r, female)}</b></span>
            <span><small>المراجعة</small><b>{spanText(e.review, w("لم يراجع", "لم تراجع"))}</b></span>
          </span>
        )}
        {problem && !isOpen && <span className="st-problem">{isNew ? w("طالب جديد: حدّد حفظه وتقديره", "طالبة جديدة: حدّد حفظها وتقديرها") : problem}</span>}
      </button>
      <button type="button" className="st-alt" aria-expanded={isOpen} aria-label={`${isOpen ? "إغلاق" : "غيّر"}، ${r.name}`} onClick={onToggle}>{isOpen ? "إغلاق" : "غيّر"}</button>

      {isOpen && (
        <div className="st-edit">
          {!hide && <Positions r={r} female={female} onEdit={onEdit} />}
          {isNew && <GradePicker entry={e} grades={grades} onEdit={onEdit} />}
          <div className="st-days-field" role="group" aria-label="عدد أيام الغياب">
            <div className="st-days-head">
              <b>عدد أيام الغياب</b>
              {missed > 0 && <button type="button" className="chip chip-text" data-on={excused} aria-pressed={excused}
                onClick={() => onEdit(withMissed(e, missed, !excused, meetingDays, s, r.history))}>بعذر</button>}
            </div>
            <div className="st-days">
              {Array.from({ length: meetingDays + 1 }, (_, d) => (
                <button key={d} type="button" className="chip num" data-on={missed === d} data-tone={d ? "error" : undefined} aria-pressed={missed === d}
                  onClick={() => onEdit(withMissed(e, d, excused && d > 0, meetingDays, s, r.history))}>{d}</button>
              ))}
            </div>
          </div>
          {problem && <p className="field-error" role="status">{problem}</p>}
          <div className="st-foot">
            <button type="button" className="btn btn-primary" disabled={!r.valid} onClick={onClose}>تم</button>
            <button type="button" className="btn btn-quiet" onClick={onDetails}>تفاصيل أخرى</button>
          </div>
        </div>
      )}
    </li>
  );
}

/** الحفظ والمراجعة: أين وصل؟ من قائمة، أو «التالية» بلمسة. */
function Positions({ r, female, onEdit }: { r: Row; female: boolean; onEdit: (e: WeeklyEntry) => void }) {
  const { entry: e, s, before } = r;
  const w = (m: string, f: string) => (female ? f : m);
  const hifz = hifzChoices(e.hifz, before, s.direction);
  const review = reviewChoices(e.review, r.expected.review, e.hifz, s.direction);
  const setHifz = (v: number) => onEdit({ ...e, hifz: hifzAt(hifz, before, v, s.direction), regressionConfirmed: false });
  const setReview = (v: number | null) => onEdit({ ...e, review: v === null ? null : reviewAt(review, v) });
  const after = (list: number[], v: number | null): number | undefined => list[v === null ? 0 : list.indexOf(v) + 1];
  const next = (label: string, unit: string, to: number | undefined, set: (v: number) => void) => (
    <button type="button" className="chip" disabled={to === undefined} onClick={() => set(to!)}
      aria-label={`${label}: ${unit === "surah" ? "السورة التالية" : "الجزء التالي"}`}>{unit === "surah" ? "التالية" : "التالي"}</button>
  );
  return (
    <>
      <div className="st-ctl">
        <p><b>الحفظ</b>{hifz.from !== null && <>من {unitLabel(hifz.unit, hifz.from)}</>}</p>
        <select className="input" aria-label="وصل في الحفظ إلى" value={hifz.value ?? ""} onChange={(x) => setHifz(Number(x.target.value))}>
          {hifz.value === null && <option value="" disabled>اختر</option>}
          {hifz.from !== null && <option value={hifz.from}>{w("لم يتقدّم", "لم تتقدّم")}</option>}
          {hifz.list.map((x) => <option key={x} value={x}>{unitLabel(hifz.unit, x)}</option>)}
        </select>
        {next("الحفظ", hifz.unit, after(hifz.list, hifz.value), setHifz)}
      </div>
      <div className="st-ctl">
        <p><b>المراجعة</b>من {unitLabel(review.unit, review.from)}</p>
        <select className="input" aria-label="وصل في المراجعة إلى" value={review.value ?? ""} onChange={(x) => setReview(x.target.value ? Number(x.target.value) : null)}>
          <option value="">{w("لم يراجع", "لم تراجع")}</option>
          {review.list.map((x) => <option key={x} value={x}>{unitLabel(review.unit, x)}</option>)}
        </select>
        {next("المراجعة", review.unit, after(review.list, review.value), setReview)}
      </div>
    </>
  );
}

const GradePicker = ({ entry, grades, onEdit }: { entry: WeeklyEntry; grades: Bootstrap["grades"]; onEdit: (e: WeeklyEntry) => void }) => (
  <div className="grade">
    <span className="chips-label">التقدير</span>
    <Segmented label="التقدير" value={entry.grade || null} options={grades.map((g) => ({ value: g.code, label: g.label }))} onChange={(grade) => onEdit({ ...entry, grade })} />
  </div>
);

/** الحالات النادرة: تغيير التقدير، ومدى آخر للحفظ أو المراجعة، وعذر بعض الأيام، وملاحظة. */
function Details({ r, grades, onEdit }: { r: Row; grades: Bootstrap["grades"]; onEdit: (e: WeeklyEntry) => void }) {
  const { entry: e } = r;
  const missed = missedDays(e);
  const regressed = e.regressionConfirmed || r.issues.some((i) => i.code === "HIFZ_REGRESSED");
  return (
    <div className="editor">
      <GradePicker entry={e} grades={grades} onEdit={onEdit} />
      <div className="grade" role="group" aria-label="ملاحظة">
        <span className="chips-label">ملاحظة</span>
        <div className="chips">
          {READY_NOTES.map((n) => {
            const on = notesOf(e.note).includes(n);
            return <button key={n} type="button" className="chip chip-text" data-on={on} aria-pressed={on} onClick={() => onEdit({ ...e, note: toggleNote(e.note, n) })}>{n}</button>;
          })}
        </div>
        <input className="input" maxLength={200} aria-label="نص الملاحظة" placeholder="أو اكتب ملاحظة" value={e.note ?? ""} onChange={(x) => onEdit({ ...e, note: x.target.value })} />
      </div>
      {missed > 1 && <NumberChips label={`كم يوماً بعذر، من ${daysPhrase(missed)}؟`} value={e.excuseDays} max={missed}
        onChange={(n) => onEdit({ ...e, excuseDays: n, absenceDays: missed - n })} />}
      <RangeEditor label="المراجعة: من وإلى" value={e.review} allowNone onChange={(review) => onEdit({ ...e, review })} />
      <RangeEditor label="الحفظ: من وإلى" value={e.hifz} onChange={(hifz) => onEdit({ ...e, hifz, regressionConfirmed: false })} />
      {regressed && (
        <label className="confirm">
          <input type="checkbox" checked={e.regressionConfirmed === true} onChange={(x) => onEdit({ ...e, regressionConfirmed: x.target.checked })} />
          الحفظ أقل من الأسبوع السابق ({rangeText(r.history[0]?.hifz)}). أؤكد أن هذا صحيح.
        </label>
      )}
    </div>
  );
}

// ═══ «هل هذا صحيح؟» ══════════════════════════════════════════════

function Review({ rows, female, meetingDays, gradeCodes, onSend }: {
  rows: Row[]; female: boolean; meetingDays: number; gradeCodes: string[]; onSend: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const stalled = new Set(exceptionsSummary(
    rows.map((r) => ({ studentId: r.s.id, name: r.name, direction: r.s.direction, entry: r.entry, history: r.history })), { meetingDays, gradeCodes }).stalled);
  return (
    <>
      <h1>هل هذا صحيح؟</h1>
      <WeekSummary female={female} rows={rows.map((r) => ({
        id: r.s.id, name: r.name, direction: r.s.direction, entry: r.entry, before: r.before, fullyAbsent: r.fullyAbsent, stalled: stalled.has(r.s.id),
      }))} />
      <div className="actionbar">
        <p className="actionbar-note">بعد الرفع لا يمكنك التعديل.</p>
        <button className="btn btn-primary btn-big" disabled={busy} onClick={() => { setBusy(true); void onSend().finally(() => setBusy(false)); }}>نعم، ارفع الكشف</button>
      </div>
    </>
  );
}
