// «راجع قبل الرفع»: ثلاثة أرقام، ثم ما يحتاج نظرك، ثم الطلاب، و«ارفع الكشف» ثابت أسفلها.
import { useState } from "react";
import { exceptionsSummary, type Bootstrap } from "@alshifa/domain";
import { asEntry, missedDays } from "../../lib/entry";
import { pct, spanText } from "../../lib/format";
import { absenceText } from "../../components/WeekSummary";
import { NavIcon } from "../../components/Icon";
import { href } from "../../lib/router";
import type { Row } from "../WeekEntry";

/** الظاهر من الطلاب قبل «الكل» */
const FIRST = 5;

export function Review({ rows, female, meetingDays, gradeCodes, grades, page, onSend }: {
  rows: Row[]; female: boolean; meetingDays: number; gradeCodes: string[]; grades: Bootstrap["grades"]; page: string; onSend: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  const w = (m: string, f: string) => (female ? f : m);
  const stalled = new Set(exceptionsSummary(
    rows.map((r) => ({ studentId: r.s.id, name: r.name, direction: r.s.direction, entry: asEntry(r.entry), history: r.history })), { meetingDays, gradeCodes }).stalled);

  const days = rows.length * meetingDays;
  const missed = rows.reduce((n, r) => n + Math.min(missedDays(r.entry), meetingDays), 0);
  const rate = days ? (days - missed) / days : 1;
  // ما يحتاج نظرك: حفظ أقل مما سبق (أكّده)، أو لم يتقدّم منذ ثلاثة أسابيع
  const look = rows.flatMap((r): { r: Row; text: string; badge: string; tone: "error" | "warn" }[] => {
    if (r.fullyAbsent) return [];
    if (r.entry.regressionConfirmed) return [{ r, text: "الحفظ أقل من الأسبوع الماضي", badge: "صحّح", tone: "error" }];
    if (stalled.has(r.s.id)) return [{ r, text: "لم يتقدّم منذ 3 أسابيع", badge: "راجع", tone: "warn" }];
    return [];
  });

  const grade = (r: Row) => grades.findIndex((g) => g.code === r.entry.grade);
  const detail = (r: Row) => {
    const e = asEntry(r.entry);
    if (r.fullyAbsent) return absenceText(e, female);
    return [spanText(e.hifz, ""), missedDays(e) > 0 && absenceText(e, female)].filter(Boolean).join(" · ");
  };
  const shown = all ? rows : rows.slice(0, FIRST);

  return (
    <>
      <dl className="mr-kpis">
        <div><dd className="num">{rows.length}/{rows.length}</dd><dt>{w("أُدخلوا", "أُدخلن")}</dt></div>
        <div><dd className="num" dir="ltr">{`\u2066${pct(rate)}\u2069`}</dd><dt>الحضور</dt></div>
        <div><dd className="num" data-tone={look.length ? "error" : undefined}>{look.length}</dd><dt>يحتاج نظرك</dt></div>
      </dl>

      {look.length > 0 && (
        <section aria-labelledby="rv-look">
          <h2 id="rv-look" className="home-title">يحتاج نظرك</h2>
          <ul className="decide-rows">
            {look.map(({ r, text, badge, tone }) => (
              <li key={r.s.id}>
                <a className="decide-row" href={href(`${page}/s/${r.s.id}`)}>
                  <span className="decide-icon" data-tone={tone}><NavIcon name="alert" /></span>
                  <span className="decide-text"><b>{r.name}</b><small>{text}</small></span>
                  <span className="badge" data-tone={tone}>{badge}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="rv-all">
        <h2 id="rv-all" className="home-title">{w("الطلاب", "الطالبات")}</h2>
        <div className="rv-list">
          {shown.map((r) => (
            <a key={r.s.id} href={href(`${page}/s/${r.s.id}`)}>
              <b>{r.name}</b>
              <small>{detail(r)}</small>
              {r.fullyAbsent
                ? <span className="badge" data-tone="error">{w("غاب", "غابت")} الأسبوع</span>
                : <span className="badge" data-tone={grade(r) === 0 ? "ok" : grade(r) === 1 ? "warn" : undefined}>{grades[grade(r)]?.label}</span>}
            </a>
          ))}
          {rows.length > FIRST && (
            <button type="button" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "أقل" : `الكل (${rows.length})`}</button>
          )}
        </div>
      </section>

      <div className="actionbar">
        <button className="btn btn-primary btn-big" disabled={busy} onClick={() => { setBusy(true); void onSend().finally(() => setBusy(false)); }}>ارفع الكشف</button>
      </div>
    </>
  );
}
