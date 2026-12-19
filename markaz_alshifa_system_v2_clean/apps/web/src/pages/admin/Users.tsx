// الإعداد: الحسابات، وأدوارها، وما مُنح لكل حساب أو سُحب منه زيادة على دوره (ADR-0017).
// الأدوار تأتي من الخادم (جدول roles): دور جديد يظهر هنا دون تعديل هذه الشاشة.
import { useEffect, useState } from "react";
import { can, effectivePermissions, PERMISSION_GROUPS, PERMISSION_LIST, PERMISSION_SHORT, type Permission, type PermissionOverride, type RoleDTO, type UserDTO } from "@alshifa/domain";
import { api, errorText } from "../../lib/api";
import { useSync } from "../../lib/sync";
import type { User } from "../../lib/api";
import { Badge, Field, Notice, Segmented, Sheet } from "../../components/ui";
import { useAction } from "./parts";

type Draft = Partial<UserDTO> & { password?: string; email?: string; mustChangePassword?: boolean };
type Catalog = { roles: RoleDTO[]; permissions: Record<Permission, string> };

export function Users({ arg, me }: { arg?: string; me: User }) {
  const { data } = useSync();
  const { run, busy, note } = useAction();
  const [users, setUsers] = useState<UserDTO[] | null>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const fresh = (): Draft => ({ role: catalog?.roles.find((r) => r.onePerBranch)?.code ?? "supervisor", branchIds: [], circleIds: [], password: "", mustChangePassword: true });
  const [edit, setEdit] = useState<Draft | null>(null);
  const [perms, setPerms] = useState<UserDTO | null>(null);
  /** تأكيد حفظ الأذونات: النافذة تُغلق عند النجاح، فيظهر هنا */
  const [savedFor, setSavedFor] = useState<string | null>(null);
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
      {savedFor && <Notice tone="ok">حُفظت أذونات {savedFor}.</Notice>}
      {orphan && users && !linked && <Notice>فرع {orphan.name} بلا مشرف. اضغط «تعديل» عند من سيشرف عليه وحدد الفرع، أو أضف حساباً جديداً.</Notice>}
      {arg === "password" && <Notice>اضغط «تعديل» عند صاحب الحساب، واكتب كلمة المرور الجديدة.</Notice>}
      <button className="btn btn-primary btn-sm" disabled={!catalog} onClick={() => setEdit(fresh())}>إضافة حساب</button>
      {users && (
        // بطاقة لكل حساب بدل الجدول: الجدول كان يتجاوز عرض الجوال (17 ديسمبر 2026). نمط بطاقات «الأدوار» المعتمد.
        <ul className="account-cards">{users.map((u) => (
          <li key={u.id} className="account-card" data-active={u.isActive}>
            <div className="account-card-top">
              <strong>{u.displayName}</strong>
              {!u.isActive && <Badge tone="neutral">موقوف</Badge>}
            </div>
            <span className="ltr account-username">{u.username}</span>
            <ul className="role-chips">
              {/* الاسم الظاهر قد يكون اسم الدور نفسه: لا يُكرر */}
              {u.roleLabel !== u.displayName && <li>{u.roleLabel}</li>}
              {u.scope === "circles"
                ? (u.circleIds?.length ? u.circleIds.map((id) => <li key={id}>{data.circles.find((c) => c.id === id)?.name ?? `حلقة ${id}`}</li>) : <li>بلا حلقة</li>)
                : u.scope === "assigned"
                  ? (u.branchIds.length ? u.branchIds.map((id) => <li key={id}>{data.branches.find((b) => b.id === id)?.name}</li>) : <li>بلا فرع</li>)
                  : <li>كل الفروع</li>}
              {u.overrides.length > 0 && <li className="exceptions"><span className="num">{u.overrides.length}</span> استثناء</li>}
            </ul>
            <div className="account-actions">
              <button className="btn btn-quiet btn-sm" onClick={() => setEdit({ ...u, password: "" })}>تعديل</button>
              {catalog && <button className="btn btn-quiet btn-sm" onClick={() => { setSavedFor(null); setPerms(u); }}>الأذونات</button>}
            </div>
          </li>
        ))}</ul>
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
          {isNew && catalog && <Segmented label="الدور" value={edit.role ?? ""} onChange={(role: string) => setEdit({ ...edit, role, branchIds: [], circleIds: [] })}
            options={catalog.roles.map((r) => ({ value: r.code, label: r.label }))} />}
          <Field label={isNew ? "كلمة المرور" : "كلمة مرور جديدة (اتركها فارغة للإبقاء)"} hint="8 أحرف على الأقل. تغييرها يُخرج الحساب من كل أجهزته.">
            <input className="input ltr" type="password" autoComplete="new-password" value={edit.password ?? ""} onChange={(e) => setEdit({ ...edit, password: e.target.value })} /></Field>
          {isNew && (
            <>
              <div className="actions-row">
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => setEdit({ ...edit, password: `M${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}x` })}>توليد كلمة مؤقتة</button>
              </div>
              <label className="check"><input type="checkbox" checked={edit.mustChangePassword !== false}
                onChange={(e) => setEdit({ ...edit, mustChangePassword: e.target.checked })} /> تغيير كلمة المرور عند أول دخول</label>
              {edit.username && edit.password && (
                <div className="actions-row">
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => navigator.clipboard?.writeText(`اسم المستخدم: ${edit.username}\nكلمة المرور: ${edit.password}\nالرابط: ${location.origin}${location.pathname}`)}>نسخ بيانات الدخول</button>
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => {
                    const text = encodeURIComponent(`بيانات دخولك:\nاسم المستخدم: ${edit.username}\nكلمة المرور: ${edit.password}\nالرابط: ${location.origin}${location.pathname}`);
                    window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
                  }}>فتح واتساب</button>
                </div>
              )}
            </>
          )}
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
          {(editRole?.scope ?? edit.scope) === "circles" && (
            <fieldset className="checks"><legend>حلقات المعلم</legend>
              {data.branches.map((b) => (
                <div key={b.id}>
                  <strong>فرع {b.name}</strong>
                  {data.circles.filter((c) => c.branchId === b.id && c.status === "active").map((c) => (
                    <label key={c.id}>
                      <input type="checkbox" checked={edit.circleIds?.includes(c.id) ?? false}
                        onChange={(e) => setEdit({ ...edit, circleIds: e.target.checked
                          ? [...(edit.circleIds ?? []), c.id]
                          : (edit.circleIds ?? []).filter((id) => id !== c.id) })} /> {c.name}
                    </label>
                  ))}
                </div>
              ))}
            </fieldset>
          )}
          {!isNew && <Segmented label="الحالة" value={edit.isActive ? "1" : "0"} onChange={(v) => setEdit({ ...edit, isActive: v === "1" })}
            options={[{ value: "1", label: "فعّال" }, { value: "0", label: "موقوف" }]} />}
        </Sheet>
      )}
      {perms && catalog && <Overrides user={perms} catalog={catalog} onClose={(saved) => { setSavedFor(saved ? perms.displayName : null); setPerms(null); if (saved) void load(); }} />}
    </section>
  );
}

