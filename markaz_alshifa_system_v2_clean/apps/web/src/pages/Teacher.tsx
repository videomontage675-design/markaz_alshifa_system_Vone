import { useEffect, useState } from "react";
import { normalizeArabic, reachedLabel, shortNames, todayAtCenter, wholeSurah, type Range, type StudentDTO } from "@alshifa/domain";
import { enqueueDaily, useSync } from "../lib/sync";
import { href } from "../lib/router";
import {
  loadDailyEntry, saveDailyEntry, type DailyAttendance, type DailyEntry, type DailyRecitation,
  type DailyStudentEntry,
} from "../lib/store";
import { dayLabel, phraseOfDay } from "../lib/appreciation";
import { nextStart } from "../lib/daily-suggest";
import { nextSurahs, notesOf, pickSpan, pickSurah, READY_NOTES, surahOrder, toggleNote } from "../lib/entry";
import { spanText } from "../lib/format";
import { RangeLine } from "./week-entry/Card";
import { Empty, Notice } from "../components/ui";
import { api, errorText, Offline } from "../lib/api";

const ATTENDANCE: readonly [DailyAttendance, string][] = [
  ["present", "حاضر"],
  ["absent", "غائب"],
  ["late", "متأخر"],
  ["excused", "معذور"],
];

export function TeacherHome() {
  const { data, online } = useSync();
  if (!data) return null;
  const active = data.circles.filter((c) => c.status === "active");
  const firstActive = active[0];
  const students = data.students.filter((s) => active.some((c) => c.id === s.circleId));
  const phrase = phraseOfDay(todayAtCenter());
  return (
    <div className="narrow home">
      <figure className="praise">
        <span aria-hidden>۞</span>
        <blockquote>{phrase.text}</blockquote>
        {phrase.source && <figcaption>{phrase.source}</figcaption>}
      </figure>
      {!online && <Notice>لا يوجد اتصال الآن. إدخالات اليوم تُحفظ على هذا الجهاز حتى تتوفر المزامنة.</Notice>}
      {firstActive ? (
        <section className="week-card" aria-label="اليوم">
          <p className="week-name">{dayLabel(todayAtCenter())}</p>
          <h2>جاهز لتسجيل الحضور والتسميع</h2>
          <a className="btn btn-big" href={href(`day/${firstActive.id}/${todayAtCenter()}`)}>افتح متابعة اليوم</a>
        </section>
      ) : <Notice>لا حلقات نشطة مسندة إليك. راجع مسؤول النظام.</Notice>}
      <section className="group">
        <h2 className="group-title">حلقاتي</h2>
        {active.length ? (
          <ul className="circle-cards">
            {active.map((circle) => {
              const count = students.filter((s) => s.circleId === circle.id).length;
              return (
                <li key={circle.id}>
                  <a href={href(`day/${circle.id}/${todayAtCenter()}`)}>
                    <span className="cc-top"><b>{circle.name}</b><span className="badge">{count} طالبًا</span></span>
                    <span className="cc-sub">{count ? "متابعة الحضور والتسميع اليومي" : "لا طلاب مسجلون بعد"}</span>
                    <span className="cc-end"><span>افتح متابعة اليوم</span><span className="cc-go">‹</span></span>
                  </a>
                </li>
              );
            })}
          </ul>
        ) : <Empty>لا حلقات مسندة إليك حاليًا.</Empty>}
      </section>
    </div>
  );
}

