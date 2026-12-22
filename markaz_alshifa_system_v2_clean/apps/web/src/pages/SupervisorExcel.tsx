// «ملفات Excel» عند المشرف بالتصميم المعتمد: حلقات الأسبوع صفوفاً، والضغط يفتح العمل بالملف.
import { useState } from "react";
import { currentWeekStart } from "@alshifa/domain";
import { useSync } from "../lib/sync";
import { branchOf, sheetState } from "../lib/tasks";
import { daySpan } from "../lib/format";
import { go, href } from "../lib/router";
import { Notice, PageHead } from "../components/ui";
import { NavIcon } from "../components/Icon";
import { ExcelPanel } from "./ExcelPanel";
import { isOpen, sheetHref } from "./Supervisor";

export function PickExcel() {
  const { data, outbox, online } = useSync();
  const [excel, setExcel] = useState<number | null>(null);
  const week = currentWeekStart();
  if (!data) return null;
  return (
    <div className="narrow">
      <PageHead back={href("sheets")} title="ملفات Excel" sub={daySpan(week, data.settings.study_last_day)} />
      {!online && <Notice>العمل بملف Excel يحتاج اتصالاً.</Notice>}
      <section aria-labelledby="xl-circles">
        <h2 id="xl-circles" className="home-title">حلقات الأسبوع</h2>
        <ul className="decide-rows">
          {data.circles.filter((c) => c.status === "active").map((c) => {
            const st = sheetState(data, outbox, c.id, week);
            const body = (
              <>
                <span className="decide-icon" data-tone={st === "done" ? "ok" : undefined}><NavIcon name={st === "done" ? "check" : "table"} /></span>
                <span className="decide-text"><b>{c.name}</b><small>{[branchOf(data, c), st === "done" ? "رُفعت" : st === "queued" ? "بانتظار الإرسال" : "لم تُرفع"].join(" · ")}</small></span>
                <NavIcon name={isOpen(st) ? "upload" : "chev"} />
              </>
            );
            return (
              <li key={c.id}>
                {isOpen(st)
                  ? <button type="button" className="decide-row" disabled={!online} onClick={() => setExcel(c.id)}>{body}</button>
                  : <a className="decide-row" href={sheetHref(c.id, week, st)}>{body}</a>}
              </li>
            );
          })}
        </ul>
      </section>
      {excel !== null && <ExcelPanel open onClose={() => setExcel(null)} circleId={excel} week={week}
        female={data.circles.find((c) => c.id === excel)?.gender === "female"}
        onDone={() => go(`report/week/${excel}/${week}`)} />}
    </div>
  );
}
