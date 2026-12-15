// الإعداد: الحسابات.
import { useEffect, useState } from "react";
import { ROLE_LABELS, type Role, type UserDTO } from "@alshifa/domain";
import { api, errorText } from "../../lib/api";
import { useSync } from "../../lib/sync";
import { Badge, Field, Notice, Segmented, Sheet } from "../../components/ui";
import { useAction } from "./parts";

// ─── الحسابات ────────────────────────────────────────────────
export function Users({ arg }: { arg?: string }) {
  const { data } = useSync();
  const { run, busy, note } = useAction();
  const [users, setUsers] = useState<UserDTO[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [edit, setEdit] = useState<(Partial<UserDTO> & { password?: string }) | null>(arg === "new" ? { role: "supervisor", branchIds: [], password: "" } : null);
  const load = () => api<{ users: UserDTO[] }>("/admin/users").then((r) => setUsers(r.users)).catch((e) => setErr(errorText(e)));
  useEffect(() => { void load(); }, []);
  if (!data) return null;
  const isNew = edit && !edit.id;
  const orphan = arg?.startsWith("branch-") ? data.branches.find((b) => b.id === Number(arg.slice(7))) : undefined;
  const linked = orphan && users?.some((u) => u.isActive && u.role === "supervisor" && u.branchIds.includes(orphan.id));
  return (
    <section className="admin-section">
      {note}{err && <Notice tone="error">{err}</Notice>}
      {orphan && users && !linked && <Notice>فرع {orphan.name} بلا مشرف. اضغط «تعديل» عند من سيشرف عليه وحدد الفرع، أو أضف حساباً جديداً.</Notice>}
      {arg === "password" && <Notice>اضغط «تعديل» عند صاحب الحساب، واكتب كلمة المرور الجديدة.</Notice>}
      <button className="btn btn-primary btn-sm" onClick={() => setEdit({ role: "supervisor", branchIds: [], password: "" })}>إضافة حساب</button>
      {users && (
        <div className="table-wrap">
          <table className="report">
            <thead><tr><th>الاسم</th><th>اسم المستخدم</th><th>الدور</th><th>الفروع</th><th>الحالة</th><th></th></tr></thead>
            <tbody>{users.map((u) => (
              <tr key={u.id}>
                <td>{u.displayName}</td><td className="ltr">{u.username}</td><td>{ROLE_LABELS[u.role]}</td>
                <td>{u.role === "supervisor" ? (u.branchIds.map((id) => data.branches.find((b) => b.id === id)?.name).join("، ") || "—") : "كل الفروع"}</td>
                <td><Badge tone={u.isActive ? "ok" : "neutral"}>{u.isActive ? "فعّال" : "موقوف"}</Badge></td>
                <td><button className="btn btn-quiet btn-sm" onClick={() => setEdit({ ...u, password: "" })}>تعديل</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {edit && (
        <Sheet open title={isNew ? "حساب جديد" : `تعديل ${edit.displayName}`} onClose={() => setEdit(null)}
          footer={<button className="btn btn-primary" disabled={busy} onClick={async () => {
            const body = { ...edit, password: edit.password || undefined };
            const ok = await run(() => isNew ? api("/admin/users", { body }) : api(`/admin/users/${edit.id}`, { method: "PATCH", body }),
              isNew ? `أُنشئ حساب ${edit.username}. سلّم كلمة المرور لصاحبه شخصياً.` : "حُفظ الحساب.");
            if (ok) { setEdit(null); void load(); }
          }}>حفظ</button>}>
          {isNew && <Field label="اسم المستخدم" hint="حروف لاتينية صغيرة وأرقام، مثل sup.anaqib">
            <input className="input ltr" autoCapitalize="none" value={edit.username ?? ""} onChange={(e) => setEdit({ ...edit, username: e.target.value })} /></Field>}
          <Field label="الاسم الظاهر"><input className="input" value={edit.displayName ?? ""} onChange={(e) => setEdit({ ...edit, displayName: e.target.value })} /></Field>
          {isNew && <Segmented label="الدور" value={edit.role ?? "supervisor"} onChange={(role: Role) => setEdit({ ...edit, role })}
            options={(["supervisor", "manager", "admin"] as Role[]).map((r) => ({ value: r, label: ROLE_LABELS[r] }))} />}
          <Field label={isNew ? "كلمة المرور" : "كلمة مرور جديدة (اتركها فارغة للإبقاء)"} hint="8 أحرف على الأقل. تغييرها يُخرج الحساب من كل أجهزته.">
            <input className="input ltr" type="password" autoComplete="new-password" value={edit.password ?? ""} onChange={(e) => setEdit({ ...edit, password: e.target.value })} /></Field>
          {edit.role === "supervisor" && (
            <fieldset className="checks"><legend>فروع المشرف</legend>
              {/* للفرع مشرف واحد: ما له مشرف آخر لا يُختار حتى يُزال من حسابه، ويأتي بعد المتاح */}
              {data.branches.map((b) => ({ b, other: users?.find((u) => u.id !== edit.id && u.branchIds.includes(b.id)) }))
                .sort((x, y) => Number(Boolean(x.other)) - Number(Boolean(y.other))).map(({ b, other }) => (
                  <label key={b.id}><input type="checkbox" disabled={Boolean(other)} checked={edit.branchIds?.includes(b.id) ?? false}
                    onChange={(e) => setEdit({ ...edit, branchIds: e.target.checked ? [...(edit.branchIds ?? []), b.id] : (edit.branchIds ?? []).filter((x) => x !== b.id) })} /> {b.name}{other && ` (مع ${other.displayName})`}</label>
              ))}
            </fieldset>
          )}
          {!isNew && <Segmented label="الحالة" value={edit.isActive ? "1" : "0"} onChange={(v) => setEdit({ ...edit, isActive: v === "1" })}
            options={[{ value: "1", label: "فعّال" }, { value: "0", label: "موقوف" }]} />}
        </Sheet>
      )}
    </section>
  );
}
