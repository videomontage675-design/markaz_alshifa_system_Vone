// «الطلاب» عند المشرف بالتصميم المعتمد: بحث، وشريط الفروع، ثم «تحتاج متابعة»، ثم «حسب الحلقة».
// والإضافة والنقل وتغيير الحالة والترتيب في دفتر الحلقة (CirclePage.tsx).
import { useState } from "react";
import { STUDENT_STATUS_LABELS, type StudentDTO } from "@alshifa/domain";
import { refresh, useSync } from "../lib/sync";
import type { BranchChoice } from "../lib/circles";
import { findStudents, followUps, rosterOf, type FollowKey } from "../lib/students";
import { branchOf } from "../lib/tasks";
import { studentsWord } from "../lib/format";
import { go, href, replace } from "../lib/router";
import { Notice, PageHead, Sheet } from "../components/ui";
import { NavIcon, type IconName } from "../components/Icon";
import { AddStudent } from "./CirclePage";

/** ما اختاره المشرف يبقى حين يعود من صفحة طالب. */
const kept: { branch?: BranchChoice; text: string } = { text: "" };

const FOUND = 8;
const ICON: Record<FollowKey, IconName> = { dropout: "away", stuck: "book", absent: "calendar" };

/** adding: من «إجراء سريع ← طالب جديد»: اختيار الحلقة، ثم نافذة الإضافة. */
export function MyStudents({ adding = false }: { adding?: boolean }) {
  const { data } = useSync();
  const [pick, setPick] = useState<number | null>(null);
  const [view, setView] = useState({ ...kept });
  const [open, setOpen] = useState<FollowKey | null>(null);
  if (!data) return null;
  const change = (p: Partial<typeof kept>) => { Object.assign(kept, p); setView({ ...kept }); };

  const active = data.circles.filter((c) => c.status === "active");
  const branches = data.branches.filter((b) => active.some((c) => c.branchId === b.id));
  const known = view.branch === null || view.branch === undefined || branches.some((b) => b.id === view.branch);
  const branch = branches.length < 2 || !known ? null : view.branch ?? null;
  const circles = active.filter((c) => branch === null || c.branchId === branch);
  const students = circles.flatMap((c) => rosterOf(data.students, c.id));
  const hits = findStudents(data.students, view.text);
  const follow = followUps(students, data.records);
  const shown = follow.find((f) => f.key === open);
  const allGirls = active.length > 0 && active.every((c) => c.gender === "female");
  const placeOf = (s: StudentDTO) => data.circles.find((c) => c.id === s.circleId)?.name;
  const status = (s: StudentDTO) => s.status !== "regular" && <span className="badge" data-tone={s.status === "dropout" ? "warn" : undefined}>{s.status === "dropout" && s.gender === "female" ? "منقطعة" : STUDENT_STATUS_LABELS[s.status]}</span>;
  const chip = (id: BranchChoice, name: string) => (
    <button key={id ?? "all"} type="button" className="chip" aria-pressed={branch === id} data-on={branch === id} onClick={() => change({ branch: id })}>{name}</button>
  );

  return (
    <div className="narrow my-students">
      <PageHead title="الطلاب" sub={active.length > 0 && studentsWord(students.length, allGirls ? "female" : "male")} />
      {!active.length && <Notice>لا حلقات نشطة في فروعك بعد. يضيفها مسؤول النظام.</Notice>}
      {active.length > 0 && (
        <label className="find-box"><NavIcon name="search" />
          <input className="input" type="search" autoComplete="off" aria-label="ابحث باسم الطالب" placeholder="ابحث باسم الطالب" value={view.text} onChange={(e) => change({ text: e.target.value })} />
        </label>
      )}
      {/* البحث في كل الفروع، فيختفي الشريط والقوائم أثناءه */}
      {!hits && branches.length > 1 && <div className="chips" role="group" aria-label="الفروع">{chip(null, "الكل")}{branches.map((b) => chip(b.id, b.name))}</div>}

      {hits ? (
        <>
          <p className="sub" role="status">{!hits.length ? "لا يوجد طالب بهذا الاسم في حلقاتك." : hits.length > FOUND ? `وجدنا ${hits.length}. هؤلاء أول ${FOUND}، أكمل الاسم لتقليلهم.` : `وجدنا ${hits.length}.`}</p>
          {hits.length > 0 && (
            <ul className="name-rows framed-rows">
              {hits.slice(0, FOUND).map((s) => {
                const c = data.circles.find((x) => x.id === s.circleId);
                return <li key={s.id}><a href={href(`student/${s.id}`)}><span className="sr-name"><b>{s.fullName}</b><small>{[c?.name, c && branchOf(data, c)].filter(Boolean).join("، ")}</small></span>{status(s)}<span className="go" aria-hidden>‹</span></a></li>;
              })}
            </ul>
          )}
        </>
      ) : (
        <>
          {follow.length > 0 && (
            <section aria-labelledby="ms-follow">
              <h2 id="ms-follow" className="home-title">تحتاج متابعة</h2>
              <ul className="decide-rows">
                {follow.map((f) => (
                  <li key={f.key}>
                    <button type="button" className="decide-row" onClick={() => setOpen(f.key)}>
                      <span className="decide-icon" data-tone={f.key === "dropout" ? "error" : "warn"}><NavIcon name={ICON[f.key]} /></span>
                      <span className="decide-text"><b>{f.title}</b><small>{f.about || f.students.slice(0, 2).map((s) => s.fullName.split(" ")[0]).join(" · ")}</small></span>
                      <b className="num row-count">{f.students.length}</b>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section aria-labelledby="ms-circles">
            <h2 id="ms-circles" className="home-title">حسب الحلقة</h2>
            <ul className="decide-rows">
              {circles.map((c) => (
                <li key={c.id}>
                  <a className="decide-row" href={href(`circle/${c.id}`)}>
                    <span className="decide-icon"><NavIcon name="book" /></span>
                    <span className="decide-text"><b>{c.name}</b><small>{[branchOf(data, c), data.teachers.find((t) => t.id === c.teacherId)?.fullName].filter(Boolean).join(" · ")}</small></span>
                    <b className="num row-count">{rosterOf(data.students, c.id).length}</b>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {adding && (() => {
        const chosen = pick ?? (active.length === 1 ? active[0]!.id : null);
        const close = () => { setPick(null); replace("students"); };
        return chosen === null ? (
          <Sheet open title="إضافة طالب" onClose={close}>
            <ul className="decide-rows">
              {active.map((c) => (
                <li key={c.id}><button type="button" className="decide-row" onClick={() => setPick(c.id)}>
                  <span className="decide-icon"><NavIcon name="book" /></span>
                  <span className="decide-text"><b>{c.name}</b><small>{branchOf(data, c)}</small></span>
                </button></li>
              ))}
            </ul>
          </Sheet>
        ) : <AddStudent circleId={chosen} defaultDirection={data.settings.default_direction} onClose={close}
          onAdded={async () => { await refresh(); go(`circle/${chosen}`); }} />;
      })()}
      {shown && (
        <Sheet open title={shown.title} onClose={() => setOpen(null)}>
          <ul className="ros-rows">
            {shown.students.map((s) => (
              <li key={s.id} className="ros-row">
                <a className="decide-text" href={href(`student/${s.id}`)}><b>{s.fullName}</b><small>{placeOf(s)}</small></a>
                {status(s)}
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </div>
  );
}
