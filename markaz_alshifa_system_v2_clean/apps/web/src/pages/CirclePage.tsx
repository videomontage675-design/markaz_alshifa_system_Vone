// طلاب الحلقة (ق-10، R1–R4): إضافة مع كشف التكرار، وتغيير الحالة، ونقل بسجله، وترتيب الدفتر.
// هذه التعديلات تحتاج اتصالاً: الخادم يمنح الرقم الفريد ويكشف التكرار في الفرع كله.
import { useEffect, useState } from "react";
import { todayAtCenter } from "@alshifa/domain";
import { currentYearHint, STUDENT_STATUS_LABELS, type Range, type StudentStatus } from "./circle-helpers";
import { api, ApiFailure, errorText } from "../lib/api";
import { refresh, useSync } from "../lib/sync";
import { href } from "../lib/router";
import { rangeText } from "../lib/format";
import { Badge, Field, Notice, PageHead, Segmented, Sheet } from "../components/ui";
import { RangeEditor } from "../components/RangePicker";

type Dir = "forward" | "backward";
const STATUS_TONE: Record<StudentStatus, "ok" | "warn" | "neutral" | "error"> = {
  regular: "ok", dropout: "warn", transferred: "neutral", khatim: "ok", left: "neutral",
};

export function CirclePage({ circleId, canEdit }: { circleId: number; canEdit: boolean }) {
  const { data, online } = useSync();
  const [adding, setAdding] = useState(false);
  const [acting, setActing] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const circle = data?.circles.find((c) => c.id === circleId);
  if (!data || !circle) return <Notice tone="error">الحلقة غير موجودة في بياناتك.</Notice>;
  const students = data.students.filter((s) => s.circleId === circleId).sort((a, b) => a.notebookOrder - b.notebookOrder || a.id - b.id);
  const active = students.filter((s) => s.status === "regular" || s.status === "dropout");
  const others = students.filter((s) => !(s.status === "regular" || s.status === "dropout"));

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true); setMsg(null);
    try { await fn(); await refresh(); setMsg({ tone: "ok", text: ok }); return true; }
    catch (e) { setMsg({ tone: "error", text: errorText(e) }); return false; }
    finally { setBusy(false); }
  };
  const move = (id: number, dir: -1 | 1) => {
    const ids = active.map((s) => s.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    void run(() => api(`/circles/${circleId}/order`, { method: "PUT", body: { studentIds: [...ids, ...others.map((s) => s.id)] } }), "تغيّر ترتيب الدفتر.");
  };
  const target = students.find((s) => s.id === acting);

  return (
    <>
      <PageHead back={href("")} stepBack title={`طلاب ${circle.name}`}
        sub={<>بترتيب الدفتر الورقي · <span className="num">{active.length}</span> منتظم ومنقطع</>}
        actions={canEdit && <button className="btn btn-primary btn-sm" disabled={!online} onClick={() => setAdding(true)}>إضافة طالب</button>} />
      {!online && canEdit && <Notice>إضافة الطلاب ونقلهم تحتاج اتصالاً. الإدخال الأسبوعي يعمل دونه.</Notice>}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <ol className="rows students">
        {active.map((s, i) => (
          <li key={s.id} className="row">
            <span className="margin num">{i + 1}</span>
            <div className="row-main">
              <a className="title" href={href(`student/${s.id}`)}>{s.fullName}</a>
              <span className="sub">رقم <span className="num">{s.id}</span> · {s.direction === "backward" ? "من الناس" : "من البقرة"}
                {s.guardianPhone && <> · ولي الأمر <span className="num ltr">{s.guardianPhone}</span></>}
                {s.baseline && <> · الكشف الأول: {rangeText(s.baseline)}</>}</span>
            </div>
            <Badge tone={STATUS_TONE[s.status]}>{STUDENT_STATUS_LABELS[s.status]}</Badge>
            {canEdit && (
              <div className="row-tools">
                <button className="icon-btn" aria-label="أعلى في الدفتر" disabled={busy || !online || i === 0} onClick={() => move(s.id, -1)}>▲</button>
                <button className="icon-btn" aria-label="أسفل في الدفتر" disabled={busy || !online || i === active.length - 1} onClick={() => move(s.id, 1)}>▼</button>
                <button className="btn btn-quiet btn-sm" disabled={!online} onClick={() => setActing(s.id)}>إجراء</button>
              </div>
            )}
          </li>
        ))}
      </ol>
      {others.length > 0 && (
        <details className="others">
          <summary>خاتمون ومغادرون ومنتقلون ({others.length})</summary>
          <ul className="rows">{others.map((s) => (
            <li key={s.id} className="row">
              <div className="row-main"><span className="title">{s.fullName}</span><span className="sub">رقم <span className="num">{s.id}</span></span></div>
              <Badge tone={STATUS_TONE[s.status]}>{STUDENT_STATUS_LABELS[s.status]}</Badge>
              {canEdit && <button className="btn btn-quiet btn-sm" disabled={!online} onClick={() => setActing(s.id)}>إجراء</button>}
            </li>
          ))}</ul>
        </details>
      )}

      {adding && <AddStudent circleId={circleId} defaultDirection={data.settings.default_direction}
        onClose={() => setAdding(false)}
        onAdded={async (name) => { setAdding(false); await refresh(); setMsg({ tone: "ok", text: `أُضيف ${name}.` }); }} />}

      {target && (
        <StudentActions id={target.id} name={target.fullName} status={target.status} enrolledOn={target.enrolledOn} circleId={circleId} busy={busy}
          guardianPhone={target.guardianPhone ?? ""} level={target.baseline}
          onData={async (body) => { if (await run(() => api(`/students/${target.id}`, { method: "PATCH", body }), `حُفظت بيانات ${target.fullName}.`)) setActing(null); }}
          onClose={() => setActing(null)}
          onEnrolled={async (enrolledOn) => { if (await run(() => api(`/students/${target.id}`, { method: "PATCH", body: { enrolledOn } }), `تغيّر تاريخ التحاق ${target.fullName}.`)) setActing(null); }}
          onStatus={async (status) => { if (await run(() => api(`/students/${target.id}`, { method: "PATCH", body: { status } }), `تغيّرت حالة ${target.fullName} إلى «${STUDENT_STATUS_LABELS[status]}».`)) setActing(null); }}
          onTransfer={async (toCircleId, label) => { if (await run(() => api(`/students/${target.id}/transfer`, { body: { toCircleId } }), `نُقل ${target.fullName} إلى ${label} مع سجله.`)) setActing(null); }} />
      )}
    </>
  );
}

