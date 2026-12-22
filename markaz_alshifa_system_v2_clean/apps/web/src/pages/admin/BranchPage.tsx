// صفحة الفرع لمسؤول النظام: ثلاثة أقسام بروابط (الحلقات، الأشخاص، الكشوف)، وكل إضافة أو تعديل في نافذة من الأسفل.
import { useState } from "react";
import type { CircleDTO, TeacherDTO, UserDTO } from "@alshifa/domain";
import { api } from "../../lib/api";
import { useSync } from "../../lib/sync";
import { useFetch } from "../../lib/useFetch";
import { href } from "../../lib/router";
import { NavIcon } from "../../components/Icon";
import { Field, Notice, NumberChips, PageHead, Segmented, Sheet } from "../../components/ui";
import { useAction } from "./parts";
import { circlesWord, studentsCount } from "./BranchList";
import { TeacherSheet } from "./TeacherSheet";

const TABS = [["circles", "الحلقات"], ["people", "الأشخاص"], ["sheets", "الكشوف"]] as const;
type Tab = (typeof TABS)[number][0];
const live = (s: { status: string }) => s.status === "regular" || s.status === "dropout";

export function BranchPage({ branchId, tab }: { branchId: number; tab?: string }) {
  const { data } = useSync();
  const { data: res } = useFetch<{ users: UserDTO[] }>("/admin/users");
  const [msg, setMsg] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  if (!data) return null;
  const branch = data.branches.find((b) => b.id === branchId);
  if (!branch) return <Notice tone="error">الفرع غير موجود. <a href={href("branches")}>الفروع</a></Notice>;
  const current: Tab = TABS.find(([k]) => k === tab)?.[0] ?? "circles";
  const circles = data.circles.filter((c) => c.branchId === branchId);
  const active = circles.filter((c) => c.status === "active");
  const studentsOf = (id: number) => data.students.filter((s) => s.circleId === id && live(s)).length;
  const students = active.reduce((n, c) => n + studentsOf(c.id), 0);
  return (
    <div className="admin-page">
      <PageHead back={href("branches")} title={`فرع ${branch.name}`} sub={branch.status === "active" ? `${circlesWord(active.length)} · ${studentsCount(students)}` : "موقوف"}
        actions={<button type="button" className="icon-btn" aria-label="تعديل الفرع" onClick={() => setEditing(true)}><NavIcon name="pen" /></button>} />
      <nav className="page-tabs" aria-label="أقسام الفرع">
        {TABS.map(([k, l]) => <a key={k} href={href(`branches/${branchId}/${k}`)} aria-current={k === current ? "page" : undefined}>{l}</a>)}
      </nav>
      <div aria-live="polite">{msg && <Notice tone="ok">{msg}</Notice>}</div>
      {current === "circles" && <CirclesTab branchId={branchId} circles={circles} studentsOf={studentsOf} onDone={setMsg} />}
      {current === "people" && <PeopleTab branchId={branchId} users={res?.users ?? null} onDone={setMsg} />}
      {current === "sheets" && <SheetsTab circles={active} studentsOf={studentsOf} />}
      {editing && <BranchSheet branch={branch} onClose={(m) => { setEditing(false); if (m) setMsg(m); }} />}
    </div>
  );
}

function BranchSheet({ branch, onClose }: { branch: { id: number; name: string; status: string }; onClose: (msg?: string) => void }) {
  const { run, busy, note } = useAction();
  const [f, setF] = useState({ name: branch.name, status: branch.status as "active" | "suspended" });
  return (
    <Sheet open title={`فرع ${branch.name}`} onClose={() => onClose()}
      footer={<button className="btn btn-primary" disabled={busy || !f.name.trim()} onClick={async () => {
        if (await run(() => api(`/admin/branches/${branch.id}`, { method: "PATCH", body: f }), "حُفظ الفرع.")) onClose("حُفظ الفرع.");
      }}>حفظ</button>}>
      {note}
      <Field label="اسم الفرع"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Segmented label="الحالة" value={f.status} onChange={(status) => setF({ ...f, status })}
        options={[{ value: "active", label: "نشط" }, { value: "suspended", label: "موقوف" }]} />
    </Sheet>
  );
}

