// إعداد الأسبوع (ق-03، ق-05، ق-06، ق-13): معبأ من السابق، وعدّل ما تغيّر فقط، وراجع الاستثناءات، ثم ارفع.
// كل تعديل يُحفظ على الجهاز فوراً، والرفع يمر بالطابور فيعمل دون اتصال.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  entriesEqual, exceptionsSummary, monthOfWeek, noChangeEntry, prefillEntry, validateWeeklyEntry, weekLabel,
  type Issue, type StoredRecord, type StudentWeek, type WeeklyEntry,
} from "@alshifa/domain";
import { useSync, enqueue, dismissFailed } from "../lib/sync";
import { deleteDraft, loadDraft, saveDraft, type Draft } from "../lib/store";
import { pct, rangeText } from "../lib/format";
import { href } from "../lib/router";
import { NumberChips, Notice, PageHead, Segmented, Sheet } from "../components/ui";
import { RangeEditor } from "../components/RangePicker";
import { Star } from "../components/Star";
import { ExcelPanel } from "./ExcelPanel";

type Step = "entry" | "review" | "done";

export function WeekEntry({ circleId, week }: { circleId: number; week: string }) {
  const { data, outbox, online } = useSync();
  const circle = data?.circles.find((c) => c.id === circleId);
  const branch = data?.branches.find((b) => b.id === circle?.branchId);
  const teacher = data?.teachers.find((t) => t.id === circle?.teacherId);
  const students = useMemo(() => (data?.students ?? [])
    .filter((s) => s.circleId === circleId && (s.status === "regular" || s.status === "dropout"))
    .sort((a, b) => a.notebookOrder - b.notebookOrder || a.id - b.id), [data, circleId]);
  const history = useMemo(() => {
    const m = new Map<number, StoredRecord[]>();
    for (const r of data?.records ?? []) {
      if (r.weekStart >= week) continue;
      m.set(r.studentId, [...(m.get(r.studentId) ?? []), r]);
    }
    for (const list of m.values()) list.sort((a, b) => b.weekStart.localeCompare(a.weekStart));
    return m;
  }, [data, week]);
  const submission = data?.submissions.find((s) => s.circleId === circleId && s.weekStart === week);
  const queued = outbox.find((i) => i.cmd.circleId === circleId && i.cmd.weekStart === week);
  const gradeCodes = useMemo(() => (data?.grades ?? []).map((g) => g.code), [data]);
  const meetingDays = circle?.meetingDays ?? 1;

  const [draft, setDraft] = useState<Draft | null>(null);
  const [step, setStep] = useState<Step>("entry");
  const [open, setOpen] = useState<number | null>(null);
  const [excel, setExcel] = useState(false);
  const [more, setMore] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const saveTimer = useRef<number>(0);

  // المسودة: من الجهاز إن وُجدت، وإلا من الأسبوع المرفوع، وإلا معبأة من السابق (ق-03)
  useEffect(() => {
    if (!data || !circle) return;
    let alive = true;
    void (async () => {
      const saved = await loadDraft(circleId, week);
      const entries: Record<number, WeeklyEntry> = {};
      for (const s of students) {
        const kept = saved?.entries[s.id];
        const uploaded = data.records.find((r) => r.studentId === s.id && r.weekStart === week);
        entries[s.id] = kept ?? (uploaded
          ? { ...uploaded, note: uploaded.note ?? "" }
          : prefillEntry(history.get(s.id)?.[0], s.direction, s.baseline));
      }
      if (alive) setDraft({ circleId, weekStart: week, entries, touched: saved?.touched ?? [], updatedAt: new Date().toISOString() });
    })();
    return () => { alive = false; };
    // تُبنى مرة لكل حلقة وأسبوع وقائمة طلاب
  }, [circleId, week, students.length, Boolean(data)]); // eslint-disable-line react-hooks/exhaustive-deps

  const persist = (d: Draft) => {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => void saveDraft(d), 250);
  };
  const update = (id: number, entry: WeeklyEntry) => {
    setDraft((d) => {
      if (!d) return d;
      const next = { ...d, entries: { ...d.entries, [id]: entry }, touched: d.touched.includes(id) ? d.touched : [...d.touched, id], updatedAt: new Date().toISOString() };
      persist(next);
      return next;
    });
  };
  const noChangeAll = () => {
    setDraft((d) => {
      if (!d) return d;
      const entries = { ...d.entries };
      for (const s of students) {
        const prev = history.get(s.id)?.[0];
        if (prev) entries[s.id] = noChangeEntry(prev);
      }
      const touched = [...new Set([...d.touched, ...students.filter((s) => history.get(s.id)?.[0]).map((s) => s.id)])];
      const next = { ...d, entries, touched, updatedAt: new Date().toISOString() };
      persist(next);
      return next;
    });
    setConfirmAll(false);
  };

  const issues = useMemo(() => {
    const m = new Map<number, Issue[]>();
    if (!draft) return m;
    for (const s of students) {
      const e = draft.entries[s.id];
      if (e) m.set(s.id, validateWeeklyEntry(e, { meetingDays, gradeCodes, direction: s.direction, previousHifz: history.get(s.id)?.[0]?.hifz ?? null }));
    }
    return m;
  }, [draft, students, meetingDays, gradeCodes, history]);

  if (!data) return <p className="sub">جارٍ التحميل…</p>;
  if (!circle) return <Notice tone="error">الحلقة غير موجودة في بياناتك. حدّث البيانات أو ارجع إلى القائمة.</Notice>;
  if (!draft) return <p className="sub">جارٍ تجهيز الأسبوع…</p>;

  const locked = Boolean(submission?.locked);
  const errorCount = [...issues.values()].filter((l) => l.some((i) => i.severity === "error" || i.code === "HIFZ_REGRESSED")).length;
  const reviewed = students.filter((s) => draft.touched.includes(s.id)).length;
  const head = (
    <PageHead
      back={href("")}
      title={circle.name}
      sub={<>{weekLabel(week)} · {teacher?.fullName}</>}
      actions={step === "entry" && !locked && <button className="btn btn-quiet btn-sm" onClick={() => setMore(true)} aria-haspopup="dialog">المزيد</button>}
    />
  );

  if (locked) {
    return (
      <>
        {head}
        <Notice>هذا الأسبوع مقفل لأن تقرير {monthOfWeek(week)} اعتُمد. لتعديله تعيد المديرة التقرير إلى المشرف.</Notice>
        <a className="btn btn-quiet" href={href(`report/week/${circleId}/${week}`)}>عرض التقرير الأسبوعي</a>
      </>
    );
  }

  if (step === "done") {
    const pending = Boolean(queued && !queued.failed);
    return (
      <>
        {head}
        <section className="done" aria-live="polite">
          <Star state={pending ? "pending" : "submitted"} />
          {queued?.failed ? (
            <Notice tone="error">رفض الخادم الأسبوع: {queued.failed.message} ارجع وصحّح ثم ارفعه من جديد.</Notice>
          ) : pending ? (
            <>
              <h2>محفوظ على الجهاز، بانتظار الإرسال</h2>
              <p className="sub">{online ? "جارٍ الإرسال…" : "لا يوجد اتصال الآن. سيُرسل الأسبوع وحده عند عودة الاتصال، ولن يُكرَّر."}</p>
            </>
          ) : (
            <>
              <h2>رُفع الأسبوع</h2>
              <p className="sub">وصل إلى الإدارة مع نسبة الحضور {pct(submission?.attendanceRate)}.</p>
            </>
          )}
          <div className="actions-row">
            {!pending && !queued?.failed && <a className="btn btn-primary" href={href(`report/week/${circleId}/${week}`)}>عرض التقرير الأسبوعي</a>}
            {queued?.failed && <button className="btn btn-primary" onClick={() => setStep("entry")}>تصحيح الأسبوع</button>}
            <a className="btn btn-quiet" href={href("")}>العودة إلى الحلقات</a>
          </div>
        </section>
      </>
    );
  }

  const weeks: StudentWeek[] = students.map((s) => ({
    studentId: s.id, name: s.fullName, direction: s.direction, entry: draft.entries[s.id]!, history: history.get(s.id) ?? [],
  }));
  const name = (id: number) => students.find((s) => s.id === id)?.fullName ?? String(id);

  if (step === "review") {
    const sum = exceptionsSummary(weeks, { meetingDays, gradeCodes });
    const blocked = sum.errors.length > 0 || sum.unconfirmedRegressions.length > 0;
    const goTo = (id: number) => { setStep("entry"); setOpen(id); };
    const List = ({ ids, detail }: { ids: number[]; detail?: (id: number) => string }) => (
      <ul className="names">{ids.map((id) => (
        <li key={id}><button type="button" className="link" onClick={() => goTo(id)}>{name(id)}</button>{detail && <span className="sub"> {detail(id)}</span>}</li>
      ))}</ul>
    );
    const absenceDays = (id: number) => `${draft.entries[id]!.absenceDays} من ${meetingDays}`;
    return (
      <>
        {head}
        <h2 className="section-title">قبل الرفع: ما يستحق انتباهك فقط</h2>
        <div className="summary">
          {(sum.errors.length > 0 || sum.unconfirmedRegressions.length > 0) && (
            <section className="sum-block" data-tone="error">
              <h3>أخطاء تمنع الرفع <span className="num">({sum.errors.length + sum.unconfirmedRegressions.length})</span></h3>
              <ul className="names">
                {sum.errors.map((e) => (
                  <li key={e.studentId}><button type="button" className="link" onClick={() => goTo(e.studentId)}>{name(e.studentId)}</button>
                    <span className="sub"> {e.issues.map((i) => i.message).join(" ")}</span></li>
                ))}
                {sum.unconfirmedRegressions.map((id) => (
                  <li key={id}><button type="button" className="link" onClick={() => goTo(id)}>{name(id)}</button><span className="sub"> الحفظ تراجع، ويحتاج تأكيدك.</span></li>
                ))}
              </ul>
            </section>
          )}
          <section className="sum-block"><h3>الغائبون <span className="num">({sum.absent.length})</span></h3>
            {sum.absent.length ? <List ids={sum.absent} detail={absenceDays} /> : <p className="sub">لا غياب هذا الأسبوع.</p>}</section>
          {sum.excused.length > 0 && <section className="sum-block"><h3>لهم عذر <span className="num">({sum.excused.length})</span></h3>
            <List ids={sum.excused} detail={(id) => `${draft.entries[id]!.excuseDays} يوم`} /></section>}
          <section className="sum-block"><h3>تغيّر حفظهم <span className="num">({sum.advanced.length})</span></h3>
            {sum.advanced.length ? <List ids={sum.advanced} detail={(id) => rangeText(draft.entries[id]!.hifz)} /> : <p className="sub">لم يتقدم حفظ أحد عن الأسبوع السابق.</p>}</section>
          <section className="sum-block" data-tone="warn"><h3>لم يتقدم حفظهم منذ 3 أسابيع <span className="num">({sum.stalled.length})</span></h3>
            {sum.stalled.length ? <List ids={sum.stalled} detail={(id) => rangeText(draft.entries[id]!.hifz)} /> : <p className="sub">لا أحد.</p>}</section>
        </div>
        {submission && <Notice tone="warn">رُفع هذا الأسبوع من قبل. الرفع الآن يحل محل السابق ولا يكرره.</Notice>}
        <div className="actionbar">
          <button className="btn btn-quiet" onClick={() => setStep("entry")}>رجوع للتعديل</button>
          <button className="btn btn-primary" disabled={blocked} onClick={async () => {
            const cmd = {
              idempotencyKey: crypto.randomUUID(), circleId, weekStart: week, meetingDays,
              records: students.map((s) => ({ studentId: s.id, ...draft.entries[s.id]! })),
            };
            setStep("done");
            await enqueue(cmd);
          }}>رفع الأسبوع</button>
        </div>
      </>
    );
  }

  return (
    <>
      {head}
      {queued?.failed && (
        <Notice tone="error">
          رفض الخادم آخر رفع لهذا الأسبوع: {queued.failed.message}
          <ul>{queued.failed.details.slice(0, 6).map((d, i) => <li key={i}>{d.message}</li>)}</ul>
          <button className="btn btn-quiet btn-sm" onClick={() => dismissFailed(queued.cmd.idempotencyKey)}>فهمت</button>
        </Notice>
      )}
      {queued && !queued.failed && <Notice tone="warn">رُفع هذا الأسبوع وهو بانتظار الإرسال. أي تعديل الآن يُرفع بدلاً منه.</Notice>}
      {submission && !queued && <Notice tone="ok">رُفع هذا الأسبوع ({pct(submission.attendanceRate)} حضور). يمكنك التعديل وإعادة الرفع حتى يُعتمد تقرير الشهر.</Notice>}

      <ol className="notebook" aria-label="طلاب الحلقة بترتيب الدفتر">
        {students.map((s, i) => {
          const e = draft.entries[s.id]!;
          const prev = history.get(s.id)?.[0];
          const list = issues.get(s.id) ?? [];
          const err = list.find((x) => x.severity === "error");
          const warn = list.find((x) => x.code === "HIFZ_REGRESSED");
          const isOpen = open === s.id;
          const sameAsPrev = prev ? entriesEqual(e, noChangeEntry(prev)) : false;
          return (
            <li key={s.id} className="line" data-open={isOpen} data-state={err ? "error" : warn ? "warn" : draft.touched.includes(s.id) ? "touched" : undefined}>
              <span className="margin num" aria-hidden>{i + 1}</span>
              <div className="line-body">
                <button type="button" className="line-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : s.id)}>
                  <span className="name">{s.fullName}{s.status === "dropout" && <span className="tag"> منقطع</span>}</span>
                  <span className="summary-line">
                    {e.absenceDays > 0 ? <b className="absent">غاب {e.absenceDays}</b> : "حاضر"}
                    {e.excuseDays > 0 && <> · عذر {e.excuseDays}</>}
                    {" · "}{rangeText(e.hifz, "اختر الحفظ")}
                    {" · "}{data.grades.find((g) => g.code === e.grade)?.label ?? "اختر التقدير"}
                  </span>
                  {err && <span className="line-msg error">{err.message}</span>}
                  {!err && warn && <span className="line-msg warn">{warn.message}</span>}
                </button>
                {!isOpen && (draft.touched.includes(s.id)
                  ? <span className="done-mark" aria-label="رُوجع">✓</span>
                  : prev && <button type="button" className="btn btn-quiet btn-sm nochange" onClick={() => update(s.id, sameAsPrev ? e : noChangeEntry(prev))}>لا تغيير</button>)}
                {isOpen && (
                  <StudentEditor
                    entry={e} meetingDays={meetingDays} grades={data.grades} direction={s.direction} prev={prev}
                    issues={list}
                    onChange={(x) => update(s.id, x)}
                    onNext={() => { update(s.id, e); setOpen(students[i + 1]?.id ?? null); }}
                    isLast={i === students.length - 1}
                  />
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {!students.length && <Notice>لا طلاب منتظمين في هذه الحلقة. أضف الطلاب من صفحة الحلقة.</Notice>}

      <div className="actionbar">
        <div className="progress" role="status">
          <span>رُوجع <b className="num">{reviewed}</b> من <b className="num">{students.length}</b></span>
          <span className="bar" aria-hidden><span style={{ width: `${students.length ? (reviewed / students.length) * 100 : 0}%` }} /></span>
        </div>
        <button className="btn btn-quiet" onClick={() => setConfirmAll(true)} disabled={!students.some((s) => history.get(s.id)?.[0])}>لا تغيير للحلقة</button>
        <button className="btn btn-primary" onClick={() => { setOpen(null); setStep("review"); }} disabled={!students.length}>
          مراجعة ورفع{errorCount > 0 && <span className="count num">{errorCount}</span>}
        </button>
      </div>

      <Sheet open={confirmAll} title="لا تغيير للحلقة كلها" onClose={() => setConfirmAll(false)}
        footer={<><button className="btn btn-quiet" onClick={() => setConfirmAll(false)}>إلغاء</button>
          <button className="btn btn-primary" onClick={noChangeAll}>انسخ الأسبوع السابق</button></>}>
        <p>ينسخ الأسبوع السابق لكل طالب كما هو: الغياب والعذر والحفظ والمراجعة والتقدير. وما عدّلته في هذا الأسبوع يُستبدل.</p>
      </Sheet>
      <Sheet open={more} title="المزيد" onClose={() => setMore(false)}>
        <ul className="menu">
          <li><button type="button" onClick={() => { setMore(false); setExcel(true); }}>
            <b>الإدخال بملف Excel</b><span className="sub">نزّل القالب واملأه على الحاسوب ثم ارفعه</span></button></li>
          <li><a href={href(`circle/${circleId}`)}>
            <b>طلاب الحلقة</b><span className="sub">إضافة طالب أو نقله أو تغيير الترتيب</span></a></li>
        </ul>
      </Sheet>
      <ExcelPanel open={excel} onClose={() => setExcel(false)} circleId={circleId} week={week}
        onDone={async () => { await deleteDraft(circleId, week); setExcel(false); setStep("done"); }} />
    </>
  );
}

function StudentEditor({ entry, meetingDays, grades, direction, prev, issues, onChange, onNext, isLast }: {
  entry: WeeklyEntry; meetingDays: number; grades: { code: string; label: string }[]; direction: "forward" | "backward";
  prev?: StoredRecord; issues: Issue[]; onChange: (e: WeeklyEntry) => void; onNext: () => void; isLast: boolean;
}) {
  const [noteOpen, setNoteOpen] = useState(Boolean(entry.note));
  const set = (patch: Partial<WeeklyEntry>) => onChange({ ...entry, ...patch });
  const byField = (f: string) => issues.filter((i) => i.field === f && i.severity === "error").map((i) => i.message).join(" ");
  const regressed = issues.some((i) => i.code === "HIFZ_REGRESSED");
  return (
    <div className="editor">
      <div className="editor-days">
        <NumberChips label="الغياب" value={entry.absenceDays} max={meetingDays} onChange={(n) => set({ absenceDays: n })} tone="warn" />
        <NumberChips label="العذر" value={entry.excuseDays} max={meetingDays} onChange={(n) => set({ excuseDays: n })} />
        {byField("absenceDays") && <p className="field-error">{byField("absenceDays")}</p>}
      </div>
      <RangeEditor label="الحفظ" value={entry.hifz} direction={direction} invalid={Boolean(byField("hifz"))}
        onChange={(hifz) => set({ hifz, regressionConfirmed: false })} />
      {byField("hifz") && <p className="field-error">{byField("hifz")}</p>}
      {(regressed || entry.regressionConfirmed) && (
        <label className="confirm">
          <input type="checkbox" checked={entry.regressionConfirmed === true} onChange={(e) => set({ regressionConfirmed: e.target.checked })} />
          الحفظ أقل من الأسبوع السابق ({rangeText(prev?.hifz)}). أؤكد أن هذا صحيح.
        </label>
      )}
      <RangeEditor label="المراجعة" value={entry.review} allowNone onChange={(review) => set({ review })} invalid={Boolean(byField("review"))} />
      <div className="grade">
        <span className="chips-label">التقدير</span>
        <Segmented label="التقدير" value={entry.grade || null} options={grades.map((g) => ({ value: g.code, label: g.label }))}
          onChange={(grade) => set({ grade })} />
        {byField("grade") && <p className="field-error">{byField("grade")}</p>}
      </div>
      {noteOpen ? (
        <label className="field">
          <span>ملاحظة (اختيارية)</span>
          <input className="input" maxLength={200} value={entry.note ?? ""} onChange={(e) => set({ note: e.target.value })} />
        </label>
      ) : (
        <button type="button" className="link" onClick={() => setNoteOpen(true)}>إضافة ملاحظة</button>
      )}
      <div className="editor-foot">
        {prev && <button type="button" className="btn btn-quiet btn-sm" onClick={() => onChange(noChangeEntry(prev))}>لا تغيير</button>}
        <button type="button" className="btn btn-primary btn-sm" onClick={onNext}>{isLast ? "تم" : "التالي"}</button>
      </div>
    </div>
  );
}
