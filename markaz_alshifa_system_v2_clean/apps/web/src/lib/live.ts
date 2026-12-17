// R27: الحلقة تُطالَب بكشف أسبوع ما إذا كانت نشطة وقد بدأ فرعها في النظام قبله.
import { isLiveIn, type Bootstrap, type CircleDTO, type IsoDate } from "@alshifa/domain";

type Boot = Pick<Bootstrap, "branches" | "circles">;

export const branchLiveIn = (boot: Pick<Bootstrap, "branches">, branchId: number, week: IsoDate) =>
  isLiveIn(boot.branches.find((b) => b.id === branchId)?.liveFrom, week);

/** الحلقات النشطة المطالَبة بكشف هذا الأسبوع. */
export const liveCircles = (boot: Boot, week: IsoDate): CircleDTO[] =>
  boot.circles.filter((c) => c.status === "active" && branchLiveIn(boot, c.branchId, week));