// ─── الحلقات ─────────────────────────────────────────────────
function CirclesTab({ branchId, circles, studentsOf, onDone }: { branchId: number; circles: CircleDTO[]; studentsOf: (id: number) => number; onDone: (m: string) => void }) {
  const { data } = useSync();
  const [open, setOpen] = useState<CircleDTO | "new" | null>(null);
  if (!data) return null;
  const teacher = (id: number) => data.teachers.find((t) => t.id === id);
  return (
    <>
      {circles.length ? (
        <ul className="ros-rows">
          {circles.map((c) => {
            const t = teacher(c.teacherId);
            const off = c.status !== "active";
            return (
              <li key={c.id} className="ros-row">
                <span className="decide-icon" data-tone={off ? undefined : t?.isActive ? undefined : "warn"}><NavIcon name={t?.isActive || off ? "book" : "away"} /></span>
                <a className="decide-text" href={href(`circle/${c.id}`)}>
                  <b>{c.name}</b>
                  <small>{off ? "موقوفة" : [t?.fullName ?? "—", c.gender === "male" ? "ذكور" : "إناث", `${c.meetingDays} أيام`].join(" · ")}</small>
                </a>
                {!off && <span className="num count-soft">{studentsOf(c.id)}</span>}
                <button type="button" className="icon-btn" aria-label={`خيارات ${c.name}`} onClick={() => setOpen(c)}><NavIcon name="more" /></button>
              </li>
            );
          })}
        </ul>
      ) : <p className="empty">لا حلقات بعد</p>}
      <button type="button" className="btn btn-quiet" onClick={() => setOpen("new")}><NavIcon name="plus" /> حلقة جديدة</button>
      {open && <CircleSheet branchId={branchId} circle={open === "new" ? undefined : open} onClose={(m) => { setOpen(null); if (m) onDone(m); }} />}
    </>
  );
}

