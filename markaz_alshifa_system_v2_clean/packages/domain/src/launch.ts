// أسبوع إطلاق الفرع (R27): يدخل الفرع النظام من سبت تحدده المديرة، ولا يُحسب قبله.
// وتقرّر المديرة متى يصبح تقرير النظام هو الرسمي للفرع بدل التقرير القديم.
import { weeksOfMonth, type IsoDate } from "./calendar";

/** هل يُحسب الفرع في هذا الأسبوع؟ الفرع بلا أسبوع إطلاق لم يبدأ. */
export const isLiveIn = (liveFrom: IsoDate | null | undefined, weekStart: IsoDate): boolean =>
  !!liveFrom && weekStart >= liveFrom;

/** أسابيع الشهر التي يُحسب فيها الفرع، من أسبوع إطلاقه. فأول شهر له جزئي. */
export const liveWeeksOfMonth = (month: string, liveFrom: IsoDate | null | undefined): IsoDate[] =>
  weeksOfMonth(month).filter((w) => isLiveIn(liveFrom, w));

/** مراحل الفرع: لم يبدأ ← بدأ والمقارنة جارية ← تقرير النظام رسمي. */
export type BranchStage = "not_started" | "comparing" | "official";

export const BRANCH_STAGE_LABELS: Record<BranchStage, string> = {
  not_started: "لم يبدأ",
  comparing: "بدأ، والمقارنة جارية",
  official: "تقرير النظام رسمي",
};

/** الفرع الذي موعد بدايته بعد الأسبوع الجاري لم يبدأ بعد، ولو حُدد موعده. */
export function branchStage(b: { liveFrom: IsoDate | null; officialAt: string | null }, currentWeek: IsoDate): BranchStage {
  if (!isLiveIn(b.liveFrom, currentWeek)) return "not_started";
  return b.officialAt ? "official" : "comparing";
}

/** «السبت 02/01/2027» */
export function saturdayLabel(d: IsoDate): string {
  const [y, m, day] = d.split("-");
  return `السبت ${day}/${m}/${y}`;
}
