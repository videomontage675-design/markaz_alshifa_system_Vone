// ملخص الكشف قبل رفعه (ق-13): واحد للإدخال من الواجهة ومن ملف Excel، لأن الرفع يقفل الكشف (R16).
import type { ReactNode } from "react";
import { compareProgress, unitLabel, type Direction, type WeeklyEntry, type WeekSummaryRow } from "@alshifa/domain";
import { daysPhrase, spanText } from "../lib/format";
import { missedDays } from "../lib/entry";

export function absenceText(e: WeeklyEntry, female: boolean): string {
  if (!e.absenceDays) return `عذر ${daysPhrase(e.excuseDays)}`;
  return `${female ? "غابت" : "غاب"} ${daysPhrase(missedDays(e))}${e.excuseDays ? `، منها ${e.excuseDays} بعذر` : ""}`;
}

export const reachedText = ({ hifz }: WeeklyEntry, direction: Direction) =>
  hifz ? unitLabel(hifz.unit, direction === "forward" ? hifz.to : hifz.from) : "اختر الحفظ";

export function WeekSummary({ rows, female }: { rows: WeekSummaryRow[]; female: boolean }) {
  const w = (m: string, f: string) => (female ? f : m);
  const here = rows.filter((r) => !r.fullyAbsent);
  const progressed = (r: WeekSummaryRow) => !r.before || !["same", "regressed"].includes(compareProgress(r.before, r.entry.hifz!, r.direction));
  const list = (title: string, items: WeekSummaryRow[], text: (r: WeekSummaryRow) => ReactNode) => items.length > 0 && (
    <details className="more">
      <summary><span>{title} (<span className="num">{items.length}</span>)</span></summary>
      <ul className="pairs">{items.map((r) => <li key={r.id}><span>{r.name}</span><span className="sub">{text(r)}</span></li>)}</ul>
    </details>
  );
  return (
    <>
      <div className="sum-two">
        <p><strong className="num">{here.filter(progressed).length}</strong>تقدّم {w("حفظهم", "حفظهن")}</p>
        <p><strong className="num">{here.filter((r) => r.entry.review).length}</strong>{w("راجعوا", "راجعن")}</p>
      </div>
      <div>
        {list(w("غابوا", "غبن"), rows.filter((r) => missedDays(r.entry) > 0), (r) => absenceText(r.entry, female))}
        {list(`لم يتقدم ${w("حفظهم", "حفظهن")}`, here.filter((r) => !progressed(r)), (r) => <>{reachedText(r.entry, r.direction)}{r.stalled && <b>، منذ 3 أسابيع</b>}</>)}
        {list(w("لم يراجعوا", "لم يراجعن"), here.filter((r) => !r.entry.review), () => "")}
        {list("كل ما سجّلته", rows, (r) => (r.fullyAbsent ? `${w("غاب", "غابت")} الأسبوع كله` : <>حفظ: {reachedText(r.entry, r.direction)}<br />مراجعة: {spanText(r.entry.review, "لا")}</>))}
      </div>
    </>
  );
}
