// الإعداد: المعلمون.
import { useState } from "react";
import { api } from "../../lib/api";
import { useSync } from "../../lib/sync";
import { Badge, Field, Segmented, Sheet } from "../../components/ui";
import { Inline, useAction } from "./parts";

// ─── المعلمون ────────────────────────────────────────────────
export function Teachers() {
  const { data } = useSync();
  const { run, busy, note } = useAction();
  const [f, setF] = useState({ fullName: "", phone: "", branchId: 0 });
  const [edit, setEdit] = useState<{ id: number; fullName: string; phone: string; isActive: boolean } | null>(null);
  if (!data) return null;
  return (
    <section className="admin-section">
      {note}
      <Inline label="إضافة معلم" disabled={busy || !f.fullName.trim() || !f.branchId} onSubmit={async () => {
        if (await run(() => api("/admin/teachers", { body: f }), `أُضيف ${f.fullName}.`)) setF({ ...f, fullName: "", phone: "" });
      }}>
        <input className="input" placeholder="اسم المعلم أو المعلمة" value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} aria-label="الاسم" />
        <input className="input ltr" placeholder="الجوال" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} aria-label="الجوال" />
        <select className="input" value={f.branchId} onChange={(e) => setF({ ...f, branchId: Number(e.target.value) })} aria-label="الفرع">
          <option value={0}>الفرع</option>{data.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </Inline>
      <div className="table-wrap">
        <table className="report">
          <thead><tr><th>المعلم</th><th>الجوال</th><th>الفرع</th><th>الحالة</th><th></th></tr></thead>
          <tbody>{data.teachers.map((t) => (
            <tr key={t.id}>
              <td>{t.fullName}</td><td className="num ltr">{t.phone ?? "—"}</td>
              <td>{data.branches.find((b) => b.id === t.branchId)?.name}</td>
              <td><Badge tone={t.isActive ? "ok" : "neutral"}>{t.isActive ? "على رأس العمل" : "موقوف"}</Badge></td>
              <td><button className="btn btn-quiet btn-sm" onClick={() => setEdit({ id: t.id, fullName: t.fullName, phone: t.phone ?? "", isActive: t.isActive })}>تعديل</button></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {edit && (
        <Sheet open title="تعديل معلم" onClose={() => setEdit(null)}
          footer={<button className="btn btn-primary" disabled={busy} onClick={async () => {
            if (await run(() => api(`/admin/teachers/${edit.id}`, { method: "PATCH", body: edit }), "حُفظ.")) setEdit(null);
          }}>حفظ</button>}>
          <Field label="الاسم"><input className="input" value={edit.fullName} onChange={(e) => setEdit({ ...edit, fullName: e.target.value })} /></Field>
          <Field label="الجوال"><input className="input ltr" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
          <Segmented label="الحالة" value={edit.isActive ? "1" : "0"} onChange={(v) => setEdit({ ...edit, isActive: v === "1" })}
            options={[{ value: "1", label: "على رأس العمل" }, { value: "0", label: "موقوف" }]} />
        </Sheet>
      )}
    </section>
  );
}
