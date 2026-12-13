// الإعداد (ق-01، ق-02، م غ-10): لمسؤول النظام. كل شيء بيانات تُضبط من هنا دون أي تعديل تقني.
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ROLE_LABELS, type PeriodLimit, type Range, type Role, type RosterRowPreview, type UserDTO } from "@alshifa/domain";
import { api, ApiFailure, download, errorText, uploadFile } from "../lib/api";
import { refresh, useSync } from "../lib/sync";
import { href } from "../lib/router";
import { rangeText } from "../lib/format";
import { Badge, Field, Notice, NumberChips, PageHead, Segmented, Sheet } from "../components/ui";
import { RangeEditor } from "../components/RangePicker";

const TABS = [
  ["branches", "الفروع"], ["circles", "الحلقات"], ["teachers", "المعلمون"],
  ["users", "الحسابات"], ["settings", "الإعدادات"], ["roster", "الكشوف الأولى"],
] as const;
type Tab = (typeof TABS)[number][0];
const WEEKDAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

/** تنفيذ إجراء ثم تحديث بيانات الجهاز، برسالة نجاح أو خطأ. */
function useAction() {
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, ok: string): Promise<boolean> => {
    setBusy(true); setMsg(null);
    try { await fn(); await refresh(); setMsg({ tone: "ok", text: ok }); return true; }
    catch (e) { setMsg({ tone: "error", text: errorText(e) }); return false; }
    finally { setBusy(false); }
  };
  const note = msg && <Notice tone={msg.tone}>{msg.text}</Notice>;
  return { run, busy, note };
}

/** arg: موضع بعينه داخل التبويب: new، أو رقم حلقة، أو branch-رقم الفرع الذي يحتاج مشرفاً. */
export function Admin({ tab, arg }: { tab?: string; arg?: string }) {
  const current = (TABS.find(([k]) => k === tab)?.[0] ?? "branches") as Tab;
  const { online } = useSync();
  return (
    <>
      <PageHead title="الإعداد" />
      <nav className="tabs" aria-label="أقسام الإعداد">
        {TABS.map(([k, label]) => <a key={k} href={href(`admin/${k}`)} aria-current={k === current ? "page" : undefined}>{label}</a>)}
      </nav>
      {!online && <Notice>لا يوجد اتصال. تعرض الصفحة آخر بيانات محفوظة، والتعديل متاح عند عودة الاتصال.</Notice>}
      {current === "branches" && <Branches />}
      {current === "circles" && <Circles arg={arg} />}
      {current === "teachers" && <Teachers />}
      {current === "users" && <Users arg={arg} />}
      {current === "settings" && <Settings />}
      {current === "roster" && <Roster arg={arg} />}
    </>
  );
}

function Inline({ onSubmit, children, label, disabled }: { onSubmit: () => void; children: ReactNode; label: string; disabled?: boolean }) {
  return (
    <form className="inline-form" onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit(); }}>
      {children}
      <button className="btn btn-primary" disabled={disabled}>{label}</button>
    </form>
  );
}

