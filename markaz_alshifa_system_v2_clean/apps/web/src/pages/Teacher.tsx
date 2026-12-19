import { useEffect, useState } from "react";
import { todayAtCenter, weekLabel, type CircleDTO, type Range, type StudentDTO } from "@alshifa/domain";
import { enqueueDaily, useSync } from "../lib/sync";
import { href } from "../lib/router";
import {
  loadDailyEntry, saveDailyEntry, type DailyAttendance, type DailyEntry, type DailyRecitation,
  type DailyStudentEntry, type DailySyncStatus,
} from "../lib/store";
import { RangeEditor } from "../components/RangePicker";
import { Empty, Notice, PageHead } from "../components/ui";
import { api, errorText, Offline, type User } from "../lib/api";

const ATTENDANCE: readonly [DailyAttendance, string][] = [
  ["present", "حاضر"],
  ["absent", "غائب"],
  ["late", "متأخر"],
  ["excused", "معذور"],
];

export function TeacherHome({ user }: { user: User }) {
  const { data, online } = useSync();
  if (!data) return null;
  const active = data.circles.filter((c) => c.status === "active");
  const firstActive = active[0];
  const students = data.students.filter((s) => active.some((c) => c.id === s.circleId));
  return (
    <div className="narrow home">
      <header className="greet">
        <p>السلام عليكم</p>
        <h1>{user.displayName}</h1>
        <p>{active.length ? `حلقتي أو حلقاتي المسندة إليّ: ${active.length}` : "لا حلقات مسندة إليك بعد"}</p>
      </header>
      {!online && <Notice>لا يوجد اتصال الآن. إدخالات اليوم تُحفظ على هذا الجهاز حتى تتوفر المزامنة.</Notice>}
      {firstActive ? (
        <section className="week-card" aria-label="اليوم">
          <p className="week-name">{weekLabel(todayAtCenter())}</p>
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
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!resolvedCircleId) return;
    let alive = true;
    setSaved(false);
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
  const students = data.students
    .filter((s) => s.circleId === resolvedCircleId)
    .sort((a, b) => a.notebookOrder - b.notebookOrder || a.id - b.id);
  if (!entry) return <p className="sub" role="status">جارٍ تجهيز المتابعة اليومية…</p>;
  if (resolvedDate > todayAtCenter()) return <Notice tone="error">لا يمكن تسجيل حضور أو تسميع في يوم قادم.</Notice>;

  const update = (studentId: number, patch: Partial<DailyStudentEntry>) => {
    const old = entry.entries[studentId] ?? {
      attendance: "present",
      note: "",
      attendanceStatus: "saved" as const,
      recitations: [],
      savedAt: new Date().toISOString(),
    };
    const next = {
      ...entry,
      entries: {
        ...entry.entries,
        [studentId]: {
          ...old,
          ...patch,
          attendanceStatus: patch.attendance === undefined && patch.note === undefined ? old.attendanceStatus : "saved",
          attendanceError: patch.attendance === undefined && patch.note === undefined ? old.attendanceError : undefined,
          recitations: patch.recitations ?? old.recitations,
          savedAt: new Date().toISOString(),
        },
      },
    };
    setEntry(next);
    void saveDailyEntry(next).catch(() => setError("تعذر الحفظ على هذا الجهاز. أفرغ مساحة في الجهاز ثم حاول مرة أخرى."));
    setSaved(false);
  };

  const saveAll = async () => {
    setSaving(true);
    setError(null);
    try {
      const entries = { ...entry.entries };
      const commands: Parameters<typeof enqueueDaily>[0][] = [];
      for (const student of students) {
        const old = entries[student.id] ?? {
          attendance: "present" as const, note: "", attendanceStatus: "saved" as const, recitations: [],
          savedAt: new Date().toISOString(),
        };
        let current: DailyStudentEntry = old;
        if (old.attendanceStatus === "saved" || old.attendanceStatus === "rejected") {
          const idempotencyKey = crypto.randomUUID();
          current = { ...current, attendanceStatus: "queued", attendanceCommandKey: idempotencyKey, attendanceError: undefined };
          commands.push({
            kind: "attendance",
            payload: {
              idempotencyKey, circleId: resolvedCircleId, date: resolvedDate, studentId: student.id,
              status: old.attendance, note: old.note,
            },
          });
        }
        const recitations = current.recitations.map((recitation) => {
          if (recitation.syncStatus !== "saved" && recitation.syncStatus !== "rejected") return recitation;
          if (!recitation.range) throw new Error(`أدخل موضع التسميع للطالب ${student.fullName}.`);
          const idempotencyKey = crypto.randomUUID();
          commands.push({
            kind: "recitation",
            payload: {
              idempotencyKey, id: recitation.id, circleId: resolvedCircleId, date: resolvedDate, studentId: student.id,
              typeCode: recitation.typeCode, range: recitation.range, grade: recitation.grade, note: recitation.note,
            },
          });
          return { ...recitation, syncStatus: "queued" as const, commandKey: idempotencyKey, syncError: undefined };
        });
        entries[student.id] = { ...current, recitations, savedAt: new Date().toISOString() };
      }
      const next = { ...entry, entries, savedAt: new Date().toISOString() };
      await saveDailyEntry(next);
      setEntry(next);
      for (const command of commands) await enqueueDaily(command);
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error
        ? e.message
        : "تعذر حفظ متابعة اليوم أو تجهيزها للمزامنة. أفرغ مساحة في الجهاز ثم حاول مرة أخرى.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="narrow wide-table">
      <PageHead title={`متابعة ${circle.name}`} sub={resolvedDate === todayAtCenter() ? "اليوم" : resolvedDate} />
      {!online && <Notice>دون اتصال: التغييرات محفوظة على الجهاز ويجري إعداد المزامنة اللاحقة.</Notice>}
      {saved && <Notice tone="ok">حُفظت متابعة اليوم على الجهاز.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="form-row">
        <label className="field"><span>اليوم</span>
          <input className="input" type="date" max={todayAtCenter()} value={resolvedDate}
            onChange={(e) => {
              if (e.target.value) window.location.hash = `#/day/${resolvedCircleId}/${e.target.value}`;
            }} />
        </label>
      </div>
      {students.length === 0 ? <Empty>لا طلاب نشطون في هذه الحلقة.</Empty> : (
        <ol className="ec-cards" aria-label="طلاب الحلقة">
          {students.map((student, index) => (
            <DailyStudentCard
              key={student.id}
              student={student}
              index={index + 1}
              value={entry.entries[student.id]}
              types={data.dailyRecitationTypes}
              grades={data.grades}
              suggestion={suggestedStart(student, data)}
              onChange={(patch) => update(student.id, patch)}
            />
          ))}
        </ol>
      )}
      {students.length > 0 && (
        <div className="actionbar">
          <button type="button" className="btn btn-primary btn-big" disabled={saving} onClick={saveAll}>
            {saving ? "جارٍ الحفظ…" : "حفظ ومزامنة متابعة اليوم"}
          </button>
        </div>
      )}
    </div>
  );
}

function DailyStudentCard({
  student,
  index,
  value,
  types,
  grades,
  suggestion,
  onChange,
}: {
  student: StudentDTO;
  index: number;
  value?: DailyStudentEntry;
  types: { code: string; label: string }[];
  grades: { code: string; label: string }[];
  suggestion: Range | null;
  onChange: (patch: Partial<DailyStudentEntry>) => void;
}) {
  const attendance = value?.attendance ?? "present";
  const recitations = value?.recitations ?? [];
  const updateRecitation = (id: string, patch: Partial<DailyRecitation>) => onChange({
    recitations: recitations.map((item) => item.id === id
      ? { ...item, ...patch, syncStatus: "saved", syncError: undefined }
      : item),
  });
  const addRecitation = () => {
    if (!types.length) return;
    const next: DailyRecitation = {
      id: crypto.randomUUID(), typeCode: types[0]!.code, range: suggestion, grade: null, note: "", syncStatus: "saved",
    };
    onChange({ recitations: [...recitations, next] });
  };
  return (
    <li className="ec">
      <header>
        <span className="ec-n num">{index}</span>
        <b>{student.fullName}</b>
      </header>
      <div className="chips" role="group" aria-label={`حضور ${student.fullName}`}>
        {ATTENDANCE.map(([key, label]) => (
          <button
            key={key}
            type="button"
            className="chip"
            data-on={attendance === key}
            aria-pressed={attendance === key}
            onClick={() => onChange({ attendance: key })}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="sub" role="status">{syncLabel(value?.attendanceStatus ?? "saved")}{value?.attendanceError ? `: ${value.attendanceError}` : ""}</p>
      <label className="field">
        <span>ملاحظة اليوم</span>
        <input className="input" maxLength={200} value={value?.note ?? ""}
          onChange={(e) => onChange({ note: e.target.value })} />
      </label>
      <div className="group">
        <h3 className="group-title">التسميع</h3>
        {recitations.map((item) => (
          <div className="form" key={item.id}>
            <label className="field"><span>النوع</span>
              <select className="input" value={item.typeCode} onChange={(e) => updateRecitation(item.id, { typeCode: e.target.value })}>
                {types.map((type) => <option key={type.code} value={type.code}>{type.label}</option>)}
              </select>
            </label>
            <RangeEditor label="الموضع" value={item.range} onChange={(range) => updateRecitation(item.id, { range })} />
            <label className="field"><span>التقدير</span>
              <select className="input" value={item.grade ?? ""} onChange={(e) => updateRecitation(item.id, { grade: e.target.value || null })}>
                <option value="">بلا تقدير</option>
                {grades.map((grade) => <option key={grade.code} value={grade.code}>{grade.label}</option>)}
              </select>
            </label>
            <label className="field"><span>ملاحظة</span>
              <input className="input" maxLength={200} value={item.note}
                onChange={(e) => updateRecitation(item.id, { note: e.target.value })} />
            </label>
            <p className="sub" role="status">{syncLabel(item.syncStatus)}{item.syncError ? `: ${item.syncError}` : ""}</p>
          </div>
        ))}
        <button type="button" className="btn btn-quiet btn-sm" disabled={!types.length} onClick={addRecitation}>إضافة تسميع</button>
        {!types.length && <p className="sub">لا توجد أنواع تسميع مفعّلة. راجع مسؤول النظام.</p>}
      </div>
    </li>
  );
}

const syncLabel = (status: DailySyncStatus) => ({
  saved: "محفوظ على الجهاز",
  queued: "بانتظار الإرسال",
  sending: "جارٍ الإرسال",
  uploaded: "رُفع إلى الخادم",
  rejected: "رُفض؛ صحّح البيانات ثم أعد الحفظ",
})[status];

function suggestedStart(student: StudentDTO, data: NonNullable<ReturnType<typeof useSync>["data"]>): Range | null {
  const latest = data.records
    .filter((record) => record.studentId === student.id && record.hifz)
    .sort((a, b) => b.weekStart.localeCompare(a.weekStart))[0]?.hifz;
  const position = latest ?? data.studentPaths.find((path) => path.studentId === student.id)?.start ?? student.baseline;
  if (!position) return null;
  const point = student.direction === "forward" ? position.to : position.from;
  const ayah = student.direction === "forward" ? position.toAyah : position.fromAyah;
  return {
    unit: position.unit,
    from: point,
    to: point,
    ...(ayah !== undefined && { fromAyah: ayah, toAyah: ayah }),
  };
}