export function TeacherDay({ circleId, date }: { circleId?: number; date?: string }) {
  const { data, online } = useSync();
  const resolvedCircleId = circleId ?? data?.circles.find((c) => c.status === "active")?.id;
  const resolvedDate = date ?? todayAtCenter();
  const [entry, setEntry] = useState<DailyEntry | null>(null);
  const [reopened, setReopened] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!resolvedCircleId) return;
    let alive = true;
    setError(null);
    void (async () => {
      const found = await loadDailyEntry(resolvedCircleId, resolvedDate);
      let remote: {
        attendance: { studentId: number; status: DailyAttendance; note: string | null }[];
        recitations: { id: string; studentId: number; typeCode: string; range: Range; grade: string | null; note: string | null }[];
      } | null = null;
      if (navigator.onLine) {
        try {
          remote = await api(`/daily/${resolvedCircleId}/${resolvedDate}`);
        } catch (e) {
          if (!found || !(e instanceof Offline)) {
            setError(errorText(e));
          }
        }
      }
      if (!alive) return;
      const next = found ?? { circleId: resolvedCircleId, date: resolvedDate, entries: {}, savedAt: new Date().toISOString() };
      if (remote) {
        for (const row of remote.attendance) {
          const local = next.entries[row.studentId];
          if (local && local.attendanceStatus !== "uploaded") continue;
          next.entries[row.studentId] = {
            attendance: row.status, note: row.note ?? "", attendanceStatus: "uploaded", attendanceCommandKey: local?.attendanceCommandKey,
            recitations: local?.recitations ?? [], savedAt: local?.savedAt ?? new Date().toISOString(),
          };
        }
        for (const row of remote.recitations) {
          const local = next.entries[row.studentId];
          const recitations = local?.recitations ?? [];
          const existing = recitations.find((item) => item.id === row.id);
          if (existing && existing.syncStatus !== "uploaded") continue;
          const record: DailyRecitation = {
            id: row.id, typeCode: row.typeCode, range: row.range, grade: row.grade, note: row.note ?? "",
            syncStatus: "uploaded", commandKey: existing?.commandKey,
          };
          next.entries[row.studentId] = {
            attendance: local?.attendance ?? "present",
              note: local?.note ?? "",
            attendanceStatus: local?.attendanceStatus ?? "uploaded",
            recitations: existing
              ? recitations.map((item) => item.id === row.id ? record : item)
              : [...recitations, record],
            savedAt: local?.savedAt ?? new Date().toISOString(),
          };
        }
        await saveDailyEntry(next);
      }
      setEntry(next);
    })().catch((e: unknown) => {
      if (alive) setError(errorText(e));
    });
    return () => { alive = false; };
  }, [resolvedCircleId, resolvedDate]);

  const { dailyOutbox, dailyFlushing } = useSync();
  useEffect(() => {
    if (!resolvedCircleId) return;
    void loadDailyEntry(resolvedCircleId, resolvedDate).then((found) => {
      if (found) setEntry(found);
    }).catch((e: unknown) => setError(errorText(e)));
  }, [resolvedCircleId, resolvedDate, dailyOutbox, dailyFlushing]);

  if (!data) return null;
  const circle = data.circles.find((c) => c.id === resolvedCircleId);
  if (!resolvedCircleId) return <Notice>لا توجد حلقة مسندة إليك لبدء المتابعة.</Notice>;
  if (!circle) return <Notice tone="error">هذه الحلقة ليست مسندة إلى حسابك.</Notice>;
  if (resolvedDate > todayAtCenter()) return <Notice tone="error">لا يمكن تسجيل حضور أو تسميع في يوم قادم.</Notice>;
  if (!entry || entry.date !== resolvedDate || entry.circleId !== resolvedCircleId) return <p className="sub" role="status">جارٍ تجهيز المتابعة اليومية…</p>;
  const female = circle.gender === "female";
  const students = data.students
    .filter((s) => s.circleId === resolvedCircleId && (s.status === "regular" || s.status === "dropout"))
    .sort((a, b) => a.notebookOrder - b.notebookOrder || a.id - b.id);
  const names = shortNames(students);
  const left = students.filter((s) => !isDone(entry.entries[s.id]));
  const searching = students.length > 10;
  const key = normalizeArabic(text);
  const shown = students.filter((s) => !searching || normalizeArabic(s.fullName).includes(key));
  const saved = shown.filter((s) => isDone(entry.entries[s.id]) || s.id === reopened);
  const current = reopened ?? left[0]?.id;

  const store = (studentId: number, value: DailyStudentEntry) => {
    const next = { ...entry, entries: { ...entry.entries, [studentId]: value }, savedAt: new Date().toISOString() };
    setEntry(next);
    return saveDailyEntry(next).catch(() => setError("تعذر الحفظ على هذا الجهاز. أفرغ مساحة في الجهاز ثم حاول مرة أخرى."));
  };
  const valueOf = (studentId: number): DailyStudentEntry => entry.entries[studentId]
    ?? { attendance: "present", note: "", attendanceStatus: "saved", recitations: [], savedAt: new Date().toISOString() };
  const show = (id: number | undefined) => setTimeout(() => {
    const el = id === undefined ? null : document.getElementById(`st-${id}`);
    el?.scrollIntoView({ block: "start", behavior: "smooth" });
    el?.focus({ preventScroll: true });
  }, 60);

  /** «حفظ»: يُكتب على الجهاز ثم يدخل طابور الإرسال، فيُرسل وحده حين يتوفر الاتصال. */
  const save = async (studentId: number, value: DailyStudentEntry) => {
    setError(null);
    const away = value.attendance === "absent" || value.attendance === "excused";
    const commands: Parameters<typeof enqueueDaily>[0][] = [];
    const attendanceKey = crypto.randomUUID();
    commands.push({ kind: "attendance", payload: { idempotencyKey: attendanceKey, circleId: resolvedCircleId, date: resolvedDate, studentId, status: value.attendance, note: value.note } });
    const recitations = value.recitations
      .filter((r) => r.syncStatus === "uploaded" || (!away && isComplete(r.range)))
      .map((r) => {
        if (r.syncStatus === "uploaded") return r;
        const idempotencyKey = crypto.randomUUID();
        commands.push({ kind: "recitation", payload: { idempotencyKey, id: r.id, circleId: resolvedCircleId, date: resolvedDate, studentId, typeCode: r.typeCode, range: r.range!, grade: r.grade, note: r.note } });
        return { ...r, syncStatus: "queued" as const, commandKey: idempotencyKey, syncError: undefined };
      });
    await store(studentId, { ...value, recitations, attendanceStatus: "queued", attendanceCommandKey: attendanceKey, attendanceError: undefined, savedAt: new Date().toISOString() });
    setReopened(null);
    setText("");
    try {
      for (const command of commands) await enqueueDaily(command);
    } catch {
      setError("تعذر تجهيز السجل للمزامنة. أفرغ مساحة في الجهاز ثم حاول مرة أخرى.");
    }
    show(left.find((s) => s.id !== studentId)?.id);
  };

  const card = (s: StudentDTO) => (
    <DayCard key={s.id} student={s} name={names.get(s.id)!} n={students.indexOf(s) + 1} female={female} data={data}
      value={valueOf(s.id)} current={s.id === current}
      onEdit={(v) => { if (isDone(entry.entries[s.id])) setReopened(s.id); void store(s.id, { ...v, attendanceStatus: "saved", attendanceError: undefined }); }}
      onSave={(v) => void save(s.id, v)} />
  );

  return (
    <>
      <header className="entry-bar">
        <a href={href("")}>→ رجوع</a>
        <strong>{circle.name}</strong>
        <input type="date" className="day-pick" aria-label="اليوم" max={todayAtCenter()} value={resolvedDate}
          onChange={(e) => { if (e.target.value) window.location.hash = `#/day/${resolvedCircleId}/${e.target.value}`; }} />
      </header>
      {!online && <Notice>دون اتصال: ما تحفظه يبقى على الجهاز ويُرسل وحده.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      {searching && <input className="input" type="search" autoComplete="off" aria-label="بحث عن طالب" placeholder="بحث عن طالب…" value={text} onChange={(e) => setText(e.target.value)} />}
      <ol className="ec-cards" aria-label="طلاب الحلقة">{shown.filter((s) => !saved.includes(s)).map(card)}</ol>
      {saved.length > 0 && (
        <section className="group">
          <h2 className="home-title">حُفظ {female ? "لهن" : "لهم"} (<span className="num">{saved.length}</span>)</h2>
          <ol className="ec-cards">
            {saved.map((s) => (s.id === reopened ? card(s) : (
              <li key={s.id} id={`st-${s.id}`} className="ec-sum">
                <button type="button" aria-label={`تعديل ${names.get(s.id)}`} onClick={() => { setReopened(s.id); show(s.id); }}>
                  <span className="ec-n num">{students.indexOf(s) + 1}</span>
                  <span><b>{names.get(s.id)}</b><small>{daySummary(entry.entries[s.id]!, data.grades)}</small></span>
                  <span aria-hidden>✓</span>
                </button>
              </li>
            )))}
          </ol>
        </section>
      )}
      {!students.length && <Empty>لا طلاب نشطون في هذه الحلقة.</Empty>}
      {students.length > 0 && (
        <div className="actionbar">
          {left.length ? (
            <button type="button" className="entry-left" onClick={() => show(left[0]?.id)}>
              <span role="status">بقي <b className="num">{left.length}</b> من <b className="num">{students.length}</b></span>
              <span className="bar" aria-hidden><span style={{ inlineSize: `${100 - (left.length / students.length) * 100}%` }} /></span>
            </button>
          ) : <a className="btn btn-primary btn-big" href={href("")}>انتهيت</a>}
        </div>
      )}
    </>
  );
}

