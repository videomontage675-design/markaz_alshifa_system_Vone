// وحدة الشهر (monthly): حال التقرير الشهري. سير الاعتماد نفسه ينتقل إلى هنا من reports.ts (ADR-0016، الخطوة 3).
import { monthOfWeek } from "@alshifa/domain";
import { one, type Queryable } from "../db/db";

export async function isMonthApproved(q: Queryable, circleId: number, weekStart: string): Promise<boolean> {
  return Boolean(await one(
    q, "select 1 from monthly_reports where circle_id = $1 and month = $2 and status = 'approved'",
    [circleId, monthOfWeek(weekStart)]));
}