function CircleSheet({ branchId, circle, onClose }: { branchId: number; circle?: CircleDTO; onClose: (msg?: string) => void }) {
  const { data, online } = useSync();
  const { run, busy, note } = useAction();
  const [f, setF] = useState({ name: circle?.name ?? "", teacherId: circle?.teacherId ?? 0, gender: circle?.gender ?? "male" as "male" | "female", meetingDays: circle?.meetingDays ?? 4, status: circle?.status ?? "active" as "active" | "inactive" });
  if (!data) return null;
  const teachers = data.teachers.filter((t) => t.branchId === branchId && (t.isActive || t.id === circle?.teacherId));
  const save = async () => {
    const ok = circle
      ? await run(() => api(`/admin/circles/${circle.id}`, { method: "PATCH", body: { name: f.name, meetingDays: f.meetingDays, status: f.status,
        // المعلم يُرسل إن تغيّر فقط: الحلقة التي أُوقف معلمها تُعدَّل دون اختيار غيره
        ...(f.teacherId !== circle.teacherId ? { teacherId: f.teacherId } : {}) } }), "حُفظت الحلقة.")
      : await run(() => api("/admin/circles", { body: { name: f.name, branchId, teacherId: f.teacherId, gender: f.gender, meetingDays: f.meetingDays } }), `أُضيفت ${f.name}.`);
    if (ok) onClose(circle ? "حُفظت الحلقة." : `أُضيفت ${f.name}.`);
  };
  return (
    <Sheet open title={circle ? circle.name : "حلقة جديدة"} onClose={() => onClose()}
      footer={<button className="btn btn-primary" disabled={busy || !online || !f.name.trim() || !f.teacherId} onClick={save}>{circle ? "حفظ" : "حفظ الحلقة"}</button>}>
      {note}
      <Field label="اسم الحلقة"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="المعلم" error={!teachers.length ? "أضف معلماً لهذا الفرع من «الأشخاص»" : undefined}>
        <select className="input" value={f.teacherId} onChange={(e) => setF({ ...f, teacherId: Number(e.target.value) })}>
          <option value={0}>اختر</option>{teachers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
        </select></Field>
      {!circle && <Segmented label="الفئة" value={f.gender} onChange={(gender) => setF({ ...f, gender })}
        options={[{ value: "male", label: "ذكور" }, { value: "female", label: "إناث" }]} />}
      <NumberChips label="أيام الانعقاد" value={f.meetingDays} max={7} onChange={(n) => setF({ ...f, meetingDays: Math.max(1, n) })} />
      {circle && <Segmented label="الحالة" value={f.status} onChange={(status) => setF({ ...f, status })}
        options={[{ value: "active", label: "نشطة" }, { value: "inactive", label: "موقوفة" }]} />}
    </Sheet>
  );
}

// ─── الأشخاص ─────────────────────────────────────────────────
function PeopleTab({ branchId, users, onDone }: { branchId: number; users: UserDTO[] | null; onDone: (m: string) => void }) {
  const { data } = useSync();
  const [open, setOpen] = useState<TeacherDTO | "new" | null>(null);
  if (!data) return null;
  const sups = users?.filter((u) => u.workspace === "supervisor" && u.scope === "assigned" && u.branchIds.includes(branchId)) ?? [];
  const teachers = data.teachers.filter((t) => t.branchId === branchId);
  const circlesOf = (id: number) => data.circles.filter((c) => c.teacherId === id && c.status === "active").map((c) => c.name);
  return (
    <>
      <section aria-labelledby="bp-sup">
        <h2 id="bp-sup" className="home-title">المشرف</h2>
        {!users ? <p className="sub" role="status">جارٍ التحميل…</p> : (
          <ul className="decide-rows">
            {sups.map((u) => (
              <li key={u.id}>
                <a className="decide-row" href={href(`people/u${u.id}`)}>
                  <span className="decide-icon" data-tone={u.isActive ? undefined : "error"}><NavIcon name={u.isActive ? "person" : "away"} /></span>
                  <span className="decide-text"><b>{u.displayName}</b><small className="ltr">{u.username}</small></span>
                  {u.isActive ? <NavIcon name="chev" /> : <span className="badge" data-tone="error">موقوف</span>}
                </a>
              </li>
            ))}
            {!sups.some((u) => u.isActive) && (
              <li>
                <a className="decide-row" href={href(`people/branch-${branchId}`)}>
                  <span className="decide-icon" data-tone="error"><NavIcon name="user-plus" /></span>
                  <span className="decide-text"><b>لا يوجد مشرف</b></span>
                  <span className="badge" data-tone="error">أضف</span>
                </a>
              </li>
            )}
          </ul>
        )}
      </section>
      <section aria-labelledby="bp-tch">
        <h2 id="bp-tch" className="home-title">المعلمون {teachers.length > 0 && <span className="num count-soft">({teachers.length})</span>}</h2>
        {teachers.length > 0 && (
          <ul className="ros-rows">
            {teachers.map((t) => {
              const cs = circlesOf(t.id);
              return (
                <li key={t.id} className="ros-row">
                  <span className="decide-icon" data-tone={!t.isActive ? "error" : undefined}><NavIcon name={!t.isActive ? "away" : cs.length ? "person" : "assign"} /></span>
                  <span className="decide-text"><b>{t.fullName}</b><small>{!t.isActive ? "موقوف" : cs.length ? cs.join(" · ") : "بلا حلقة"}</small></span>
                  {t.isActive && !cs.length && <span className="badge">بلا حلقة</span>}
                  <button type="button" className="icon-btn" aria-label={`خيارات ${t.fullName}`} onClick={() => setOpen(t)}><NavIcon name="more" /></button>
                </li>
              );
            })}
          </ul>
        )}
        <button type="button" className="btn btn-quiet" onClick={() => setOpen("new")}><NavIcon name="plus" /> معلم</button>
      </section>
      {open && <TeacherSheet teacher={open === "new" ? undefined : open} branchId={branchId} onClose={(m) => { setOpen(null); if (m) onDone(m); }} />}
    </>
  );
}

// ─── الكشوف الأولى ───────────────────────────────────────────
function SheetsTab({ circles, studentsOf }: { circles: CircleDTO[]; studentsOf: (id: number) => number }) {
  const done = circles.filter((c) => studentsOf(c.id) > 0);
  const left = circles.length - done.length;
  return (
    <>
      <dl className="mr-kpis">
        <div><dd className="num">{done.length}/{circles.length}</dd><dt>رُفع</dt></div>
        <div><dd className="num">{circles.reduce((n, c) => n + studentsOf(c.id), 0)}</dd><dt>طلاب</dt></div>
        <div><dd className="num" data-tone={left ? "error" : undefined}>{left}</dd><dt>باقٍ</dt></div>
      </dl>
      {circles.length ? (
        <ul className="decide-rows">
          {[...circles].sort((a, b) => Number(studentsOf(a.id) > 0) - Number(studentsOf(b.id) > 0)).map((c) => {
            const n = studentsOf(c.id);
            return (
              <li key={c.id}>
                <a className="decide-row" href={href(n ? `circle/${c.id}` : `roster/${c.id}`)}>
                  <span className="decide-icon" data-tone={n ? "ok" : "warn"}><NavIcon name={n ? "check" : "sheet-up"} /></span>
                  <span className="decide-text"><b>{c.name}</b><small>{n ? studentsCount(n) : "لم يُرفع"}</small></span>
                  {n ? <NavIcon name="chev" /> : <span className="badge" data-tone="warn">ارفع</span>}
                </a>
              </li>
            );
          })}
        </ul>
      ) : <p className="empty">لا حلقات بعد</p>}
    </>
  );
}
