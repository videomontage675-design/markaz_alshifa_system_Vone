// «الأشخاص» لمسؤول النظام: المعلمون والحسابات في قائمة واحدة، بحث وتصفية بالدور، والخيارات في نافذة من الأسفل.
// arg: new (إضافة)، branch-رقم (مشرف لفرع بلا مشرف)، idle (المعلمون بلا حلقة)، u رقم (خيارات حساب).
import { useEffect, useState } from "react";
import { can, type TeacherDTO, type UserDTO } from "@alshifa/domain";
import { api, errorText, type User } from "../../lib/api";
import { useSync } from "../../lib/sync";
import { go, href } from "../../lib/router";
import { NavIcon, type IconName } from "../../components/Icon";
import { Field, Notice, PageHead, Sheet } from "../../components/ui";
import { AccountSheet, freshDraft, Overrides, type Catalog, type Draft } from "./AccountSheet";
import { TeacherSheet } from "./TeacherSheet";
import { SwitchRow, useAction } from "./parts";

type Group = "teacher" | "supervisor" | "admin";
const GROUPS: [Group | null, string][] = [[null, "الكل"], ["teacher", "معلمون"], ["supervisor", "مشرفون"], ["admin", "إدارة"]];
interface Person { key: string; name: string; sub: string; group: Group; active: boolean; idle: boolean; search: string; user?: UserDTO; teacher?: TeacherDTO }
type Open = { kind: "menu"; user: UserDTO } | { kind: "account"; draft: Draft } | { kind: "perms"; user: UserDTO } | { kind: "password"; user: UserDTO }
  | { kind: "teacher"; teacher?: TeacherDTO } | { kind: "add" };

/** رسالة تبقى بعد الرجوع إلى «people»: الصفحة يُعاد تركيبها مع كل رابط (key في routes). */
let pendingFlash: string | null = null;