/** حُفظ: دخل طابور الإرسال أو وصل الخادم، ولم يُرفض. */
const isDone = (v?: DailyStudentEntry) => Boolean(v) && v!.attendanceStatus !== "saved" && v!.attendanceStatus !== "rejected"
  && !v!.recitations.some((r) => r.syncStatus === "rejected");

/** سطر لم تُكتب آية نهايته لم يُسمَّع: لا يُسجَّل إتمام لم يحدث. */
const isComplete = (r: Range | null) => r !== null && (r.fromAyah === undefined) === (r.toAyah === undefined)
  && (r.toAyah === undefined || r.from !== r.to || r.toAyah >= r.fromAyah!);

function daySummary(v: DailyStudentEntry, grades: { code: string; label: string }[]): string {
  const attendance = ATTENDANCE.find(([k]) => k === v.attendance)![1];
  return [
    v.attendance !== "present" && attendance,
    ...v.recitations.map((r) => r.range && `${r.typeCode === REVIEW ? "مراجعة " : ""}${spanText(r.range, "")}`),
    grades.find((g) => g.code === v.recitations[0]?.grade)?.label,
    v.attendance === "present" && !v.recitations.length && attendance,
    (v.attendanceStatus !== "uploaded" || v.recitations.some((r) => r.syncStatus !== "uploaded")) && "بانتظار الإرسال",
  ].filter(Boolean).join("، ");
}

