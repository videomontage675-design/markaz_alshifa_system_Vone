// أسبوع إطلاق الفرع (R27): المديرة وحدها تحدد متى يبدأ الفرع في النظام، وتغيّره أو تلغيه متى شاءت،
// وتعلن متى يصبح تقرير النظام هو الرسمي للفرع بدل التقرير القديم. ويصل المشرف إشعار بكل ذلك.
//   القاعدة الثابتة الوحيدة: لا يقع أسبوع مرفوع قبل بداية فرعه، فلا يختفي شيء مما رُفع من أي تقرير.
import { currentWeekStart, isLiveIn, isSaturday, message, saturdayLabel, weekLabel, type BranchDTO } from "@alshifa/domain";
import { one, type Db, type Queryable } from "../db/db";
import type { AuthUser } from "../auth/sessions";
import { badRequest, conflict, isoDate, notFound, requireRole } from "../http";
import { deliverPushLater, notify, supervisorIds, type Created } from "./notify";

const SELECT = `select id, name, status, live_from as "liveFrom", official_at as "officialAt" from branches where id = $1`;

/** الفرع مقفلاً حتى نهاية المعاملة: لا يتداخل تعديلان على موعده. */
async function lockBranch(q: Queryable, id: number): Promise<BranchDTO> {
  const b = await one<BranchDTO>(q, `${SELECT} for update`, [id]);
  if (!b) throw notFound("الفرع غير موجود.");
  return b;
}

const audit = (q: Queryable, user: AuthUser, action: string, id: number, details: unknown) => q.query(
  "insert into audit_log (user_id, action, entity, entity_id, details) values ($1, $2, 'branch', $3, $4)",
  [user.id, action, String(id), JSON.stringify(details)]);

/** تحديد موعد البداية أو تغييره (أي سبت، سابقاً أو قادماً)، أو إلغاؤه بـ null. */
export async function setLaunch(db: Db, user: AuthUser, branchId: number, body: unknown, now = new Date()): Promise<BranchDTO> {
  requireRole(user, "manager");
  const raw = (body as { liveFrom?: unknown } | null)?.liveFrom;
  if (raw === undefined) throw badRequest("اختاري سبت البداية.");
  const liveFrom = raw === null ? null : isoDate(raw, "سبت البداية");
  if (liveFrom && !isSaturday(liveFrom)) throw badRequest(message("WEEK_NOT_SATURDAY"));

  const pushes: Created[] = [];
  const branch = await db.tx(async (q) => {
    const b = await lockBranch(q, branchId);
    if (b.liveFrom === liveFrom) return b;
    const first = await one<{ week: string | null }>(
      q, `select min(s.week_start) as week from week_submissions s join circles c on c.id = s.circle_id where c.branch_id = $1`,
      [branchId]);
    if (first?.week) {
      if (liveFrom === null) throw conflict(message("LAUNCH_HAS_UPLOADS"));
      if (liveFrom > first.week) throw conflict(message("LAUNCH_AFTER_UPLOADS", { week: weekLabel(first.week) }));
    }
    // فرع صار موعده بعد الأسبوع الجاري، أو أُلغي موعده، لم يبدأ: يعود تقريره القديم هو المعتمد
    const started = isLiveIn(liveFrom, currentWeekStart(now));
    await q.query(
      `update branches set live_from = $2,
              official_at = case when $3 then official_at end, official_by = case when $3 then official_by end
        where id = $1`, [branchId, liveFrom, started]);
    await audit(q, user, "branch_launch", branchId, { from: b.liveFrom, to: liveFrom });
    pushes.push(...await notify(q, await supervisorIds(q, branchId), liveFrom
      ? {
        kind: "branch_launch",
        title: `يبدأ فرع ${b.name} في النظام ${saturdayLabel(liveFrom)}`,
        body: "من ذلك الأسبوع تُرفع كشوف حلقاتك من التطبيق، ولا يُرفع أسبوع قبله. وأرسل تقريرك الشهري القديم كالمعتاد حتى تعلن المديرة أن تقرير النظام هو الرسمي.",
        link: "#/", dedupeKey: `launch:${branchId}:${liveFrom}:${now.toISOString()}`,
      }
      : {
        kind: "branch_launch",
        title: `أُلغي موعد بداية فرع ${b.name} في النظام`,
        body: "ستحدد المديرة موعداً جديداً. استمر على طريقتك الحالية حتى ذلك الحين.",
        link: "#/", dedupeKey: `launch:${branchId}:none:${now.toISOString()}`,
      }));
    return one<BranchDTO>(q, SELECT, [branchId]) as Promise<BranchDTO>;
  });
  deliverPushLater(db, pushes);
  return branch;
}

/** إعلان أن تقرير النظام هو الرسمي للفرع (official = true)، أو العودة إلى مرحلة المقارنة (false). */
export async function setOfficial(db: Db, user: AuthUser, branchId: number, body: unknown, now = new Date()): Promise<BranchDTO> {
  requireRole(user, "manager");
  const official = (body as { official?: unknown } | null)?.official;
  if (typeof official !== "boolean") throw badRequest("طلب غير صالح.");

  const pushes: Created[] = [];
  const branch = await db.tx(async (q) => {
    const b = await lockBranch(q, branchId);
    if (Boolean(b.officialAt) === official) return b;
    if (official && !isLiveIn(b.liveFrom, currentWeekStart(now))) throw conflict(message("OFFICIAL_NOT_STARTED"));
    await q.query(
      `update branches set official_at = case when $2 then now() end, official_by = case when $2 then $3::int end where id = $1`,
      [branchId, official, user.id]);
    await audit(q, user, official ? "branch_official" : "branch_comparing", branchId, {});
    pushes.push(...await notify(q, await supervisorIds(q, branchId), official
      ? {
        kind: "branch_official",
        title: `تقرير النظام هو الرسمي لفرع ${b.name}`,
        body: "لا حاجة بعد الآن لإرسال التقرير الشهري عبر واتساب. التقرير المعتمد في النظام هو الرسمي.",
        link: "#/", dedupeKey: `official:${branchId}:${now.toISOString()}`,
      }
      : {
        kind: "branch_official",
        title: `عاد فرع ${b.name} إلى مرحلة المقارنة`,
        body: "أرسل تقريرك الشهري القديم بجانب النظام حتى تعلن المديرة أن تقرير النظام هو الرسمي.",
        link: "#/", dedupeKey: `comparing:${branchId}:${now.toISOString()}`,
      }));
    return one<BranchDTO>(q, SELECT, [branchId]) as Promise<BranchDTO>;
  });
  deliverPushLater(db, pushes);
  return branch;
}