export function People({ arg, me }: { arg?: string; me: User }) {
  const { data, online } = useSync();
  const [users, setUsers] = useState<UserDTO[] | null>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [group, setGroup] = useState<Group | null>(arg === "idle" ? "teacher" : null);
  const [open, setOpen] = useState<Open | null>(null);
  const [msg, setMsg] = useState<string | null>(() => { const f = pendingFlash; pendingFlash = null; return f; });
  const { run, busy, note } = useAction();
  const load = () => api<{ users: UserDTO[] }>("/admin/users").then((r) => { setUsers(r.users); return r.users; }).catch((e) => { setErr(errorText(e)); return null; });
  useEffect(() => {
    void load().then((list) => {
      const u = arg?.startsWith("u") ? list?.find((x) => x.id === Number(arg.slice(1))) : undefined;
      if (u) setOpen({ kind: "menu", user: u });
    });
    if (can(me, "access.manage")) void api<Catalog>("/admin/roles").then(setCatalog).catch((e) => setErr(errorText(e)));
  }, []);
  // فرعٌ مشرفه موقوف ما زال له: يُفتح حسابه ليُعاد تفعيله، لا حساب جديد يرفضه الخادم
  const branchArg = arg?.startsWith("branch-") ? Number(arg.slice(7)) : null;
  const held = branchArg !== null ? users?.find((u) => u.workspace === "supervisor" && u.branchIds.includes(branchArg)) : undefined;
  useEffect(() => {
    if (arg === "new") setOpen({ kind: "add" });
    else if (held) setOpen({ kind: "menu", user: held });
    else if (branchArg !== null && users && catalog) setOpen({ kind: "account", draft: freshDraft(catalog, branchArg) });
  }, [arg, catalog, users === null]);
  if (!data) return null;

  const close = (m?: string) => {
    setOpen(null);
    if (m) { setMsg(m); void load(); }
    if (arg && arg !== "idle") { pendingFlash = m ?? null; go("people"); }
  };
  const branchName = (id: number) => data.branches.find((b) => b.id === id)?.name ?? "";
  const circleName = (id: number) => data.circles.find((c) => c.id === id)?.name ?? "";
  const busyTeachers = new Set(data.circles.filter((c) => c.status === "active").map((c) => c.teacherId));
  const people: Person[] = [
    ...data.teachers.map((t): Person => {
      const cs = data.circles.filter((c) => c.teacherId === t.id && c.status === "active").map((c) => c.name);
      return { key: `t${t.id}`, name: t.fullName, group: "teacher", active: t.isActive, idle: t.isActive && !busyTeachers.has(t.id), teacher: t, search: t.fullName,
        sub: ["معلم", cs.length ? cs.join(" · ") : t.isActive ? "بلا حلقة" : "", branchName(t.branchId)].filter(Boolean).join(" · ") };
    }),
    ...(users ?? []).map((u): Person => {
      const g: Group = u.scope === "circles" ? "teacher" : u.workspace === "supervisor" ? "supervisor" : "admin";
      const where = u.scope === "circles" ? (u.circleIds ?? []).map(circleName) : u.scope === "assigned" ? u.branchIds.map(branchName) : [];
      return { key: `u${u.id}`, name: u.displayName, group: g, active: u.isActive, idle: false, user: u, search: `${u.displayName} ${u.username}`,
        sub: [u.roleLabel !== u.displayName ? u.roleLabel : "", ...where].filter(Boolean).join(" · ") };
    }),
  ];
  const q = text.trim().toLowerCase();
  const rank = (p: Person) => (p.idle ? 0 : p.active ? 1 : 2);
  const shown = people.filter((p) => (!group || p.group === group) && (!q || p.search.toLowerCase().includes(q)) && (arg !== "idle" || p.idle))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, "ar"));
  const icon = (p: Person): IconName => (!p.active ? "away" : p.idle ? "assign" : "person");

  return (
    <div className="admin-page">
      <PageHead title="الأشخاص" actions={<a className="icon-btn" href={href("people/new")} aria-label="شخص جديد"><NavIcon name="user-plus" /></a>} />
      {err && <Notice tone="error">{err}</Notice>}
      <div aria-live="polite">{msg && <Notice tone="ok">{msg}</Notice>}{note}
        {branchArg !== null && users && !held && !can(me, "access.manage") && <Notice tone="warn">ربط المشرف يحتاج صلاحية إدارة الحسابات.</Notice>}</div>
      <label className="find-box"><NavIcon name="search" />
        <input className="input" type="search" autoComplete="off" aria-label="ابحث بالاسم" placeholder="ابحث بالاسم" value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="chips" role="group" aria-label="الدور">
        {GROUPS.map(([g, l]) => <button key={l} type="button" className="chip" aria-pressed={group === g} data-on={group === g} onClick={() => setGroup(g)}>{l}</button>)}
      </div>
      {arg === "idle" && <a className="chip" href={href("people")} data-on="true">بلا حلقة ✕</a>}
      {!users && !err && <p className="sub" role="status">جارٍ التحميل…</p>}
      {shown.length ? (
        <ul className="ros-rows">
          {shown.map((p) => (
            <li key={p.key} className="ros-row">
              <span className="decide-icon" data-tone={!p.active ? "error" : p.idle ? "warn" : undefined}><NavIcon name={icon(p)} /></span>
              <span className="decide-text"><b>{p.name}</b><small>{p.sub}</small></span>
              {!p.active ? <span className="badge" data-tone="error">موقوف</span> : p.idle && <span className="badge">بلا حلقة</span>}
              <button type="button" className="icon-btn" aria-label={`خيارات ${p.name}`}
                onClick={() => setOpen(p.user ? { kind: "menu", user: p.user } : { kind: "teacher", teacher: p.teacher })}><NavIcon name="more" /></button>
            </li>
          ))}
        </ul>
      ) : users && <p className="empty">لا أحد</p>}

      {open?.kind === "add" && (
        <Sheet open title="شخص جديد" onClose={() => close()}>
          <div className="act-list">
            <button type="button" className="act-row" onClick={() => setOpen({ kind: "teacher" })}><span className="decide-icon"><NavIcon name="book" /></span><b>معلم</b></button>
            <button type="button" className="act-row" disabled={!catalog} onClick={() => setOpen({ kind: "account", draft: freshDraft(catalog) })}><span className="decide-icon"><NavIcon name="key" /></span><b>حساب دخول</b></button>
          </div>
        </Sheet>
      )}
      {open?.kind === "menu" && (
        <Sheet open title={open.user.displayName} onClose={() => close()}>
          <p className="sub ltr">{open.user.username}</p>
          <div className="act-list">
            <button type="button" className="act-row" onClick={() => setOpen({ kind: "account", draft: { ...open.user, password: "" } })}><span className="decide-icon"><NavIcon name="pen" /></span><b>البيانات والدور</b></button>
            {catalog && <button type="button" className="act-row" onClick={() => setOpen({ kind: "perms", user: open.user })}><span className="decide-icon"><NavIcon name="shield" /></span><b>الأذونات{open.user.overrides.length > 0 && <span className="num count-soft"> ({open.user.overrides.length})</span>}</b></button>}
            <button type="button" className="act-row" onClick={() => setOpen({ kind: "password", user: open.user })}><span className="decide-icon"><NavIcon name="key" /></span><b>كلمة مرور جديدة</b></button>
            {open.user.id !== me.id && (
              <button type="button" className="act-row" data-tone={open.user.isActive ? "error" : undefined} disabled={busy || !online} onClick={async () => {
                const done = open.user.isActive ? `أُوقف حساب ${open.user.displayName}.` : `أُعيد تفعيل ${open.user.displayName}.`;
                if (await run(() => api(`/admin/users/${open.user.id}`, { method: "PATCH", body: { isActive: !open.user.isActive } }), done)) close(done);
              }}><span className="decide-icon" data-tone={open.user.isActive ? "error" : "ok"}><NavIcon name={open.user.isActive ? "away" : "check"} /></span><b>{open.user.isActive ? "أوقف الحساب" : "أعد تفعيله"}</b></button>
            )}
          </div>
        </Sheet>
      )}
      {open?.kind === "account" && users && <AccountSheet draft={open.draft} users={users} catalog={catalog} onClose={close} />}
      {open?.kind === "perms" && catalog && <Overrides user={open.user} catalog={catalog} onClose={(saved) => close(saved ? `حُفظت أذونات ${open.user.displayName}.` : undefined)} />}
      {open?.kind === "password" && <PasswordSheet user={open.user} onClose={close} />}
      {open?.kind === "teacher" && <TeacherSheet teacher={open.teacher} onClose={close} />}
    </div>
  );
}