// ─── الفروع ──────────────────────────────────────────────────
function Branches() {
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

// ─── المعلمون ────────────────────────────────────────────────
function Teachers() {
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

// ─── الحلقات ─────────────────────────────────────────────────
function Circles({ arg }: { arg?: string }) {
  const { data } = useSync();
  const { run, busy, note } = useAction();
  const blank = { name: "", branchId: 0, teacherId: 0, gender: "male" as "male" | "female", meetingDays: 4 };
  const [f, setF] = useState(blank);
  const [edit, setEdit] = useState<{ id: number; branchId: number; name: string; teacherId: number; meetingDays: number; status: "active" | "inactive" } | null>(() => {
    const c = data?.circles.find((x) => x.id === Number(arg));
    return c ? { id: c.id, branchId: c.branchId, name: c.name, teacherId: c.teacherId, meetingDays: c.meetingDays, status: c.status } : null;
  });
  if (!data) return null;
  const teachersOf = (branchId: number) => data.teachers.filter((t) => t.branchId === branchId && t.isActive);
  return (
    <section className="admin-section">
      {note}
      <details className="add-box" open={arg === "new"}>
        <summary className="btn btn-primary btn-sm">إضافة حلقة</summary>
        <form className="form" onSubmit={async (e) => {
          e.preventDefault();
          if (await run(() => api("/admin/circles", { body: f }), `أُضيفت ${f.name}.`)) setF(blank);
        }}>
          <div className="form-row">
            <Field label="اسم الحلقة"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
            <Field label="الفرع">
              <select className="input" value={f.branchId} onChange={(e) => setF({ ...f, branchId: Number(e.target.value), teacherId: 0 })}>
                <option value={0}>اختر</option>{data.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select></Field>
            <Field label="المعلم" hint={f.branchId && !teachersOf(f.branchId).length ? "أضف معلماً لهذا الفرع أولاً." : undefined}>
              <select className="input" value={f.teacherId} onChange={(e) => setF({ ...f, teacherId: Number(e.target.value) })}>
                <option value={0}>اختر</option>{teachersOf(f.branchId).map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
              </select></Field>
          </div>
          <Segmented label="الفئة" value={f.gender} onChange={(gender) => setF({ ...f, gender })}
            options={[{ value: "male", label: "ذكور" }, { value: "female", label: "إناث" }]} />
          <NumberChips label="أيام الانعقاد في الأسبوع" value={f.meetingDays} max={7} onChange={(n) => setF({ ...f, meetingDays: Math.max(1, n) })} />
          <button className="btn btn-primary" disabled={busy || !f.name.trim() || !f.branchId || !f.teacherId}>حفظ الحلقة</button>
        </form>
      </details>
      {data.branches.map((b) => {
        const list = data.circles.filter((c) => c.branchId === b.id);
        if (!list.length) return null;
        return (
          <div key={b.id}>
            <h3 className="group-title">فرع {b.name}</h3>
            <div className="table-wrap">
              <table className="report">
                <thead><tr><th>الحلقة</th><th>المعلم</th><th>الفئة</th><th>أيام الانعقاد</th><th>الطلاب</th><th>الحالة</th><th></th></tr></thead>
                <tbody>{list.map((c) => (
                  <tr key={c.id}>
                    <td><a href={href(`circle/${c.id}`)}>{c.name}</a></td>
                    <td>{data.teachers.find((t) => t.id === c.teacherId)?.fullName}</td>
                    <td>{c.gender === "male" ? "ذكور" : "إناث"}</td><td className="num">{c.meetingDays}</td>
                    <td className="num">{data.students.filter((s) => s.circleId === c.id && (s.status === "regular" || s.status === "dropout")).length}</td>
                    <td><Badge tone={c.status === "active" ? "ok" : "neutral"}>{c.status === "active" ? "نشطة" : "موقوفة"}</Badge></td>
                    <td><button className="btn btn-quiet btn-sm" onClick={() => setEdit({ id: c.id, branchId: c.branchId, name: c.name, teacherId: c.teacherId, meetingDays: c.meetingDays, status: c.status })}>تعديل</button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </div>
        );
      })}
      {edit && (
        <Sheet open title={`تعديل ${edit.name}`} onClose={() => setEdit(null)}
          footer={<button className="btn btn-primary" disabled={busy} onClick={async () => {
            if (await run(() => api(`/admin/circles/${edit.id}`, { method: "PATCH", body: { name: edit.name, teacherId: edit.teacherId, meetingDays: edit.meetingDays, status: edit.status } }), "حُفظت الحلقة.")) setEdit(null);
          }}>حفظ</button>}>
          <Field label="اسم الحلقة"><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="المعلم">
            <select className="input" value={edit.teacherId} onChange={(e) => setEdit({ ...edit, teacherId: Number(e.target.value) })}>
              {teachersOf(edit.branchId).map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
            </select></Field>
          <NumberChips label="أيام الانعقاد" value={edit.meetingDays} max={7} onChange={(n) => setEdit({ ...edit, meetingDays: Math.max(1, n) })} />
          <p className="sub">تغيير أيام الانعقاد يسري على الأسابيع الجديدة؛ وكل أسبوع مرفوع يحفظ أيامه (R19).</p>
          <Segmented label="الحالة" value={edit.status} onChange={(status) => setEdit({ ...edit, status })}
            options={[{ value: "active", label: "نشطة" }, { value: "inactive", label: "موقوفة" }]} />
        </Sheet>
      )}
    </section>
  );
}

// ─── الحسابات ────────────────────────────────────────────────
function Users({ arg }: { arg?: string }) {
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

// ─── الإعدادات وسلّم التقدير ──────────────────────────────────
const MONTH_NAMES = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

/** حد الفترة: عدد ووحدة، أو بلا حد. */
/** حقل رقم بسيط: يُظهر الأرقام 0-9 دائماً، ويقبل الأرقام العربية (٠-٩) من لوحة المفاتيح، ويُلزم الحدين عند مغادرته. */
function NumField({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (n: number) => void; label?: string }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const read = (v: string) => Number(v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/\D/g, ""));
  return (
    <input className="input ltr num" type="text" inputMode="numeric" aria-label={label} value={text}
      onChange={(e) => { setText(e.target.value); const n = read(e.target.value); if (n >= min && n <= max) onChange(n); }}
      onBlur={() => { const n = Math.min(max, Math.max(min, read(text) || min)); setText(String(n)); onChange(n); }} />
  );
}
function LimitField({ label, value, onChange }: { label: string; value: PeriodLimit | null; onChange: (v: PeriodLimit | null) => void }) {
  return (
    <div className="form-row">
      <Field label={label}>
        <select className="input" value={value ? value.unit : "none"} onChange={(e) => {
          const u = e.target.value;
          onChange(u === "none" ? null : { unit: u as PeriodLimit["unit"], count: value?.count ?? (u === "week" ? 4 : 3) });
        }}>
          <option value="month">بالأشهر</option>
          <option value="week">بالأسابيع</option>
          <option value="none">بلا حد</option>
        </select></Field>
      {value && <Field label="العدد"><NumField value={value.count} min={1} max={value.unit === "week" ? 104 : 60} onChange={(count) => onChange({ ...value, count })} /></Field>}
    </div>
  );
}
function Settings() {
  const { data } = useSync();
  const { run, busy, note } = useAction();
  const [s, setS] = useState(data?.settings);
  const [grades, setGrades] = useState<{ code?: string; label: string; isActive: boolean }[] | null>(null);
  useEffect(() => { api<{ grades: { code: string; label: string; isActive: boolean }[] }>("/admin/grades").then((r) => setGrades(r.grades)).catch(() => undefined); }, []);
  useEffect(() => { if (data && !s) setS(data.settings); }, [data, s]);
  if (!s) return null;
  return (
    <section className="admin-section">
      {note}
      <form className="form" onSubmit={(e) => { e.preventDefault(); void run(() => api("/admin/settings", { method: "PUT", body: s }), "حُفظت الإعدادات."); }}>
        <h3 className="group-title">الانقطاع والرفع</h3>
        <Field label="مدة الانقطاع (أسابيع متتالية من الغياب الكامل دون عذر)">
          <select className="input" value={s.dropout_weeks} onChange={(e) => setS({ ...s, dropout_weeks: Number(e.target.value) })}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select></Field>
        <div className="form-row">
          <Field label="موعد الرفع الأسبوعي: اليوم">
            <select className="input" value={s.upload_deadline.weekday} onChange={(e) => setS({ ...s, upload_deadline: { ...s.upload_deadline, weekday: Number(e.target.value) } })}>
              {WEEKDAYS.map((d, i) => <option key={i} value={i}>{d}</option>)}
            </select></Field>
          <Field label="الساعة"><input className="input ltr" type="time" value={s.upload_deadline.time}
            onChange={(e) => setS({ ...s, upload_deadline: { ...s.upload_deadline, time: e.target.value } })} /></Field>
        </div>
        <div className="field"><span>اتجاه الحفظ الافتراضي للطالب الجديد</span>
          <Segmented label="الاتجاه الافتراضي" value={s.default_direction} onChange={(default_direction) => setS({ ...s, default_direction })}
            options={[{ value: "backward", label: "من الناس" }, { value: "forward", label: "من البقرة" }]} /></div>
        <h3 className="group-title">الأسبوع الدراسي والتقارير</h3>
        <p className="sub">يبدأ الأسبوع السبت دائماً. ويُعرض بتاريخ بدايته وآخر يوم دراسي فيه.</p>
        <Field label="آخر يوم دراسي في الأسبوع">
          <select className="input" value={s.study_last_day} onChange={(e) => setS({ ...s, study_last_day: Number(e.target.value) })}>
            {[0, 1, 2, 3, 4, 5].map((i) => <option key={i} value={i}>{WEEKDAYS[i]}</option>)}
          </select></Field>
        <div className="form-row">
          <Field label="بداية العام الدراسي: الشهر">
            <select className="input" value={s.school_year_start?.month ?? ""} onChange={(e) => setS({ ...s, school_year_start: e.target.value ? { month: Number(e.target.value), day: s.school_year_start?.day ?? 1 } : null })}>
              <option value="">لم تُضبط</option>
              {MONTH_NAMES.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
            </select></Field>
          <Field label="اليوم">
            <select className="input" value={s.school_year_start?.day ?? 1} disabled={!s.school_year_start}
              onChange={(e) => setS({ ...s, school_year_start: { month: s.school_year_start!.month, day: Number(e.target.value) } })}>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
            </select></Field>
        </div>
        <LimitField label="أطول فترة تقرير للمشرف" value={s.report_max.supervisor} onChange={(v) => setS({ ...s, report_max: { ...s.report_max, supervisor: v } })} />
        <LimitField label="أطول فترة تقرير للمديرة" value={s.report_max.manager} onChange={(v) => setS({ ...s, report_max: { ...s.report_max, manager: v } })} />
        <h3 className="group-title">حدود التنبيه على الحضور</h3>
        <p className="sub">متى ينبّه النظام المديرة والمشرفين إلى حضور فرع أو حلقة، في الرئيسية والإحصاء والتقارير الشهرية.</p>
        <div className="form-row">
          <Field label="الحضور المنخفض: أقل من (%)">
            <NumField value={s.low_attendance} min={1} max={100} onChange={(low_attendance) => setS({ ...s, low_attendance })} /></Field>
          <Field label="هبوط الحضور: بمقدار (نقطة) فأكثر">
            <NumField value={s.drop_alert} min={1} max={100} onChange={(drop_alert) => setS({ ...s, drop_alert })} /></Field>
        </div>
        <p className="sub">مثال: حضور <span className="num">{s.low_attendance - 1}%</span> يظهر عليه تنبيه لأنه أقل من <span className="num">{s.low_attendance}%</span>. وإن كان الحضور <span className="num">90%</span> ثم صار <span className="num">{Math.max(0, 90 - s.drop_alert)}%</span> فهذا هبوط <span className="num">{s.drop_alert}</span> نقطة، فيظهر تنبيه.</p>
        <button className="btn btn-primary" disabled={busy}>حفظ الإعدادات</button>
      </form>
      {grades && (
        <form className="form" onSubmit={(e) => { e.preventDefault(); void run(() => api("/admin/grades", { method: "PUT", body: { grades } }), "حُفظ سلّم التقدير."); }}>
          <h3 className="group-title">سلّم التقدير</h3>
          <p className="sub">بالترتيب من الأعلى. الدرجة الموقوفة لا تظهر في الإدخال، وتبقى في الأسابيع القديمة.</p>
          {grades.map((g, i) => (
            <div key={g.code ?? `new-${i}`} className="inline-form">
              <input className="input" value={g.label} aria-label={`تسمية التقدير ${i + 1}`}
                onChange={(e) => setGrades(grades.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
              <label className="check"><input type="checkbox" checked={g.isActive}
                onChange={(e) => setGrades(grades.map((x, j) => (j === i ? { ...x, isActive: e.target.checked } : x)))} /> مفعّل</label>
            </div>
          ))}
          <div className="actions-row">
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => setGrades([...grades, { label: "", isActive: true }])}>إضافة درجة</button>
            <button className="btn btn-primary" disabled={busy || grades.some((g) => !g.label.trim())}>حفظ السلّم</button>
          </div>
        </form>
      )}
    </section>
  );
}

// ─── الكشوف الأولى (ق-02) ─────────────────────────────────────
type RosterRow = RosterRowPreview & { confirmDuplicate: boolean; baseline: Range | null; unknownHifz: boolean };

function Roster({ arg }: { arg?: string }) {
  const { data } = useSync();
  const [circleId, setCircleId] = useState(() => data?.circles.find((c) => c.id === Number(arg))?.id ?? 0);
  const [rows, setRows] = useState<RosterRow[] | null>(null);
  const [picking, setPicking] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  if (!data) return null;
  const circle = data.circles.find((c) => c.id === circleId);

  const preview = async (file: File) => {
    setBusy(true); setMsg(null); setRows(null);
    try {
      const r = await uploadFile<{ rows: RosterRowPreview[] }>(`/admin/roster/${circleId}/preview`, file);
      setRows(r.rows.map((x) => ({ ...x, confirmDuplicate: false, baseline: x.hifz, unknownHifz: false })));
    } catch (e) { setMsg({ tone: "error", text: errorText(e) }); } finally { setBusy(false); }
  };
  const blocking = (r: RosterRow) => r.errors.filter((e) => !e.startsWith("لم يُفهم الحفظ") || (!r.baseline && !r.unknownHifz));
  const ready = rows && rows.every((r) => blocking(r).length === 0 && (!r.duplicateOf || r.confirmDuplicate));
  const commit = async () => {
    if (!rows) return;
    setBusy(true); setMsg(null);
    try {
      const r = await api<{ ids: number[] }>(`/admin/roster/${circleId}/commit`, {
        body: { rows: rows.map((x) => ({ fullName: x.fullName, birthYear: x.birthYear, guardianPhone: x.guardianPhone, enrolledOn: x.enrolledOn, direction: x.direction, baseline: x.unknownHifz ? null : x.baseline, confirmDuplicate: x.confirmDuplicate })) },
      });
      await refresh();
      setRows(null);
      setMsg({ tone: "ok", text: `حُفظ الكشف: ${r.ids.length} طالب بأرقام من ${Math.min(...r.ids)} إلى ${Math.max(...r.ids)}.` });
    } catch (e) {
      setMsg({ tone: "error", text: e instanceof ApiFailure ? e.message : errorText(e) });
    } finally { setBusy(false); }
  };

  return (
    <section className="admin-section">
      <p className="sub">ارفع كشف كل حلقة من ملف Excel. يأخذ كل طالب رقماً فريداً، والاسم المكرر في الفرع لا يُحفظ حتى تؤكده، والحفظ المكتوب بنص حر يُحوَّل إلى الصيغة الموحدة، وما لا يُفهم تختاره بنفسك.</p>
      <div className="inline-form">
        <select className="input" value={circleId} onChange={(e) => { setCircleId(Number(e.target.value)); setRows(null); }} aria-label="الحلقة">
          <option value={0}>اختر الحلقة</option>
          {data.branches.map((b) => (
            <optgroup key={b.id} label={`فرع ${b.name}`}>
              {data.circles.filter((c) => c.branchId === b.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </optgroup>
          ))}
        </select>
        <button className="btn btn-quiet" disabled={!circle} onClick={() => download(`/admin/roster/${circleId}/template.xlsx`).catch((e) => setMsg({ tone: "error", text: errorText(e) }))}>تنزيل قالب الكشف</button>
        <label className="btn btn-primary file-btn" aria-disabled={!circle || busy}>
          رفع الكشف
          <input type="file" accept=".xlsx" disabled={!circle || busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void preview(f); e.target.value = ""; }} />
        </label>
      </div>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {rows && (
        <>
          <h3 className="group-title">مراجعة الكشف قبل الحفظ: {circle?.name}</h3>
          <div className="table-wrap">
            <table className="report">
              <thead><tr><th>السطر</th><th>الاسم</th><th>الميلاد</th><th>الاتجاه</th><th>الحفظ</th><th>ملاحظات</th></tr></thead>
              <tbody>{rows.map((r, i) => {
                const set = (p: Partial<RosterRow>) => setRows(rows.map((x, j) => (j === i ? { ...x, ...p } : x)));
                const errs = blocking(r);
                return (
                  <tr key={r.row} data-tone={errs.length ? "error" : r.duplicateOf && !r.confirmDuplicate ? "warn" : undefined}>
                    <td className="num">{r.row}</td><td>{r.fullName}</td><td className="num">{r.birthYear ?? "—"}</td>
                    <td>{r.direction === "backward" ? "من الناس" : r.direction === "forward" ? "من البقرة" : "—"}</td>
                    <td>
                      {r.unknownHifz ? "غير معروف" : rangeText(r.baseline, "—")}
                      {r.hifzText && !r.hifz && <div className="sub">في الملف: «{r.hifzText}»</div>}
                      {r.hifzText && !r.hifz && <div className="actions-row">
                        <button className="btn btn-quiet btn-sm" onClick={() => setPicking(i)}>اختر</button>
                        <label className="check"><input type="checkbox" checked={r.unknownHifz} onChange={(e) => set({ unknownHifz: e.target.checked })} /> غير معروف</label>
                      </div>}
                    </td>
                    <td>
                      {errs.map((e) => <div key={e} className="field-error">{e}</div>)}
                      {r.duplicateOf && <label className="check"><input type="checkbox" checked={r.confirmDuplicate} onChange={(e) => set({ confirmDuplicate: e.target.checked })} />
                        يوجد طالب بالاسم نفسه (رقمه {r.duplicateOf}). طالب آخر، أضفه.</label>}
                    </td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
          {rows.some((r) => blocking(r).some((e) => !e.startsWith("لم يُفهم"))) && <Notice tone="error">في الكشف أخطاء تُصحَّح في الملف ثم يُرفع من جديد.</Notice>}
          <button className="btn btn-primary" disabled={!ready || busy} onClick={commit}>حفظ الكشف ({rows.length} طالب)</button>
          {picking !== null && (
            <Sheet open title={`حفظ ${rows[picking]!.fullName}`} onClose={() => setPicking(null)}>
              <p className="sub">في الملف: «{rows[picking]!.hifzText}». اختر ما يقابله:</p>
              <RangeEditor label="الحفظ" value={rows[picking]!.baseline}
                onChange={(baseline) => setRows(rows.map((x, j) => (j === picking ? { ...x, baseline, unknownHifz: false } : x)))} />
              <button className="btn btn-primary" onClick={() => setPicking(null)}>تم</button>
            </Sheet>
          )}
        </>
      )}
    </section>
  );
}
