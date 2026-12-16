// الإعداد: الحسابات، وأدوارها، وما مُنح لكل حساب أو سُحب منه زيادة على دوره (ADR-0017، مقترح).
// الأدوار تأتي من الخادم (جدول roles): دور جديد يظهر هنا دون تعديل هذه الشاشة.
import { useEffect, useState } from "react";
import { can, PERMISSION_SHORT, type Permission, type PermissionOverride, type RoleDTO, type UserDTO } from "@alshifa/domain";
import { api, errorText } from "../../lib/api";
import { useSync } from "../../lib/sync";
import type { User } from "../../lib/api";
import { Badge, Field, Notice, Segmented, Sheet } from "../../components/ui";
import { useAction } from "./parts";

type Draft = Partial<UserDTO> & { password?: string; email?: string };
type Catalog = { roles: RoleDTO[]; permissions: Record<Permission, string> };

export function Users({ arg, me }: { arg?: string; me: User }) {
  const { data } = useSync();
  const { run, busy, note } = useAction();
  const [users, setUsers] = useState<UserDTO[] | null>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const fresh = (): Draft => ({ role: catalog?.roles.find((r) => r.onePerBranch)?.code ?? "supervisor", branchIds: [], password: "" });
  const [edit, setEdit] = useState<Draft | null>(null);
  const [perms, setPerms] = useState<UserDTO | null>(null);
  const load = () => api<{ users: UserDTO[] }>("/admin/users").then((r) => setUsers(r.users)).catch((e) => setErr(errorText(e)));
  useEffect(() => {
    void load();
    if (can(me, "access.manage")) void api<Catalog>("/admin/roles").then(setCatalog).catch((e) => setErr(errorText(e)));
  }, []);
  useEffect(() => { if (arg === "new" && catalog) setEdit(fresh()); }, [arg, catalog]);
  if (!data) return null;
  const roleOf = (code?: string) => catalog?.roles.find((r) => r.code === code);
  const isNew = edit && !edit.id;
  const editRole = roleOf(edit?.role);
  const orphan = arg?.startsWith("branch-") ? data.branches.find((b) => b.id === Number(arg.slice(7))) : undefined;
  const linked = orphan && users?.some((u) => u.isActive && u.workspace === "supervisor" && u.branchIds.includes(orphan.id));
  return (
    <section className="admin-section">
      {note}{err && <Notice tone="error">{err}</Notice>}
      {orphan && users && !linked && <Notice>فرع {orphan.name} بلا مشرف. اضغط «تعديل» عند من سيشرف عليه وحدد الفرع، أو أضف حساباً جديداً.</Notice>}
      {arg === "password" && <Notice>اضغط «تعديل» عند صاحب الحساب، واكتب كلمة المرور الجديدة.</Notice>}
      <button className="btn btn-primary btn-sm" disabled={!catalog} onClick={() => setEdit(fresh())}>إضافة حساب</button>
      {users && (
        <div className="table-wrap">
          <table className="report">
            <thead><tr><th>الاسم</th><th>اسم المستخدم</th><th>الدور</th><th>الفروع</th><th>الحالة</th><th></th></tr></thead>
            <tbody>{users.map((u) => (
              <tr key={u.id}>
                <td>{u.displayName}</td><td className="ltr">{u.username}</td>
                <td>{u.roleLabel}{u.overrides.length > 0 && <> <Badge tone="neutral">{u.overrides.length} استثناء</Badge></>}</td>
                <td>{u.scope === "assigned" ? (u.branchIds.map((id) => data.branches.find((b) => b.id === id)?.name).join("، ") || "—") : "كل الفروع"}</td>
                <td><Badge tone={u.isActive ? "ok" : "neutral"}>{u.isActive ? "فعّال" : "موقوف"}</Badge></td>
                <td>
                  <button className="btn btn-quiet btn-sm" onClick={() => setEdit({ ...u, password: "" })}>تعديل</button>
                  {catalog && <button className="btn btn-quiet btn-sm" onClick={() => setPerms(u)}>الأذونات</button>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {edit && (
        <Sheet open title={isNew ? "حساب جديد" : `تعديل ${edit.displayName}`} onClose={() => setEdit(null)}
          footer={<button className="btn btn-primary" disabled={busy} onClick={async () => {
            const { overrides: _o, roleLabel: _l, workspace: _w, scope: _s, ...rest } = edit;
            const body = { ...rest, password: edit.password || undefined };
            const ok = await run(() => isNew ? api("/admin/users", { body }) : api(`/admin/users/${edit.id}`, { method: "PATCH", body }),
              isNew ? `أُنشئ حساب ${edit.username}. سلّم كلمة المرور لصاحبه شخصياً.` : "حُفظ الحساب.");
            if (ok) { setEdit(null); void load(); }
          }}>حفظ</button>}>
          {isNew && <Field label="اسم المستخدم" hint="حروف لاتينية صغيرة وأرقام، مثل sup.anaqib">
            <input className="input ltr" autoCapitalize="none" value={edit.username ?? ""} onChange={(e) => setEdit({ ...edit, username: e.target.value })} /></Field>}
          <Field label="الاسم الظاهر"><input className="input" value={edit.displayName ?? ""} onChange={(e) => setEdit({ ...edit, displayName: e.target.value })} /></Field>
          {isNew && catalog && <Segmented label="الدور" value={edit.role ?? ""} onChange={(role: string) => setEdit({ ...edit, role, branchIds: [] })}
            options={catalog.roles.map((r) => ({ value: r.code, label: r.label }))} />}
          <Field label={isNew ? "كلمة المرور" : "كلمة مرور جديدة (اتركها فارغة للإبقاء)"} hint="8 أحرف على الأقل. تغييرها يُخرج الحساب من كل أجهزته.">
            <input className="input ltr" type="password" autoComplete="new-password" value={edit.password ?? ""} onChange={(e) => setEdit({ ...edit, password: e.target.value })} /></Field>
          <Field label="البريد (اختياري)">
            <input className="input ltr" type="email" value={edit.email ?? ""} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Field>
          {(editRole?.scope ?? edit.scope) === "assigned" && (
            <fieldset className="checks"><legend>فروع {editRole?.label ?? edit.roleLabel}</legend>
              {/* دور «واحد للفرع» (المشرف): ما له صاحب آخر من الدور نفسه لا يُختار حتى يُزال من حسابه */}
              {data.branches.map((b) => ({ b, other: (editRole?.onePerBranch ?? true) ? users?.find((u) => u.id !== edit.id && u.role === edit.role && u.branchIds.includes(b.id)) : undefined }))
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
      {perms && catalog && <Overrides user={perms} catalog={catalog} onClose={(saved) => { setPerms(null); if (saved) void load(); }} />}
    </section>
  );
}

/** سيناريو 2: منح إذن لحساب أو سحبه منه دون تغيير دوره ولا الشيفرة. */
function Overrides({ user, catalog, onClose }: { user: UserDTO; catalog: Catalog; onClose: (saved: boolean) => void }) {
  const { run, busy, note } = useAction();
  const fromRole = new Set(catalog.roles.find((r) => r.code === user.role)?.permissions ?? []);
  const [list, setList] = useState<PermissionOverride[]>(user.overrides);
  const stateOf = (p: Permission) => list.find((o) => o.permission === p)?.effect ?? "role";
  const set = (p: Permission, v: string) => setList([...list.filter((o) => o.permission !== p), ...(v === "role" ? [] : [{ permission: p, effect: v as "grant" | "revoke" }])]);
  return (
    <Sheet open title={`أذونات ${user.displayName}`} onClose={() => onClose(false)}
      footer={<button className="btn btn-primary" disabled={busy} onClick={async () => {
        if (await run(() => api(`/admin/users/${user.id}/permissions`, { method: "PUT", body: { overrides: list } }), "حُفظت الأذونات. تسري من الطلب التالي.")) onClose(true);
      }}>حفظ</button>}>
      {note}
      {(Object.keys(catalog.permissions) as Permission[]).map((p) => (
        <div key={p} className="perm-override" data-from-role={fromRole.has(p)} title={catalog.permissions[p]}>
          <span>{PERMISSION_SHORT[p]}</span>
          <Segmented label={PERMISSION_SHORT[p]} value={stateOf(p)} onChange={(v: string) => set(p, v)}
            options={[{ value: "role", label: fromRole.has(p) ? "✓ الدور" : "الدور" }, { value: "grant", label: "منح" }, { value: "revoke", label: "سحب" }]} />
        </div>
      ))}
    </Sheet>
  );
}