const HIFZ = "new_memorization";
const REVIEW = "review";

/** بطاقة الطالب بشكل بطاقة المشرف: الحضور، ثم الحفظ والمراجعة، ثم التقدير و«حفظ». */
function DayCard({ student, name, n, female, data, value, current, onEdit, onSave }: {
  student: StudentDTO; name: string; n: number; female: boolean; data: NonNullable<ReturnType<typeof useSync>["data"]>;
  value: DailyStudentEntry; current: boolean; onEdit: (v: DailyStudentEntry) => void; onSave: (v: DailyStudentEntry) => void;
}) {
  const [more, setMore] = useState(false);
  const d = student.direction;
  const away = value.attendance === "absent" || value.attendance === "excused";
  const sent = value.recitations.some((r) => r.syncStatus === "uploaded");
  const grade = value.recitations.find((r) => r.grade)?.grade ?? null;
  const [picked, setPicked] = useState<string | null>(grade);
  const types = data.dailyRecitationTypes;
  const main = types.filter((x) => x.code === HIFZ || x.code === REVIEW);
  const extra = types.filter((x) => !main.includes(x));
  const weekly = data.records.filter((r) => r.studentId === student.id).sort((a, b) => b.weekStart.localeCompare(a.weekStart));
  /** آخر ما سمّعه من هذا النوع: يومياً، وإلا من الكشوف، وإلا نقطة البداية */
  const lastOf = (code: string): Range | null => data.lastRecitations?.find((r) => r.studentId === student.id && r.typeCode === code)?.range
    ?? (code === REVIEW ? weekly.find((r) => r.review)?.review ?? null
      : weekly.find((r) => r.hifz)?.hifz ?? data.studentPaths.find((p) => p.studentId === student.id)?.start ?? student.baseline ?? null);
  /** ما يُفتح عليه السطر: السورة وآية البداية، وآية النهاية للمعلم */
  const start = (code: string): Range | undefined => {
    const last = lastOf(code);
    if (last?.unit !== "surah") return undefined;
    const { from, fromAyah } = nextStart(last, d);
    return { unit: "surah", from, to: from, fromAyah };
  };
  const of = (code: string) => value.recitations.find((r) => r.typeCode === code);
  const set = (code: string, range: Range | null) => {
    const old = of(code);
    const next: DailyRecitation = { id: old?.id ?? crypto.randomUUID(), typeCode: code, range, grade: picked, note: old?.note ?? "", syncStatus: "saved" };
    onEdit({ ...value, recitations: old
      ? value.recitations.flatMap((r) => (r === old ? (range ? [next] : []) : [r]))
      : range ? [...value.recitations, next] : value.recitations });
  };
  const setGrade = (code: string) => {
    setPicked(code);
    onEdit({ ...value, recitations: value.recitations.map((r) => ({ ...r, grade: code, syncStatus: "saved" as const })) });
  };
  /** سطر لم يُلمس: ما اقتُرح له */
  const shownValue = (code: string) => of(code)?.range ?? (skipped.has(code) ? null : start(code));
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const error = value.attendanceError ?? value.recitations.find((r) => r.syncError)?.syncError;
  const lines = [...main, ...extra.filter((x) => of(x.code))];

  return (
    <li id={`st-${student.id}`} tabIndex={-1} className="ec" data-current={current || undefined}>
      <header>
        <span className="ec-n num">{n}</span>
        <b>{name}</b>
        <select className="ec-select" aria-label="الحضور" data-on={away || undefined} value={value.attendance}
          onChange={(x) => {
            const attendance = x.target.value as DailyAttendance;
            const gone = attendance === "absent" || attendance === "excused";
            onEdit({ ...value, attendance, recitations: gone ? value.recitations.filter((r) => r.syncStatus === "uploaded") : value.recitations });
          }}>
          {ATTENDANCE.map(([k, label]) => <option key={k} value={k} disabled={k === "absent" && sent}>{label}</option>)}
        </select>
      </header>
      {main.map((type, i) => {
        const last = lastOf(type.code);
        return (
          <p key={type.code} className="ec-prev">
            <span>{type.code === REVIEW ? "المراجعة السابقة" : "الحفظ السابق"}: <b>{last ? reachedLabel(last, d) : "لا يوجد"}</b></span>
            {i === 0 && <button type="button" aria-expanded={more} onClick={() => setMore(!more)}>{value.note ? "ملاحظة ✓" : "ملاحظة"}</button>}
          </p>
        );
      })}

      {lines.map((type) => {
        const before = lastOf(type.code);
        const uploaded = of(type.code)?.syncStatus === "uploaded";
        const near = nextSurahs(before, d, 2);
        return (
          <RangeLine key={type.code} label={type.code === HIFZ ? "الحفظ" : type.label} disabled={away} value={shownValue(type.code)} order={surahOrder(before, d)}
            same={uploaded ? null : { label: female ? "لم تسمّع" : "لم يسمّع", range: null }}
            span={type.code === REVIEW ? undefined : pickSpan("surah", near[0] ?? 114, near[1] ?? near[0] ?? 113)}
            fromStart={type.code === REVIEW}
            onSurah={(x) => (type.code === REVIEW ? wholeSurah(x) : pickSurah(x, before, d))}
            onChange={(range) => {
              setSkipped((old) => { const next = new Set(old); if (range) next.delete(type.code); else next.add(type.code); return next; });
              set(type.code, range);
            }} />
        );
      })}

      {extra.some((x) => !of(x.code)) && !away && (
        <div className="chips">
          {extra.filter((x) => !of(x.code)).map((x) => (
            <button key={x.code} type="button" className="chip chip-text" onClick={() => set(x.code, start(x.code) ?? wholeSurah(nextSurahs(lastOf(x.code), d, 1)[0] ?? 114))}>+ {x.label}</button>
          ))}
        </div>
      )}
      {more && (
        <div className="ec-more">
          <div className="chips">
            {READY_NOTES.map((x) => {
              const on = notesOf(value.note).includes(x);
              return <button key={x} type="button" className="chip chip-text" data-on={on} aria-pressed={on} onClick={() => onEdit({ ...value, note: toggleNote(value.note, x) })}>{x}</button>;
            })}
          </div>
          <input className="input" maxLength={200} aria-label="نص الملاحظة" placeholder="أو اكتب ملاحظة" value={value.note} onChange={(x) => onEdit({ ...value, note: x.target.value })} />
        </div>
      )}
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="ec-foot">
        <div className="ec-grades" role="group" aria-label="التقدير">
          {data.grades.map((g) => <button key={g.code} type="button" disabled={away} aria-pressed={picked === g.code} onClick={() => setGrade(g.code)}>{g.label}</button>)}
        </div>
        <button type="button" className="ec-save" onClick={() => onSave(value)}>حفظ</button>
      </div>
    </li>
  );
}
