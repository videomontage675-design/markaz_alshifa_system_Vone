// نافذة الحساب (إنشاء أو تعديل) ونافذة أذوناته (ADR-0017). تُفتح من «الأشخاص» ومن صفحة الفرع.
// الأدوار تأتي من الخادم (جدول roles): دور جديد يظهر هنا دون تعديل هذه الشاشة.
import { useState } from "react";
import { effectivePermissions, PERMISSION_GROUPS, PERMISSION_LIST, PERMISSION_SHORT, type Permission, type PermissionOverride, type RoleDTO, type UserDTO } from "@alshifa/domain";
import { api } from "../../lib/api";
import { useSync } from "../../lib/sync";
import { Field, Segmented, Sheet } from "../../components/ui";
import { SwitchRow, useAction } from "./parts";

export type Draft = Partial<UserDTO> & { password?: string; email?: string; mustChangePassword?: boolean };
export type Catalog = { roles: RoleDTO[]; permissions: Record<Permission, string> };

/** حساب جديد يبدأ بدور «واحد لكل فرع» (المشرف)، ومعه فرعه إن فُتح من فرع بلا مشرف. */
export const freshDraft = (catalog: Catalog | null, branchId?: number): Draft =>
  ({ role: catalog?.roles.find((r) => r.onePerBranch)?.code ?? "supervisor", branchIds: branchId ? [branchId] : [], circleIds: [], password: "", mustChangePassword: true });

export function AccountSheet({ draft, users, catalog, onClose }: { draft: Draft; users: UserDTO[]; catalog: Catalog | null; onClose: (msg?: string) => void }) {
  const { data } = useSync();
  const { run, busy, note } = useAction();
  const [edit, setEdit] = useState<Draft>(draft);
  if (!data) return null;
  const roleOf = (code?: string) => catalog?.roles.find((r) => r.code === code);
  const isNew = !edit.id;
  const editRole = roleOf(edit.role);
  return (
    <Sheet open title={isNew ? "حساب جديد" : `تعديل ${edit.displayName}`} onClose={() => onClose()}
          footer={<button className="btn btn-primary" disabled={busy} onClick={async () => {
            const { overrides: _o, roleLabel: _l, workspace: _w, scope: _s, ...rest } = edit;
            const body = { ...rest, password: edit.password || undefined };
            const done = isNew ? `أُنشئ حساب ${edit.username}. سلّم كلمة المرور لصاحبه شخصياً.` : "حُفظ الحساب.";
            if (await run(() => isNew ? api("/admin/users", { body }) : api(`/admin/users/${edit.id}`, { method: "PATCH", body }), done)) onClose(done);
          }}>حفظ</button>}>
          {note}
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
              <ul className="switch-list"><SwitchRow label="تغيير كلمة المرور عند أول دخول" on={edit.mustChangePassword !== false} onChange={(on) => setEdit({ ...edit, mustChangePassword: on })} /></ul>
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
              {data.branches.map((b) => ({ b, other: (editRole?.onePerBranch ?? true) ? users.find((u) => u.id !== edit.id && u.role === edit.role && u.branchIds.includes(b.id)) : undefined }))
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
  );
}

/** سيناريو 2: منح إذن لحساب أو سحبه منه دون تغيير دوره ولا الشيفرة. */
export function Overrides({ user, catalog, onClose }: { user: UserDTO; catalog: Catalog; onClose: (saved: boolean) => void }) {
  // التصميم المعتمد (17 ديسمبر 2026): الشكل 3 «مفتاح لكل صلاحية» في docs/03-design/screens/account-permissions/options.png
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
        <section key={label} aria-label={label}>
          <h3 className="home-title">{label}</h3>
          <ul className="switch-list">
            {ps.map((p) => <SwitchRow key={p} label={PERMISSION_SHORT[p]} on={on.has(p)} differs={on.has(p) !== fromRole.has(p)} onChange={() => flip(p)} />)}
          </ul>
        </section>
      ))}
    </Sheet>
  );
}
