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
  const circleChoices = useMemo(() => (data?.circles ?? [])
    .filter((item) => item.status === "active" || item.id === circleId)
    .map((item) => ({
      ...item,
      studentCount: (data?.students ?? []).filter((s) => s.circleId === item.id && (s.status === "regular" || s.status === "dropout")).length,
    })), [data, circleId]);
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
  const entryHead = (
    <section className="supervisor-entry-hero">
      <div className="entry-hero-top">
        <div>
          <a className="back" href={href("")}>الحلقات</a>
          <h1>إدخال الأسبوع</h1>
          <p>{weekLabel(week)} · {branch?.name}</p>
        </div>
        {!locked && <button className="btn btn-quiet btn-sm" onClick={() => setMore(true)} aria-haspopup="dialog">المزيد</button>}
      </div>
      <div className="circle-switcher">
        <div className="circle-switcher-caption">
          <strong>
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 5 9 5 9-5" /></svg>
            بوابة المشرف — اختر الحلقة للإدخال
          </strong>
          <span>{circleChoices.length} حلقات متاحة</span>
        </div>
        <nav className="circle-tabs" aria-label="حلقات المشرف">
          <a className="circle-tab circle-tab-all" href={href("")}>
            جميع الحلقات <span className="circle-count">{circleChoices.length}</span>
          </a>
          {circleChoices.map((item) => (
            <a key={item.id} className="circle-tab" href={href(`week/${item.id}/${week}`)}
              aria-current={item.id === circleId ? "page" : undefined}>
              <span className="circle-count">{item.studentCount}</span>{item.name}
            </a>
          ))}
        </nav>
      </div>
      <div className="entry-context">
        <div><span>الحلقة الحالية</span><strong>{circle.name}</strong></div>
        <div><span>المعلم</span><strong>{teacher?.fullName ?? "لم يُعيَّن"}</strong></div>
        <div><span>الفرع</span><strong>{branch?.name ?? "—"}</strong></div>
      </div>
    </section>
  );

  if (locked) {
    return (
      <>
        {entryHead}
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
  const selectedStudent = students.find((s) => s.id === open);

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
      {entryHead}
      {queued?.failed && (
        <Notice tone="error">
          رفض الخادم آخر رفع لهذا الأسبوع: {queued.failed.message}
          <ul>{queued.failed.details.slice(0, 6).map((d, i) => <li key={i}>{d.message}</li>)}</ul>
          <button className="btn btn-quiet btn-sm" onClick={() => dismissFailed(queued.cmd.idempotencyKey)}>فهمت</button>
        </Notice>
      )}
      {queued && !queued.failed && <Notice tone="warn">رُفع هذا الأسبوع وهو بانتظار الإرسال. أي تعديل الآن يُرفع بدلاً منه.</Notice>}
      {submission && !queued && <Notice tone="ok">رُفع هذا الأسبوع ({pct(submission.attendanceRate)} حضور). يمكنك التعديل وإعادة الرفع حتى يُعتمد تقرير الشهر.</Notice>}

      <ol className="student-cards" aria-label="طلاب الحلقة بترتيب الدفتر">
        {students.map((s, i) => {
          const e = draft.entries[s.id]!;
          const prev = history.get(s.id)?.[0];
          const list = issues.get(s.id) ?? [];
          const err = list.find((x) => x.severity === "error");
          const warn = list.find((x) => x.code === "HIFZ_REGRESSED");
          const isOpen = open === s.id;
          const reviewedStudent = draft.touched.includes(s.id);
          const sameAsPrev = prev ? entriesEqual(e, noChangeEntry(prev)) : false;
          return (
            <li key={s.id} className="student-card" data-open={isOpen}
              data-state={err ? "error" : warn ? "warn" : reviewedStudent ? "touched" : undefined}>
              <div className="student-card-head">
                <span className="student-order num" aria-label={`الطالب ${i + 1}`}>{i + 1}</span>
                <button type="button" className="student-open" aria-haspopup="dialog" aria-expanded={isOpen}
                  onClick={() => setOpen(s.id)}>
                  <strong>{s.fullName}</strong>
                  <span>عرض بيانات الطالب</span>
                </button>
                <div className="student-state-badges">
                  {err && <span className="badge" data-tone="error">يحتاج تصحيح</span>}
                  {!err && warn && <span className="badge" data-tone="warn">يحتاج تأكيد</span>}
                  {!err && !warn && reviewedStudent && <span className="badge" data-tone="ok">تمت المراجعة</span>}
                  {s.status === "dropout" && <span className="badge" data-tone="warn">منقطع</span>}
                </div>
              </div>
              <div className="student-summaries">
                <div className="student-summary"><span>الحفظ</span><strong>{rangeText(e.hifz, "اختر الحفظ")}</strong></div>
                <div className="student-summary"><span>المراجعة</span><strong>{rangeText(e.review, "لا مراجعة")}</strong></div>
              </div>
              <AbsenceStepper
                label="أيام الغياب"
                groupLabel={`أيام الغياب للطالب ${s.fullName}`}
                hint={e.excuseDays ? `العذر: ${e.excuseDays} يوم` : "اضغط + أو − لتعديل الغياب"}
                value={e.absenceDays} max={meetingDays} compact
                onChange={(absenceDays) => update(s.id, { ...e, absenceDays })}
              />
              <div className="student-grade">
                <span className="chips-label">التقدير الأسبوعي</span>
                <Segmented label={`${s.fullName}: التقدير الأسبوعي`} value={e.grade || null}
                  options={data.grades.map((g) => ({ value: g.code, label: g.label }))}
                  onChange={(grade) => update(s.id, { ...e, grade })} />
              </div>
              {err && <p className="student-issue" data-tone="error">{err.message}</p>}
              {!err && warn && <p className="student-issue" data-tone="warn">{warn.message}</p>}
              {prev && (
                <button type="button" className="link student-nochange"
                  onClick={() => update(s.id, sameAsPrev ? e : noChangeEntry(prev))}>لا تغيير عن الأسبوع السابق</button>
              )}
            </li>
          );
        })}
      </ol>
      {!students.length && <Notice>لا طلاب منتظمين في هذه الحلقة. أضف الطلاب من صفحة الحلقة.</Notice>}

      <Sheet
        className="student-sheet"
        open={selectedStudent !== undefined}
        title={selectedStudent?.fullName ?? "بيانات الطالب"}
        onClose={() => setOpen(null)}
        footer={selectedStudent && (
          <button type="button" className="btn btn-primary" onClick={() => setOpen(null)}>
            <span aria-hidden="true">✓</span> حفظ التعديلات
          </button>
        )}>
        {selectedStudent && (
          <>
            <div className="student-sheet-context">
              <span className="student-sheet-kicker">تحديث المتابعة الأسبوعية</span>
              <div><span>الحلقة القرآنية</span><strong>{circle.name}</strong></div>
              <small>{branch?.name} · {teacher?.fullName ?? "لم يُعيَّن معلم"} · {weekLabel(week)}</small>
            </div>
            <StudentEditor
              key={selectedStudent.id}
              entry={draft.entries[selectedStudent.id]!} meetingDays={meetingDays} grades={data.grades}
              direction={selectedStudent.direction} prev={history.get(selectedStudent.id)?.[0]}
              issues={issues.get(selectedStudent.id) ?? []}
              onChange={(entry) => update(selectedStudent.id, entry)}
            />
          </>
        )}
      </Sheet>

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

function AbsenceStepper({ label, groupLabel = label, hint, value, max, onChange, compact = false }: {
  label: string; groupLabel?: string; hint?: string; value: number; max: number; onChange: (value: number) => void; compact?: boolean;
}) {
  return (
    <div className={`absence-stepper${compact ? " absence-stepper-compact" : ""}`}>
      <div className="absence-stepper-copy">
        <strong>{label}</strong>
        {hint && <small>{hint}</small>}
      </div>
      <div className="absence-stepper-controls" role="group" aria-label={groupLabel}>
        <button type="button" className="absence-plus" disabled={value >= max}
          aria-label="زيادة يوم غياب" onClick={() => onChange(Math.min(max, value + 1))}>+</button>
        <span className="absence-stepper-value" aria-live="polite">
          <strong className="num">{value}</strong><small>يوم</small>
        </span>
        <button type="button" disabled={value <= 0}
          aria-label="إنقاص يوم غياب" onClick={() => onChange(Math.max(0, value - 1))}>−</button>
      </div>
    </div>
  );
}

function StudentEditor({ entry, meetingDays, grades, direction, prev, issues, onChange }: {
  entry: WeeklyEntry; meetingDays: number; grades: { code: string; label: string }[]; direction: "forward" | "backward";
  prev?: StoredRecord; issues: Issue[]; onChange: (e: WeeklyEntry) => void;
}) {
  const [noteOpen, setNoteOpen] = useState(Boolean(entry.note));
  const set = (patch: Partial<WeeklyEntry>) => onChange({ ...entry, ...patch });
  const byField = (f: string) => issues.filter((i) => i.field === f && i.severity === "error").map((i) => i.message).join(" ");
  const regressed = issues.some((i) => i.code === "HIFZ_REGRESSED");
  return (
    <div className="editor">
      <div className="editor-days">
        <AbsenceStepper label="عدد أيام الغياب" value={entry.absenceDays} max={meetingDays}
          hint="اضغط + أو − لتعديل الغياب" onChange={(absenceDays) => set({ absenceDays })} />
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
      {prev && <div className="editor-foot">
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => onChange(noChangeEntry(prev))}>لا تغيير عن الأسبوع السابق</button>
      </div>}
    </div>
  );
}