function StudentActions({ id, name, status, enrolledOn, circleId, busy, onClose, onStatus, onTransfer, onEnrolled, guardianPhone, level, onData }: {
  guardianPhone: string; level: Range | null; onData: (body: { guardianPhone: string; baseline?: Range }) => void;
  id: number; name: string; status: StudentStatus; enrolledOn: string; circleId: number; busy: boolean; onClose: () => void;
  onStatus: (s: StudentStatus) => void; onTransfer: (to: number, label: string) => void; onEnrolled: (date: string) => void;
}) {
  const [date, setDate] = useState(enrolledOn);
  const [phone, setPhone] = useState(guardianPhone);
  const [position, setPosition] = useState(level);
  const [dir, setDir] = useState<{ id: number; name: string; branchName: string }[] | null>(null);
  const [to, setTo] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [paths, setPaths] = useState<{ code: string; label: string; kind: string }[]>([]);
  const [pathCode, setPathCode] = useState("mushaf");
  const [pathStart, setPathStart] = useState<Range | null>(null);
  const [pathBusy, setPathBusy] = useState(false);
  useEffect(() => {
    api<{ circles: { id: number; name: string; branchName: string }[] }>("/circles/directory")
      .then((r) => setDir(r.circles.filter((c) => c.id !== circleId))).catch((e) => setErr(errorText(e)));
    api<{ items: { code: string; label: string; kind: string }[] }>("/memorization-paths")
      .then((r) => setPaths(r.items)).catch((e) => setErr(errorText(e)));
    api<{ path: { pathCode: string; startUnit: string | null; startNumber: number | null; startAyah: number | null; startPage: number | null } | null }>(`/students/${id}/memorization-path`)
      .then((r) => {
        if (r.path) setPathCode(r.path.pathCode);
        if (r.path?.startUnit === "surah" || r.path?.startUnit === "juz" || r.path?.startUnit === "page") {
          setPathStart({ unit: r.path.startUnit, from: r.path.startNumber ?? 1, to: r.path.startNumber ?? 1,
            ...(r.path.startAyah ? { fromAyah: r.path.startAyah, toAyah: r.path.startAyah } : {}) });
        }
      }).catch((e) => setErr(errorText(e)));
  }, [circleId, id]);
  const choice = dir?.find((c) => c.id === to);
  return (
    <Sheet open title={name} onClose={onClose}>
      <h3 className="sheet-sub">البيانات</h3>
      <Field label="جوال ولي الأمر"><input className="input ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
      <RangeEditor label="موضعه الحالي في الحفظ" value={position} onChange={setPosition} />
      <button type="button" className="btn btn-quiet" disabled={busy}
        onClick={() => onData({ guardianPhone: phone, ...(position && position !== level ? { baseline: position } : {}) })}>حفظ البيانات</button>
      <h3 className="sheet-sub">الحالة</h3>
      <p className="sub">لا يُحذف سجل طالب أبداً، بل تتغير حالته. و«منقطع» يضعها النظام وحده بعد مدة الانقطاع.</p>
      <Segmented label="الحالة" value={status} onChange={onStatus}
        options={(["regular", "khatim", "left", "transferred"] as StudentStatus[]).map((s) => ({ value: s, label: STUDENT_STATUS_LABELS[s] }))} />
      <h3 className="sheet-sub">مسار الحفظ</h3>
      <p className="sub">تغيير المسار يؤثر في الاقتراحات التالية فقط، ولا يعدل الكشوف السابقة.</p>
      <select className="input" value={pathCode} onChange={(e) => setPathCode(e.target.value)}>
        {paths.map((p) => <option key={p.code} value={p.code}>{p.label}</option>)}
      </select>
      <RangeEditor label="نقطة البداية" value={pathStart} onChange={setPathStart} />
      <button type="button" className="btn btn-quiet" disabled={pathBusy} onClick={async () => {
        setPathBusy(true);
        setErr(null);
        try {
          await api(`/students/${id}/memorization-path`, { method: "PUT", body: { pathCode, start: pathStart } });
        } catch (e) {
          setErr(errorText(e));
        } finally {
          setPathBusy(false);
        }
      }}>حفظ مسار الحفظ</button>
      <h3 className="sheet-sub">تاريخ الالتحاق</h3>
      <div className="form-row">
        <input className="input" type="date" max={todayAtCenter()} value={date} aria-label="تاريخ الالتحاق" onChange={(e) => setDate(e.target.value)} />
        <button className="btn btn-quiet" disabled={busy || !date || date === enrolledOn} onClick={() => onEnrolled(date)}>حفظ التاريخ</button>
      </div>
      <h3 className="sheet-sub">النقل إلى حلقة أخرى</h3>
      <p className="sub">ينتقل برقمه وسجل حفظه ومراجعته، ويُحفظ تاريخ النقل.</p>
      {err && <Notice tone="error">{err}</Notice>}
      <select className="input" value={to ?? ""} onChange={(e) => setTo(Number(e.target.value) || null)} aria-label="الحلقة الجديدة">
        <option value="">اختر الحلقة الجديدة</option>
        {dir?.map((c) => <option key={c.id} value={c.id}>{c.name} · فرع {c.branchName}</option>)}
      </select>
      <button className="btn btn-primary" disabled={!choice || busy} onClick={() => choice && onTransfer(choice.id, `${choice.name} (فرع ${choice.branchName})`)}>نقل الطالب</button>
    </Sheet>
  );
}