function PasswordSheet({ user, onClose }: { user: UserDTO; onClose: (msg?: string) => void }) {
  const { online } = useSync();
  const { run, busy, note } = useAction();
  const [password, setPassword] = useState("");
  // كلمة يسلّمها المسؤول: يغيّرها صاحبها عند دخوله التالي
  const [mustChange, setMustChange] = useState(true);
  return (
    <Sheet open title={`كلمة مرور ${user.displayName}`} onClose={() => onClose()}
      footer={<button className="btn btn-primary" disabled={busy || !online || password.length < 8} onClick={async () => {
        if (await run(() => api(`/admin/users/${user.id}`, { method: "PATCH", body: { password, mustChangePassword: mustChange } }), "حُفظ الحساب.")) onClose("حُفظ الحساب.");
      }}>حفظ</button>}>
      {note}
      <Field label="كلمة مرور جديدة" hint="8 أحرف على الأقل. تغييرها يُخرج الحساب من كل أجهزته.">
        <input className="input ltr" type="text" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
      <ul className="switch-list"><SwitchRow label="يغيّرها عند دخوله التالي" on={mustChange} onChange={setMustChange} /></ul>
      <button type="button" className="btn btn-quiet" onClick={() => setPassword(`M${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}x`)}>توليد كلمة مؤقتة</button>
      {password.length >= 8 && <button type="button" className="btn btn-quiet" onClick={() => navigator.clipboard?.writeText(`اسم المستخدم: ${user.username}\nكلمة المرور: ${password}`)}>نسخ بيانات الدخول</button>}
    </Sheet>
  );
}
