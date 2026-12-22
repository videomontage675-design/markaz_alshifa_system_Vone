// «الفروع» لمسؤول النظام: بطاقة الجاهزية، ثم مربع لكل فرع بنقاط حاله الثلاث. والناقص أولاً، والموقوف آخراً.
import { useState } from "react";
import type { UserDTO } from "@alshifa/domain";
import { api } from "../../lib/api";
import { useSync } from "../../lib/sync";
import { useFetch } from "../../lib/useFetch";
import { go, href } from "../../lib/router";
import { arCount } from "../../lib/insights";
import { branchDots, branchReadiness, setupGaps, type Dot } from "../../lib/setup";
import { NavIcon } from "../../components/Icon";
import { Ring } from "../../components/Ring";
import { Field, Notice, PageHead, Sheet } from "../../components/ui";
import { useAction } from "./parts";

const DOTS = [["circles", "الحلقات"], ["supervisor", "المشرف"], ["roster", "الكشوف الأولى"]] as const;
const DOT_WORD: Record<Dot, string> = { ok: "مكتمل", warn: "ناقص", error: "غير موجود" };
export const circlesWord = (n: number) => arCount(n, { one: "حلقة واحدة", two: "حلقتان", few: "حلقات", many: "حلقة" });
export const studentsCount = (n: number) => `${n} ${n >= 3 && n <= 10 ? "طلاب" : n === 1 ? "طالب" : n === 2 ? "طالبان" : "طالباً"}`;

export function BranchList({ adding }: { adding: boolean }) {
  const { data, online } = useSync();
  const { data: res, error } = useFetch<{ users: UserDTO[] }>("/admin/users");
  const { run, busy, note } = useAction();
  const [name, setName] = useState("");
  if (!data) return null;
  const users = res?.users ?? null;
  const gaps = users ? setupGaps(data, users) : [];
  const { ready, total } = branchReadiness(data, gaps);
  const readyIds = new Set(ready.map((b) => b.id));
  const short = data.branches.filter((b) => b.status === "active" && !readyIds.has(b.id));
  const order = (b: (typeof data.branches)[number]) => (b.status !== "active" ? 2 : readyIds.has(b.id) ? 1 : 0);
  const branches = [...data.branches].sort((x, y) => order(x) - order(y));
  const add = async () => {
    let id = 0;
    if (await run(async () => { id = (await api<{ id: number }>("/admin/branches", { body: { name: name.trim() } })).id; }, `أُضيف فرع ${name.trim()}`)) {
      setName(""); go(`branches/${id}/circles`);
    }
  };
  return (
    <div className="admin-page">
      <PageHead title="الفروع" actions={<a className="icon-btn" href={href("branches/new")} aria-label="فرع جديد"><NavIcon name="plus" /></a>} />
      {note}
      {error && !users && <Notice tone="error">{error}</Notice>}
      {users && (
        <section className="glance-card" aria-labelledby="br-ready">
          <div className="glance-card-top">
            <span className="week-name">جاهزية الفروع</span>
            {short.length > 0 && <span className="badge" data-tone="warn">ناقص</span>}
          </div>
          <div className="glance-card-row">
            <Ring done={ready.length} of={total} />
            <div>
              <h2 id="br-ready">{short.length ? `بقي ${short.length === 1 ? "فرع واحد" : short.length === 2 ? "فرعان" : arCount(short.length, { one: "", two: "", few: "فروع", many: "فرعاً" })}` : "الفروع جاهزة"}</h2>
              <p>{short.length ? short.slice(0, 3).map((b) => b.name).join(" · ") + (short.length > 3 ? " · …" : "") : `${total} من ${total}`}</p>
            </div>
          </div>
        </section>
      )}
      <div className="br-legend" aria-hidden>{DOTS.map(([k, l]) => <span key={k}><i />{l}</span>)}</div>
      <ul className="br-cards">
        {branches.map((b) => {
          const circles = data.circles.filter((c) => c.branchId === b.id && c.status === "active");
          const students = data.students.filter((s) => circles.some((c) => c.id === s.circleId) && (s.status === "regular" || s.status === "dropout")).length;
          const dots = branchDots(gaps, b.id);
          return (
            <li key={b.id}>
              <a className="br-card" href={href(`branches/${b.id}/circles`)} data-off={b.status !== "active" || undefined}>
                <b>{b.name}</b>
                <small>{b.status === "active" ? `${circlesWord(circles.length)} · ${studentsCount(students)}` : "موقوف"}</small>
                {users && b.status === "active" && (
                  <span className="br-dots" role="img" aria-label={DOTS.map(([k, l]) => `${l} ${DOT_WORD[dots[k]]}`).join("، ")}>
                    {DOTS.map(([k]) => <i key={k} data-tone={dots[k]} />)}
                  </span>
                )}
              </a>
            </li>
          );
        })}
      </ul>
      <Sheet open={adding} title="فرع جديد" onClose={() => go("branches")}
        footer={<button className="btn btn-primary" disabled={busy || !online || !name.trim()} onClick={add}>أضف الفرع</button>}>
        <Field label="اسم الفرع"><input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
      </Sheet>
    </div>
  );
}
