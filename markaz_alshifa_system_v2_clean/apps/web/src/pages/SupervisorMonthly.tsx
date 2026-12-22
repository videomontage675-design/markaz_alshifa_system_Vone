// «تقارير الشهر» عند المشرف بالتصميم المعتمد: الأرقام، ثم ما أعادته المديرة مع ملاحظتها، ثم بقية الحلقات.
import { useState } from "react";
import { can, currentMonth, isMonthOver, previousMonth, type MonthlyDTO, type MonthlyListItem } from "@alshifa/domain";
import type { User } from "../lib/api";
import { useFetch } from "../lib/useFetch";
import { countNoun, dateTime, pct } from "../lib/format";
import { go, href } from "../lib/router";
import { Notice, PageHead } from "../components/ui";
import { NavIcon } from "../components/Icon";
import { MonthPicker } from "../components/PeriodPicker";
import { Stale } from "./report-parts";

/** ملاحظة المديرة تُجلب لما أُعيد فقط: لا تأتي مع القائمة. */
function Returned({ i, month }: { i: MonthlyListItem; month: string }) {
  const { data } = useFetch<MonthlyDTO>(`/monthly/${i.circleId}/${month}`);
  return (
    <section className="card-return">
      <div className="decide-row">
        <span className="decide-icon" data-tone="error"><NavIcon name="refresh" /></span>
        <span className="decide-text"><b>{i.circleName}</b><small>{i.branchName}{data?.returned && ` · أعادته المديرة ${dateTime(data.returned.at)}`}</small></span>
      </div>
      {data?.returned?.note && <p className="return-note">«{data.returned.note}»</p>}
      <a className="btn btn-primary btn-big" href={href(`month/${i.circleId}/${month}`)}>صحّح الكشف</a>
    </section>
  );
}

export function MonthlyList({ month: m, user }: { month?: string; user: User }) {
  const month = m ?? previousMonth(currentMonth());
  const { data, error, staleAt } = useFetch<{ items: MonthlyListItem[] }>(`/monthly?month=${month}`);
  const [all, setAll] = useState(false);
  const items = data?.items ?? [];
  // «أُعيد إليك» لمن يصحّح الكشوف وحده، والإدارة ترى المُعاد صفاً بين الحلقات
  const mine = can(user, "week.submit");
  const back = items.filter((i) => i.status === "returned");
  const returned = mine ? back : [];
  const approved = items.filter((i) => i.status === "approved");
  const waiting = items.filter((i) => i.status === "draft");
  const rest = items.filter((i) => !returned.includes(i) && (all || i.status !== "approved"));
  const row = (i: MonthlyListItem) => {
    const ok = i.status === "approved", gone = i.status === "returned";
    const missing = i.missingWeeks ? `لم يُرفع ${countNoun(i.missingWeeks, { one: "أسبوع واحد", two: "أسبوعان", few: "أسابيع", many: "أسبوعاً" })}` : null;
    return (
      <li key={i.circleId}>
        <a className="decide-row" href={href(`month/${i.circleId}/${month}`)}>
          <span className="decide-icon" data-tone={ok ? "ok" : gone ? "error" : undefined}><NavIcon name={ok ? "check" : gone ? "refresh" : "clock"} /></span>
          <span className="decide-text"><b>{i.circleName}</b>
            <small>{[i.branchName, i.attendanceRate !== null && `الحضور \u2066${pct(i.attendanceRate)}\u2069`, missing].filter(Boolean).join(" · ")}</small></span>
          <span className="badge" data-tone={ok ? "ok" : gone ? "error" : "warn"}>{ok ? "معتمد" : gone ? "أُعيد إلى المشرف" : isMonthOver(month) ? "بانتظار المديرة" : "لم ينتهِ الشهر"}</span>
        </a>
      </li>
    );
  };
  return (
    <>
      <PageHead back={href(user.workspace === "supervisor" ? "sheets" : "")} title="تقارير الشهر" />
      <MonthPicker value={month} onChange={(x) => go(`monthly/${x}`)} />
      <Stale at={staleAt} />
      {error && !data && <Notice tone="error">{error}</Notice>}
      {items.length > 0 && (
        <dl className="month-sum">
          <div><dd className="num">{approved.length}</dd><dt>معتمدة</dt></div>
          <div><dd className="num">{waiting.length}</dd><dt>بانتظار المديرة</dt></div>
          <div><dd className="num" data-tone={back.length ? "error" : undefined}>{back.length}</dd><dt>{mine ? "أُعيد إليك" : "أُعيدت"}</dt></div>
        </dl>
      )}
      {returned.length > 0 && (
        <section aria-labelledby="mo-back">
          <h2 id="mo-back" className="home-title">أُعيد إليك</h2>
          {returned.map((i) => <Returned key={i.circleId} i={i} month={month} />)}
        </section>
      )}
      {(rest.length > 0 || approved.length > 0) && (
        <section aria-labelledby="mo-rest">
          <h2 id="mo-rest" className="home-title">{returned.length ? "بقية الحلقات" : "الحلقات"}</h2>
          <ul className="decide-rows">
            {rest.map(row)}
            {approved.length > 0 && (
              <li><button type="button" className="decide-row row-more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "إخفاء المعتمدة" : `المعتمدة كلها (${approved.length})`}</button></li>
            )}
          </ul>
        </section>
      )}
    </>
  );
}
