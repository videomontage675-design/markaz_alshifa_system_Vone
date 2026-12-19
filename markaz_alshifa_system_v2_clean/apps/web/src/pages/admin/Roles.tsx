// الإعداد: الأدوار (سيناريو 3، ADR-0017). التصميم المعتمد (16 ديسمبر 2026): الجمع بين الشكلين 1 و4 في
// docs/design/roles/options.png، ثم تخفيف النص بطلب صاحب المشروع: أسماء قصيرة وشارات، لا جمل ولا تلميحات.
// الأدوار بيانات في الخادم: إنشاء دور أو تغيير صلاحياته يسري فوراً دون تحديث التطبيق.
import { useEffect, useState } from "react";
import { PERMISSION_LIST, PERMISSION_SHORT, type DataScope, type Permission, type RoleDTO, type Workspace } from "@alshifa/domain";
import { api, errorText } from "../../lib/api";
import { go, href } from "../../lib/router";
import { Field, Notice, Segmented } from "../../components/ui";
import { useAction } from "./parts";

type Catalog = { roles: RoleDTO[]; permissions: Record<Permission, string> };

const WORKSPACE: Record<Workspace, string> = { supervisor: "المشرف", manager: "المديرة", admin: "الإعداد" };
const SCOPE: Record<DataScope, string> = { all: "كل الفروع", assigned: "فروعه", circles: "حلقاته" };

/** رسالة الإنشاء خارج المكوّن: التطبيق يعيد تركيب الصفحة مع كل رابط، فتبقى للصفحة التالية مرة واحدة. */
let pendingFlash: string | null = null;

/** arg: رمز الدور لصفحته، أو new لدور جديد. ودونه قائمة الأدوار. */
export function Roles({ arg }: { arg?: string }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [flash] = useState<string | null>(() => { const f = pendingFlash; pendingFlash = null; return f; });
  const load = () => api<Catalog>("/admin/roles").then(setCatalog).catch((e) => setErr(errorText(e)));
  useEffect(() => { void load(); }, []);
  if (err) return <Notice tone="error">{err}</Notice>;
  if (!catalog) return <p className="sub" role="status">جارٍ التحميل…</p>;
  return (
    <>
      {flash && <Notice tone="ok">{flash}</Notice>}
      {arg ? <RolePage key={arg} catalog={catalog} code={arg} onSaved={load} /> : <RoleList catalog={catalog} />}
    </>
  );
}

/** شارات الدور: نطاقه، وشاشاته، وحساباته، وعدد صلاحياته. */
const RoleChips = ({ r }: { r: Pick<RoleDTO, "scope" | "workspace" | "accounts" | "permissions"> }) => (
  <ul className="role-chips">
    <li>{SCOPE[r.scope]}</li>
    <li>{WORKSPACE[r.workspace]}</li>
    <li><span className="num">{r.accounts}</span> حساب</li>
    <li><span className="num">{r.permissions.length}</span> صلاحية</li>
  </ul>
);

