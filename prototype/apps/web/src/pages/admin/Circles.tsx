// الإعداد: الحلقات.
import { useState } from "react";
import { api } from "../../lib/api";
import { useSync } from "../../lib/sync";
import { href } from "../../lib/router";
import { Badge, Field, NumberChips, Segmented, Sheet } from "../../components/ui";
import { useAction } from "./parts";

export const WEEKDAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

// ─── الحلقات ─────────────────────────────────────────────────
export function Circles({ arg }: { arg?: string }) {
  const { data } = useSync();
  const { run, busy, note } = useAction();
  const blank = { name: "", branchId: 0, teacherId: 0, gender: "male" as "male" | "female", meetingDays: 4 };
  const [f, setF] = useState(blank);
  const [edit, setEdit] = useState<{ id: number; branchId: number; name: string; teacherId: number; meetingDays: number; status: "active" | "inactive" } | null>(() => {
    const c = data?.circles.find((x) => x.id === Number(arg));
    return c ? { id: c.id, branchId: c.branchId, name: c.name, teacherId: c.teacherId, meetingDays: c.meetingDays, status: c.status } : null;
  });
  if (!data) return null;
  const teachersOf = (branchId: number) => data.teachers.filter((t) => t.branchId === branchId && t.isActive);
  return (
    <section className="admin-section">
      {note}
      <details className="add-box" open={arg === "new"}>
        <summary className="btn btn-primary btn-sm">إضافة حلقة</summary>
        <form className="form" onSubmit={async (e) => {
          e.preventDefault();
          if (await run(() => api("/admin/circles", { body: f }), `أُضيفت ${f.name}.`)) setF(blank);
        }}>
          <div className="form-row">
            <Field label="اسم الحلقة"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
            <Field label="الفرع">
              <select className="input" value={f.branchId} onChange={(e) => setF({ ...f, branchId: Number(e.target.value), teacherId: 0 })}>
                <option value={0}>اختر</option>{data.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select></Field>
            <Field label="المعلم" hint={f.branchId && !teachersOf(f.branchId).length ? "أضف معلماً لهذا الفرع أولاً." : undefined}>
              <select className="input" value={f.teacherId} onChange={(e) => setF({ ...f, teacherId: Number(e.target.value) })}>
                <option value={0}>اختر</option>{teachersOf(f.branchId).map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
              </select></Field>
          </div>
          <Segmented label="الفئة" value={f.gender} onChange={(gender) => setF({ ...f, gender })}
            options={[{ value: "male", label: "ذكور" }, { value: "female", label: "إناث" }]} />
          <NumberChips label="أيام الانعقاد في الأسبوع" value={f.meetingDays} max={7} onChange={(n) => setF({ ...f, meetingDays: Math.max(1, n) })} />
          <button className="btn btn-primary" disabled={busy || !f.name.trim() || !f.branchId || !f.teacherId}>حفظ الحلقة</button>
        </form>
      </details>
      {data.branches.map((b) => {
        const list = data.circles.filter((c) => c.branchId === b.id);
        if (!list.length) return null;
        return (
          <div key={b.id}>
            <h3 className="group-title">فرع {b.name}</h3>
            <div className="table-wrap">
              <table className="report">
                <thead><tr><th>الحلقة</th><th>المعلم</th><th>الفئة</th><th>أيام الانعقاد</th><th>الطلاب</th><th>الحالة</th><th></th></tr></thead>
                <tbody>{list.map((c) => (
                  <tr key={c.id}>
                    <td><a href={href(`circle/${c.id}`)}>{c.name}</a></td>
                    <td>{data.teachers.find((t) => t.id === c.teacherId)?.fullName}</td>
                    <td>{c.gender === "male" ? "ذكور" : "إناث"}</td><td className="num">{c.meetingDays}</td>
                    <td className="num">{data.students.filter((s) => s.circleId === c.id && (s.status === "regular" || s.status === "dropout")).length}</td>
                    <td><Badge tone={c.status === "active" ? "ok" : "neutral"}>{c.status === "active" ? "نشطة" : "موقوفة"}</Badge></td>
                    <td><button className="btn btn-quiet btn-sm" onClick={() => setEdit({ id: c.id, branchId: c.branchId, name: c.name, teacherId: c.teacherId, meetingDays: c.meetingDays, status: c.status })}>تعديل</button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </div>
        );
      })}
      {edit && (
        <Sheet open title={`تعديل ${edit.name}`} onClose={() => setEdit(null)}
          footer={<button className="btn btn-primary" disabled={busy} onClick={async () => {
            if (await run(() => api(`/admin/circles/${edit.id}`, { method: "PATCH", body: { name: edit.name, teacherId: edit.teacherId, meetingDays: edit.meetingDays, status: edit.status } }), "حُفظت الحلقة.")) setEdit(null);
          }}>حفظ</button>}>
          <Field label="اسم الحلقة"><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="المعلم">
            <select className="input" value={edit.teacherId} onChange={(e) => setEdit({ ...edit, teacherId: Number(e.target.value) })}>
              {teachersOf(edit.branchId).map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
            </select></Field>
          <NumberChips label="أيام الانعقاد" value={edit.meetingDays} max={7} onChange={(n) => setEdit({ ...edit, meetingDays: Math.max(1, n) })} />
          <p className="sub">تغيير أيام الانعقاد يسري على الأسابيع الجديدة؛ وكل أسبوع مرفوع يحفظ أيامه (R19).</p>
          <Segmented label="الحالة" value={edit.status} onChange={(status) => setEdit({ ...edit, status })}
            options={[{ value: "active", label: "نشطة" }, { value: "inactive", label: "موقوفة" }]} />
        </Sheet>
      )}
    </section>
  );
}
