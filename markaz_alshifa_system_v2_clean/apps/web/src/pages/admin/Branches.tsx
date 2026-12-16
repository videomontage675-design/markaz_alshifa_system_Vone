// الإعداد: الفروع.
import { useState } from "react";
import { api } from "../../lib/api";
import { useSync } from "../../lib/sync";
import { Badge, Field, Segmented, Sheet } from "../../components/ui";
import { Inline, useAction } from "./parts";

// ─── الفروع ──────────────────────────────────────────────────
export function Branches() {
  const { data } = useSync();
  const { run, busy, note } = useAction();
  const [name, setName] = useState("");
  const [edit, setEdit] = useState<{ id: number; name: string; status: "active" | "suspended" } | null>(null);
  if (!data) return null;
  return (
    <section className="admin-section">
      {note}
      <Inline label="إضافة فرع" disabled={busy || !name.trim()} onSubmit={async () => {
        if (await run(() => api("/admin/branches", { body: { name } }), `أُضيف فرع ${name}. اربطه بمشرفه من «الحسابات».`)) setName("");
      }}>
        <input className="input" placeholder="اسم الفرع الجديد" value={name} onChange={(e) => setName(e.target.value)} aria-label="اسم الفرع" />
      </Inline>
      <div className="table-wrap">
        <table className="report">
          <thead><tr><th>الفرع</th><th>الحلقات</th><th>الحالة</th><th></th></tr></thead>
          <tbody>{data.branches.map((b) => (
            <tr key={b.id}>
              <td>{b.name}</td>
              <td className="num">{data.circles.filter((c) => c.branchId === b.id && c.status === "active").length}</td>
              <td><Badge tone={b.status === "active" ? "ok" : "neutral"}>{b.status === "active" ? "نشط" : "موقوف"}</Badge></td>
              <td><button className="btn btn-quiet btn-sm" onClick={() => setEdit({ ...b, status: b.status as "active" | "suspended" })}>تعديل</button></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {edit && (
        <Sheet open title={`تعديل فرع ${edit.name}`} onClose={() => setEdit(null)}
          footer={<button className="btn btn-primary" disabled={busy} onClick={async () => {
            if (await run(() => api(`/admin/branches/${edit.id}`, { method: "PATCH", body: { name: edit.name, status: edit.status } }), "حُفظ الفرع.")) setEdit(null);
          }}>حفظ</button>}>
          <Field label="اسم الفرع"><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Segmented label="الحالة" value={edit.status} onChange={(status) => setEdit({ ...edit, status })}
            options={[{ value: "active", label: "نشط" }, { value: "suspended", label: "موقوف" }]} />
        </Sheet>
      )}
    </section>
  );
}