// ─── الشكل 1: بطاقة لكل دور ───────────────────────────────────────
function RoleList({ catalog }: { catalog: Catalog }) {
  return (
    <section className="admin-section">
      <a className="btn btn-primary btn-sm" href={href("admin/roles/new")}>+ دور جديد</a>
      <ul className="role-cards">
        {catalog.roles.map((r) => (
          <li key={r.code}>
            <a className="role-card" href={href(`admin/roles/${r.code}`)}>
              <h3>{r.label}</h3>
              <RoleChips r={r} />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ─── الشكل 4: يستطيع / لا يستطيع ───────────────────────────────────
interface Draft { label: string; workspace: Workspace; scope: DataScope; onePerBranch: boolean; permissions: Permission[] }

const sameSet = (a: readonly string[], b: readonly string[]) => [...a].sort().join() === [...b].sort().join();

function RolePage({ catalog, code, onSaved }: { catalog: Catalog; code: string; onSaved: () => Promise<unknown> }) {
  const isNew = code === "new";
  const current = catalog.roles.find((r) => r.code === code);
  const { run, busy, note } = useAction();
  const [from, setFrom] = useState("");
  const [draft, setDraft] = useState<Draft>(() => current
    ? { label: current.label, workspace: current.workspace, scope: current.scope, onePerBranch: current.onePerBranch, permissions: current.permissions }
    : { label: "", workspace: "supervisor", scope: "assigned", onePerBranch: false, permissions: [] });
  if (!isNew && !current) return <Notice tone="error">الدور غير موجود. <a href={href("admin/roles")}>الأدوار</a></Notice>;

  const has = new Set(draft.permissions);
  const toggle = (p: Permission) => setDraft({ ...draft, permissions: PERMISSION_LIST.filter((x) => (x === p ? !has.has(x) : has.has(x))) });
  const changed = isNew || draft.label !== current!.label || !sameSet(draft.permissions, current!.permissions);
  const yes = PERMISSION_LIST.filter((p) => has.has(p));
  const no = PERMISSION_LIST.filter((p) => !has.has(p));

  const save = async () => {
    // الرمز تقني لا يظهر في أي شاشة: يُولَّد للدور الجديد
    const target = isNew ? `r${Date.now().toString(36)}` : code;
    const body = { label: draft.label, permissions: draft.permissions, workspace: draft.workspace, scope: draft.scope, onePerBranch: draft.onePerBranch, create: isNew };
    if (!(await run(() => api(`/admin/roles/${target}`, { method: "PUT", body }), "حُفظ."))) return;
    await onSaved();
    if (isNew) { pendingFlash = `أُنشئ دور ${draft.label}.`; go(`admin/roles/${target}`); }
  };

  /** الصلاحيات شارات: لمسة الشارة تنقلها إلى القائمة الأخرى. الاسم الكامل في التلميح. */
  const chips = (list: Permission[], on: boolean) => (
    <ul className={`perm-chips${on ? " on" : ""}`}>{list.map((p) => (
      <li key={p}><button type="button" title={catalog.permissions[p]} aria-label={`${on ? "منع" : "سماح"}: ${catalog.permissions[p]}`}
        onClick={() => toggle(p)}>{PERMISSION_SHORT[p]}<span aria-hidden>{on ? "×" : "+"}</span></button></li>
    ))}</ul>
  );

  return (
    <section className="admin-section role-page">
      <a className="back" href={href("admin/roles")}>الأدوار</a>
      {note}
      {isNew ? (
        <div className="role-form">
          <Field label="الاسم"><input className="input" placeholder="معلم" value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} /></Field>
          <Field label="يرى"><Segmented label="يرى" value={draft.scope} onChange={(scope: DataScope) => setDraft({ ...draft, scope, onePerBranch: scope === "assigned" && draft.onePerBranch })}
            options={[{ value: "assigned", label: "فروعه" }, { value: "circles", label: "حلقاته" }, { value: "all", label: "كل الفروع" }]} /></Field>
          <Field label="الشاشات"><Segmented label="الشاشات" value={draft.workspace} onChange={(workspace: Workspace) => setDraft({ ...draft, workspace })}
            options={(Object.keys(WORKSPACE) as Workspace[]).map((w) => ({ value: w, label: WORKSPACE[w] }))} /></Field>
          {draft.scope === "assigned" && (
            <label className="check"><input type="checkbox" checked={draft.onePerBranch} onChange={(e) => setDraft({ ...draft, onePerBranch: e.target.checked })} />
              واحد لكل فرع</label>
          )}
          <Field label="يبدأ مثل">
            <select className="input" value={from} onChange={(e) => { const f = e.target.value; setFrom(f); setDraft({ ...draft, permissions: catalog.roles.find((r) => r.code === f)?.permissions ?? [] }); }}>
              <option value="">—</option>
              {catalog.roles.map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
            </select></Field>
        </div>
      ) : (
        <>
          <h2 className="role-title">{current!.label}</h2>
          <RoleChips r={{ ...current!, permissions: draft.permissions }} />
          <Field label="الاسم"><input className="input" value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} /></Field>
        </>
      )}

      <div className="perm-col">
        <h3 className="perm-yes">يستطيع <span className="num">{yes.length}</span></h3>
        {yes.length ? chips(yes, true) : <p className="sub">—</p>}
      </div>
      <div className="perm-col">
        <h3 className="perm-no">لا يستطيع <span className="num">{no.length}</span></h3>
        {chips(no, false)}
      </div>

      <button className="btn btn-primary" disabled={busy || !changed || !draft.label.trim()} onClick={save}>{isNew ? "إنشاء" : "حفظ"}</button>
    </section>
  );
}
