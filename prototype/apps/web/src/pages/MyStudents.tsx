// «الطلاب» عند المشرف (شكل اختاره صاحب المشروع): شريط الفروع، وبحث بالاسم، ثم حلقات تُفتح في مكانها.
// يصل المشرف إلى الطالب أو يضيفه دون الانتقال بين صفحات. والنقل وتغيير الحالة والترتيب في صفحة الحلقة (CirclePage.tsx).
import { useState } from "react";
import { isCounted, STUDENT_STATUS_LABELS, type CircleDTO, type StudentDTO } from "@alshifa/domain";
import { refresh, useSync } from "../lib/sync";
import type { BranchChoice } from "../lib/circles";
import { findStudents, firstOf, reachedIn, rosterOf } from "../lib/students";
import { branchOf } from "../lib/tasks";
import { circlesPhrase, studentsWord } from "../lib/format";
import { href } from "../lib/router";
import { Empty, Notice, PageHead } from "../components/ui";
import { NavIcon } from "../components/Icon";
import { AddStudent } from "./CirclePage";

/** ما كان مفتوحاً يبقى حين يعود المشرف من صفحة طالب. */
const kept: { branch?: BranchChoice; open?: ReadonlySet<number>; all: ReadonlySet<number>; text: string } = { all: new Set(), text: "" };

const toggled = (set: ReadonlySet<number>, id: number) => {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
};

const FOUND = 8;

export function MyStudents() {
  const { data, online } = useSync();
  const [view, setView] = useState({ ...kept });
  const [adding, setAdding] = useState<CircleDTO | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  if (!data) return null;
  const change = (p: Partial<typeof kept>) => { Object.assign(kept, p); setView({ ...kept }); };

  const active = data.circles.filter((c) => c.status === "active");
  const branches = data.branches.filter((b) => active.some((c) => c.branchId === b.id));
  const known = view.branch === null || branches.some((b) => b.id === view.branch);
  const branch = branches.length < 2 ? null : known ? view.branch! : branches[0]!.id;
  const inBranch = (id: BranchChoice) => active.filter((c) => id === null || c.branchId === id);
  const count = (circles: readonly CircleDTO[]) => circles.reduce((n, c) => n + rosterOf(data.students, c.id).length, 0);
  const circles = inBranch(branch);
  // أول مرة: الحلقة الأولى مفتوحة، فيرى المشرف أن الأسماء داخل الحلقات
  const open = view.open ?? new Set(circles.slice(0, 1).map((c) => c.id));
  const hits = findStudents(data.students, view.text);
  const allGirls = active.length > 0 && active.every((c) => c.gender === "female");

  const status = (s: StudentDTO) => s.status !== "regular" && <span className="badge" data-tone={s.status === "dropout" ? "warn" : undefined}>{s.status === "dropout" && s.gender === "female" ? "منقطعة" : STUDENT_STATUS_LABELS[s.status]}</span>;
  const chip = (id: BranchChoice, name: string) => (
    <button key={id ?? "all"} type="button" aria-pressed={branch === id} onClick={() => change({ branch: id, open: new Set(inBranch(id).slice(0, 1).map((c) => c.id)) })}>
      {name}<small className="num">{count(inBranch(id))}</small>
    </button>
  );

  return (
    <div className="narrow my-students">
      <PageHead back={href("")} title="الطلاب" sub={active.length > 0 && `${studentsWord(count(active), allGirls ? "female" : "male")} في ${circlesPhrase(active.length)}`} />
      {added && !hits && <Notice tone="ok">أُضيف {added}.</Notice>}
      {!active.length && <Notice>لا حلقات نشطة في فروعك بعد. يضيفها مسؤول النظام.</Notice>}

      {/* البحث في كل الفروع، فيختفي الشريط والحلقات أثناءه */}
      {!hits && branches.length > 1 && <div className="branch-bar" role="group" aria-label="الفروع">{chip(null, "الكل")}{branches.map((b) => chip(b.id, b.name))}</div>}
      {active.length > 0 && (
        <label className="find-box"><NavIcon name="search" />
          <input className="input" type="search" autoComplete="off" aria-label="ابحث باسم الطالب" placeholder="ابحث باسم الطالب" value={view.text} onChange={(e) => change({ text: e.target.value })} />
        </label>
      )}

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
      ) : circles.map((c) => {
        const list = rosterOf(data.students, c.id), shown = firstOf(list, view.all.has(c.id));
        const isOpen = open.has(c.id), away = list.filter((s) => s.status === "dropout").length;
        const girls = c.gender === "female";
        const others = data.students.some((s) => s.circleId === c.id && !isCounted(s.status));
        return (
          <section key={c.id} className="fold-circle" data-open={isOpen || undefined}>
            <h2><button type="button" aria-expanded={isOpen} onClick={() => change({ open: toggled(open, c.id) })}>
              <span className="sr-name"><b>{c.name}</b><small>{[branch === null && branchOf(data, c), list.length ? studentsWord(list.length, c.gender) : girls ? "لا طالبات" : "لا طلاب", data.teachers.find((t) => t.id === c.teacherId)?.fullName].filter(Boolean).join("، ")}</small></span>
              {away > 0 && <span className="badge" data-tone="warn">{girls ? "منقطعات" : "منقطعون"}: {away}</span>}
            </button></h2>
            {isOpen && (
              <>
                {list.length ? (
                  <ol className="name-rows">
                    {shown.map((s, i) => (
                      <li key={s.id}><a href={href(`student/${s.id}`)}><span className="ec-n num">{i + 1}</span><span className="sr-name"><b>{s.fullName}</b><small>{reachedIn(s, data.records)}</small></span>{status(s)}<span className="go" aria-hidden>‹</span></a></li>
                    ))}
                  </ol>
                ) : <Empty>{girls ? "لا طالبات في هذه الحلقة بعد." : "لا طلاب في هذه الحلقة بعد."}</Empty>}
                {shown.length < list.length && <button type="button" className="show-names" onClick={() => change({ all: toggled(view.all, c.id) })}>عرض البقية ({list.length - shown.length})</button>}
                <div className="fold-actions">
                  <button type="button" className="btn btn-quiet" disabled={!online} onClick={() => { setAdded(null); setAdding(c); }}><NavIcon name="plus" />{girls ? "إضافة طالبة إلى الحلقة" : "إضافة طالب إلى الحلقة"}</button>
                  {!online && <p className="sub">الإضافة تحتاج اتصالاً.</p>}
                  {(list.length > 0 || others) && <a href={href(`circle/${c.id}`)}>النقل وتغيير الحالة وترتيب الدفتر ‹</a>}
                </div>
              </>
            )}
          </section>
        );
      })}

      {adding && <AddStudent circleId={adding.id} defaultDirection={data.settings.default_direction} onClose={() => setAdding(null)}
        onAdded={async (name) => {
          // الجديد في آخر الدفتر: نعرض الحلقة كاملة ليراه المشرف
          change({ all: new Set(view.all).add(adding.id) });
          setAdding(null); await refresh(); setAdded(name); scrollTo(0, 0);
        }} />}
    </div>
  );
}
