// طلاب الحلقة (ق-10، R1–R4): إضافة مع كشف التكرار، وتغيير الحالة، ونقل بسجله، وترتيب الدفتر.
// هذه التعديلات تحتاج اتصالاً: الخادم يمنح الرقم الفريد ويكشف التكرار في الفرع كله.
import { useState } from "react";
import { todayAtCenter } from "@alshifa/domain";
import { currentYearHint, STUDENT_STATUS_LABELS, type Range } from "./circle-helpers";
import { StudentSheet } from "./circle/StudentSheet";
import { api, ApiFailure, errorText } from "../lib/api";
import { refresh, useSync } from "../lib/sync";
import { href } from "../lib/router";
import { reachedIn } from "../lib/students";
import { Field, Notice, PageHead, Segmented, Sheet } from "../components/ui";
import { NavIcon } from "../components/Icon";
import { RangeEditor } from "../components/RangePicker";

type Dir = "forward" | "backward";
export function CirclePage({ circleId, canEdit }: { circleId: number; canEdit: boolean }) {
  const { data, online } = useSync();
  const [adding, setAdding] = useState(false);
  const [ordering, setOrdering] = useState(false);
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
  const year = new Date().getFullYear();
  const more = (s: (typeof students)[number]) => canEdit && (
    <button type="button" className="icon-btn" aria-label={`خيارات ${s.fullName}`} disabled={!online} onClick={() => setActing(s.id)}><NavIcon name="more" /></button>
  );

  return (
    <>
      <PageHead back={href("")} stepBack title={`دفتر ${circle.name}`}
        sub={<><span className="num">{active.length}</span> {active.length === 1 ? "طالب" : "طلاب"}</>}
        actions={canEdit && (
          <>
            <button type="button" className="icon-btn" aria-label="إضافة طالب" disabled={!online} onClick={() => setAdding(true)}><NavIcon name="plus" /></button>
            <button type="button" className="chip chip-icon" aria-pressed={ordering} data-on={ordering} onClick={() => setOrdering(!ordering)}>
              <NavIcon name="list" />{ordering ? "تم" : "ترتيب"}
            </button>
          </>
        )} />
      {!online && canEdit && <Notice>الإضافة والنقل تحتاج اتصالاً.</Notice>}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <ol className="ros-rows students">
        {active.map((s, i) => (
          <li key={s.id} className="ros-row">
            <span className="decide-icon num" data-tone={s.status === "dropout" ? "error" : undefined}>{i + 1}</span>
            <a className="decide-text" href={href(`student/${s.id}`)}>
              <b>{s.fullName}</b>
              <small>{s.status === "dropout" ? "منقطع" : [s.birthYear && `${year - s.birthYear} سنة`, reachedIn(s, data.records)].filter(Boolean).join(" · ")}</small>
            </a>
            {ordering ? (
              <>
                <button className="icon-btn" aria-label="أعلى في الدفتر" disabled={busy || !online || i === 0} onClick={() => move(s.id, -1)}>▲</button>
                <button className="icon-btn" aria-label="أسفل في الدفتر" disabled={busy || !online || i === active.length - 1} onClick={() => move(s.id, 1)}>▼</button>
              </>
            ) : more(s)}
          </li>
        ))}
      </ol>
      {others.length > 0 && (
        <details className="others">
          <summary>خاتمون ومغادرون ومنتقلون ({others.length})</summary>
          <ul className="ros-rows">{others.map((s) => (
            <li key={s.id} className="ros-row">
              <span className="decide-text"><b>{s.fullName}</b><small>{STUDENT_STATUS_LABELS[s.status]}</small></span>
              {more(s)}
            </li>
          ))}</ul>
        </details>
      )}

      {adding && <AddStudent circleId={circleId} defaultDirection={data.settings.default_direction}
        onClose={() => setAdding(false)}
        onAdded={async (name) => { setAdding(false); await refresh(); setMsg({ tone: "ok", text: `أُضيف ${name}.` }); }} />}

      {target && (
        <StudentSheet id={target.id} name={target.fullName} status={target.status} enrolledOn={target.enrolledOn} circleId={circleId} busy={busy}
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