/** سيناريو 2: منح إذن لحساب أو سحبه منه دون تغيير دوره ولا الشيفرة. */
function Overrides({ user, catalog, onClose }: { user: UserDTO; catalog: Catalog; onClose: (saved: boolean) => void }) {
  // التصميم المعتمد (17 ديسمبر 2026): الشكل 3 «مفتاح لكل صلاحية» في docs/design/account-permissions/options.png
  const { run, busy, note } = useAction();
  const fromRole = new Set(catalog.roles.find((r) => r.code === user.role)?.permissions ?? []);
  // حال كل مفتاح: ما يملكه فعلاً (دوره مع الاستثناءات)
  const [on, setOn] = useState<Set<Permission>>(() => new Set(effectivePermissions([...fromRole], user.overrides)));
  /** الاستثناءات تُشتق من الفرق عن الدور: إرجاع المفتاح إلى حال الدور يُلغي الاستثناء بدل أن يخزّنه */
  const overrides = (): PermissionOverride[] => PERMISSION_LIST.flatMap((p): PermissionOverride[] =>
    on.has(p) === fromRole.has(p) ? [] : [{ permission: p, effect: on.has(p) ? "grant" : "revoke" }]);
  const flip = (p: Permission) => setOn((cur) => { const next = new Set(cur); if (next.has(p)) next.delete(p); else next.add(p); return next; });
  return (
    <Sheet open title={`أذونات ${user.displayName}`} onClose={() => onClose(false)}
      footer={<button className="btn btn-primary" disabled={busy} onClick={async () => {
        if (await run(() => api(`/admin/users/${user.id}/permissions`, { method: "PUT", body: { overrides: overrides() } }), "حُفظت الأذونات.")) onClose(true);
      }}>حفظ</button>}>
      {note}
      {PERMISSION_GROUPS.map(([label, ps]) => (
        <div key={label} className="switch-group" role="group" aria-label={label}>
          <span className="switch-group-name">{label}</span>
          {ps.map((p) => {
            const differs = on.has(p) !== fromRole.has(p);
            return (
              <label key={p} className="switch-row" title={catalog.permissions[p]}>
                <span>{PERMISSION_SHORT[p]}</span>
                {differs && <span className="differs" aria-label="يختلف عن دوره" />}
                <button type="button" role="switch" className="switch" aria-checked={on.has(p)} aria-label={PERMISSION_SHORT[p]} onClick={() => flip(p)} />
              </label>
            );
          })}
        </div>
      ))}
    </Sheet>
  );
}