export function AddStudent({ circleId, defaultDirection, onClose, onAdded }: {
  circleId: number; defaultDirection: Dir; onClose: () => void; onAdded: (name: string) => void;
}) {
  // تاريخ الالتحاق: يوم الإضافة افتراضاً، ويغيّره المشرف إن كان الطالب ملتحقاً من قبل
  const [f, setF] = useState({ fullName: "", birthYear: "", guardianPhone: "", direction: defaultDirection as Dir, enrolledOn: todayAtCenter() });
  const [baseline, setBaseline] = useState<Range | null>(null);
  const [dup, setDup] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (confirmDuplicate = false) => {
    setBusy(true); setErr(null);
    try {
      await api("/students", { body: { circleId, ...f, birthYear: f.birthYear ? Number(f.birthYear) : null, baseline, confirmDuplicate } });
      onAdded(f.fullName);
    } catch (e) {
      if (e instanceof ApiFailure && typeof e.extra.duplicateOf === "number") setDup(e.extra.duplicateOf);
      setErr(errorText(e));
    } finally { setBusy(false); }
  };
  return (
    <Sheet open title="إضافة طالب" onClose={onClose}
      footer={dup ? (
        <><button className="btn btn-quiet" onClick={onClose}>إلغاء</button>
          <button className="btn btn-primary" disabled={busy} onClick={() => submit(true)}>طالب آخر، أضفه</button></>
      ) : (
        <><button className="btn btn-quiet" onClick={onClose}>إلغاء</button>
          <button className="btn btn-primary" disabled={busy || !f.fullName.trim()} onClick={() => submit()}>إضافة</button></>
      )}>
      {err && <Notice tone="error">{err}</Notice>}
      <Field label="الاسم رباعياً"><input className="input" value={f.fullName} onChange={(e) => { setF({ ...f, fullName: e.target.value }); setDup(null); }} /></Field>
      <div className="form-row">
        <Field label="سنة الميلاد">
          <select className="input" value={f.birthYear} onChange={(e) => setF({ ...f, birthYear: e.target.value })}>
            <option value="">—</option>
            {currentYearHint().map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </Field>
        <Field label="جوال ولي الأمر"><input className="input ltr" inputMode="tel" value={f.guardianPhone} onChange={(e) => setF({ ...f, guardianPhone: e.target.value })} /></Field>
      </div>
      <Field label="تاريخ الالتحاق"><input className="input" type="date" max={todayAtCenter()} value={f.enrolledOn} onChange={(e) => setF({ ...f, enrolledOn: e.target.value })} /></Field>
      <div className="field"><span>اتجاه الحفظ</span>
        <Segmented label="اتجاه الحفظ" value={f.direction} onChange={(direction) => setF({ ...f, direction })}
          options={[{ value: "backward", label: "من الناس" }, { value: "forward", label: "من البقرة" }]} /></div>
      <RangeEditor label="موضعه الحالي في الحفظ" value={baseline} onChange={setBaseline} allowNone noneLabel="غير معروف" />
    </Sheet>
  );
}
