// الأدوار والصلاحيات (سيناريو 3، ADR-0017)، من «الإعدادات»: قائمة الأدوار، ثم صفحة الدور بكل الصلاحيات
// مفاتيحَ في مجموعات، ولكل مجموعة زر «الكل». الأدوار بيانات في الخادم: التغيير يسري فوراً دون تحديث التطبيق.
import { useEffect, useState } from "react";
import { PERMISSION_GROUPS, PERMISSION_LIST, PERMISSION_SHORT, type DataScope, type Permission, type RoleDTO, type Workspace } from "@alshifa/domain";
import { api, errorText } from "../../lib/api";
import { go, href } from "../../lib/router";
import { NavIcon } from "../../components/Icon";
import { Field, Notice, PageHead, Segmented } from "../../components/ui";
import { SaveBar, SwitchRow, useAction } from "./parts";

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
  return arg ? <RolePage key={arg} catalog={catalog} code={arg} onSaved={load} flash={flash} /> : <RoleList catalog={catalog} />;
}

const accountsWord = (n: number) => `${n} ${n === 1 ? "حساب" : n === 2 ? "حسابان" : n >= 3 && n <= 10 ? "حسابات" : "حساباً"}`;

function RoleList({ catalog }: { catalog: Catalog }) {
  return (
    <div className="admin-page">
      <PageHead back={href("settings")} title="الأدوار والصلاحيات"
        actions={<a className="icon-btn" href={href("roles/new")} aria-label="دور جديد"><NavIcon name="plus" /></a>} />
      <ul className="decide-rows">
        {catalog.roles.map((r) => (
          <li key={r.code}>
            <a className="decide-row" href={href(`roles/${r.code}`)}>
              <span className="decide-icon"><NavIcon name="shield" /></span>
              <span className="decide-text"><b>{r.label}</b><small><span className="num">{r.permissions.length}/{PERMISSION_LIST.length}</span> صلاحية · {accountsWord(r.accounts)} · {SCOPE[r.scope]}</small></span>
              <NavIcon name="chev" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface Draft { label: string; workspace: Workspace; scope: DataScope; onePerBranch: boolean; permissions: Permission[] }

const sameSet = (a: readonly string[], b: readonly string[]) => [...a].sort().join() === [...b].sort().join();

function RolePage({ catalog, code, onSaved, flash }: { catalog: Catalog; code: string; onSaved: () => Promise<unknown>; flash: string | null }) {
  const isNew = code === "new";
  const current = catalog.roles.find((r) => r.code === code);
  const { run, busy, note } = useAction();
  const [from, setFrom] = useState("");
  const [draft, setDraft] = useState<Draft>(() => current
    ? { label: current.label, workspace: current.workspace, scope: current.scope, onePerBranch: current.onePerBranch, permissions: current.permissions }
    : { label: "", workspace: "supervisor", scope: "assigned", onePerBranch: false, permissions: [] });
  if (!isNew && !current) return <Notice tone="error">الدور غير موجود. <a href={href("roles")}>الأدوار</a></Notice>;

  const has = new Set(draft.permissions);
  const setMany = (ps: readonly Permission[], on: boolean) => setDraft({ ...draft, permissions: PERMISSION_LIST.filter((x) => (ps.includes(x) ? on : has.has(x))) });
  const changed = isNew || draft.label !== current!.label || !sameSet(draft.permissions, current!.permissions);

  const save = async () => {
    // الرمز تقني لا يظهر في أي شاشة: يُولَّد للدور الجديد
    const target = isNew ? `r${Date.now().toString(36)}` : code;
    const body = { label: draft.label, permissions: draft.permissions, workspace: draft.workspace, scope: draft.scope, onePerBranch: draft.onePerBranch, create: isNew };
    if (!(await run(() => api(`/admin/roles/${target}`, { method: "PUT", body }), "حُفظ."))) return;
    await onSaved();
    if (isNew) { pendingFlash = `أُنشئ دور ${draft.label}.`; go(`roles/${target}`); }
  };

  return (
    <div className="admin-page role-page">
      <PageHead back={href("roles")} title={isNew ? "دور جديد" : current!.label} />
      {!isNew && (
        <div className="chips" role="group" aria-label="الأدوار">
          {catalog.roles.map((r) => <a key={r.code} className="chip" href={href(`roles/${r.code}`)} data-on={r.code === code} aria-current={r.code === code ? "page" : undefined}>{r.label}</a>)}
        </div>
      )}
      <div aria-live="polite">{flash && <Notice tone="ok">{flash}</Notice>}{note}</div>
      <dl className="mr-kpis">
        <div><dd className="num">{draft.permissions.length}/{PERMISSION_LIST.length}</dd><dt>يستطيع</dt></div>
        <div><dd className="num">{current?.accounts ?? 0}</dd><dt>حسابات</dt></div>
        <div><dd className="kpi-text">{SCOPE[draft.scope]}</dd><dt>يرى</dt></div>
      </dl>
      <Field label="الاسم"><input className="input" placeholder="معلم" value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} /></Field>
      {isNew && (
        <>
          <Field label="يرى"><Segmented label="يرى" value={draft.scope} onChange={(scope: DataScope) => setDraft({ ...draft, scope, onePerBranch: scope === "assigned" && draft.onePerBranch })}
            options={[{ value: "assigned", label: "فروعه" }, { value: "circles", label: "حلقاته" }, { value: "all", label: "كل الفروع" }]} /></Field>
          <Field label="الشاشات"><Segmented label="الشاشات" value={draft.workspace} onChange={(workspace: Workspace) => setDraft({ ...draft, workspace })}
            options={(Object.keys(WORKSPACE) as Workspace[]).map((w) => ({ value: w, label: WORKSPACE[w] }))} /></Field>
          {draft.scope === "assigned" && <ul className="switch-list"><SwitchRow label="واحد لكل فرع" on={draft.onePerBranch} onChange={(onePerBranch) => setDraft({ ...draft, onePerBranch })} /></ul>}
          <Field label="يبدأ مثل">
            <select className="input" value={from} onChange={(e) => { const f = e.target.value; setFrom(f); setDraft({ ...draft, permissions: catalog.roles.find((r) => r.code === f)?.permissions ?? [] }); }}>
              <option value="">—</option>
              {catalog.roles.map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
            </select></Field>
        </>
      )}
      {PERMISSION_GROUPS.map(([label, ps]) => {
        const all = ps.every((p) => has.has(p));
        return (
          <section key={label} aria-label={label}>
            <div className="perm-head">
              <h2 className="home-title">{label} <span className="num count-soft">({ps.filter((p) => has.has(p)).length}/{ps.length})</span></h2>
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => setMany(ps, !all)}>{all ? "منع الكل" : "سماح الكل"}</button>
            </div>
            <ul className="switch-list">
              {ps.map((p) => <SwitchRow key={p} label={PERMISSION_SHORT[p]} sub={catalog.permissions[p]} on={has.has(p)} onChange={(on) => setMany([p], on)} />)}
            </ul>
          </section>
        );
      })}
      <SaveBar label={isNew ? "إنشاء" : "حفظ"} busy={busy} disabled={!changed || !draft.label.trim()} onSave={save} />
    </div>
  );
}
