// نافذة المعلم: إضافته لفرع، أو تعديل اسمه وجواله وحاله. تُفتح من صفحة الفرع ومن «الأشخاص».
import { useState } from "react";
import type { TeacherDTO } from "@alshifa/domain";
import { api } from "../../lib/api";
import { useSync } from "../../lib/sync";
import { Field, Segmented, Sheet } from "../../components/ui";
import { useAction } from "./parts";

/** teacher: للتعديل. branchId: لإضافة معلم إلى فرع بعينه، ودونه يُختار الفرع. */
export function TeacherSheet({ teacher, branchId, onClose }: { teacher?: TeacherDTO; branchId?: number; onClose: (done?: string) => void }) {
  const { data, online } = useSync();
  const { run, busy, note } = useAction();
  const [f, setF] = useState({ fullName: teacher?.fullName ?? "", phone: teacher?.phone ?? "", branchId: teacher?.branchId ?? branchId ?? 0, isActive: teacher?.isActive ?? true });
  if (!data) return null;
  const save = async () => {
    const ok = teacher
      ? await run(() => api(`/admin/teachers/${teacher.id}`, { method: "PATCH", body: { fullName: f.fullName, phone: f.phone, isActive: f.isActive } }), "حُفظ.")
      : await run(() => api("/admin/teachers", { body: { fullName: f.fullName, phone: f.phone, branchId: f.branchId } }), `أُضيف ${f.fullName}.`);
    if (ok) onClose(teacher ? "حُفظ." : `أُضيف ${f.fullName}.`);
  };
  return (
    <Sheet open title={teacher ? teacher.fullName : "معلم جديد"} onClose={() => onClose()}
      footer={<button className="btn btn-primary" disabled={busy || !online || !f.fullName.trim() || !f.branchId} onClick={save}>{teacher ? "حفظ" : "إضافة معلم"}</button>}>
      {note}
      <Field label="الاسم"><input className="input" value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></Field>
      <Field label="الجوال"><input className="input ltr" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
      {!teacher && !branchId && (
        <Field label="الفرع">
          <select className="input" value={f.branchId} onChange={(e) => setF({ ...f, branchId: Number(e.target.value) })}>
            <option value={0}>اختر</option>{data.branches.filter((b) => b.status === "active").map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select></Field>
      )}
      {teacher && <Segmented label="الحالة" value={f.isActive ? "1" : "0"} onChange={(v) => setF({ ...f, isActive: v === "1" })}
        options={[{ value: "1", label: "على رأس العمل" }, { value: "0", label: "موقوف" }]} />}
    </Sheet>
  );
}
