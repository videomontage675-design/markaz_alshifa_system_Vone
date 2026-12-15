// طلب تعديل كشف مقفل (R20): المشرف يطلب ويحدد موضع الخطأ، والمديرة تسمح أو ترفض.
// السماح يفتح الكشف لرفعة واحدة، ثم يُقفل من جديد (R16).
import { EDIT_FIELD_LABELS, EDIT_FIELDS, message, weekLabel, type EditField, type EditRequestItem, type SubmissionDTO } from "@alshifa/domain";
import { one, type Db, type Queryable } from "../db/db";
import type { AuthUser } from "../auth/sessions";
import { badRequest, conflict, notFound, oneOf, requireRole } from "../http";
import { isMonthApproved } from "./monthly";
import { circleInScope } from "./organization";
import { lockCircle } from "./week-data";
import { deliverPushLater, managerIds, notify, supervisorIds, type Created } from "./notify";
import { loadSubmission } from "./weeks";

const fieldsText = (fields: readonly EditField[]) => fields.map((f) => EDIT_FIELD_LABELS[f]).join("، ");

export async function requestEdit(
  db: Db, user: AuthUser, circleId: number, weekStart: string, body: Record<string, unknown>,
): Promise<SubmissionDTO> {
  requireRole(user, "supervisor");
  if (!Array.isArray(body.fields) || !body.fields.length) throw badRequest(message("EDIT_FIELDS_REQUIRED"));
  const fields = [...new Set(body.fields.map((f) => oneOf(f, EDIT_FIELDS, "موضع الخطأ")))];
  const pushes: Created[] = [];
  const result = await db.tx(async (q) => {
    const circle = await circleInScope(q, user, circleId);
    await lockCircle(q, circle.id);
    const sub = await one<{ id: number; revision: number; locked: boolean }>(
      q, "select id, revision, locked_at is not null as locked from week_submissions where circle_id = $1 and week_start = $2",
      [circle.id, weekStart]);
    if (!sub) throw notFound("لم يُرفع هذا الأسبوع بعد.");
    if (!sub.locked) throw conflict(message("EDIT_ALREADY_OPEN"));
    // [مؤجل بقرار صاحب المشروع] تعديل أسبوع من شهر معتمد
    if (await isMonthApproved(q, circle.id, weekStart)) throw conflict(message("EDIT_MONTH_APPROVED"));
    if (await one(q, "select 1 from week_edit_requests where submission_id = $1 and status = 'pending'", [sub.id])) {
      throw conflict(message("EDIT_PENDING"));
    }
    const [r] = await q.query<{ id: number }>(
      "insert into week_edit_requests (submission_id, revision, fields, requested_by) values ($1, $2, $3, $4) returning id",
      [sub.id, sub.revision, fields, user.id]);
    await q.query(
      "insert into audit_log (user_id, action, entity, entity_id, details) values ($1, 'week_edit_request', 'week_submission', $2, $3)",
      [user.id, String(sub.id), JSON.stringify({ requestId: r!.id, fields })]);
    pushes.push(...await notify(q, await managerIds(q), {
      kind: "edit_requested",
      title: `طلب تعديل كشف ${circle.name}`,
      body: `فرع ${circle.branch_name}، ${weekLabel(weekStart)}. الخطأ في: ${fieldsText(fields)}.`,
      link: "#/",
      dedupeKey: `edit-req:${r!.id}`,
    }));
    return (await loadSubmission(q, circle.id, weekStart))!;
  });
  deliverPushLater(db, pushes);
  return result;
}

/** ما ينتظر قرار المديرة، الأقدم أولاً. */
export async function pendingEditRequests(q: Queryable, user: AuthUser): Promise<EditRequestItem[]> {
  requireRole(user, "manager");
  return q.query<EditRequestItem>(
    `select e.id, s.circle_id as "circleId", c.name as "circleName", b.name as "branchName", s.week_start as "weekStart",
            e.fields, u.display_name as "requestedBy", e.requested_at as "requestedAt"
       from week_edit_requests e join week_submissions s on s.id = e.submission_id
       join circles c on c.id = s.circle_id join branches b on b.id = c.branch_id join users u on u.id = e.requested_by
      where e.status = 'pending' order by e.id`);
}

export async function decideEdit(db: Db, user: AuthUser, id: number, body: Record<string, unknown>): Promise<void> {
  requireRole(user, "manager");
  if (typeof body.allow !== "boolean") throw badRequest("القرار غير واضح: اسمحي بالتعديل أو ارفضيه.");
  const allow = body.allow;
  const pushes: Created[] = [];
  await db.tx(async (q) => {
    const at = await one<{ circle_id: number; week_start: string; submission_id: number }>(
      q, `select s.circle_id, s.week_start, e.submission_id from week_edit_requests e
            join week_submissions s on s.id = e.submission_id where e.id = $1`, [id]);
    if (!at) throw notFound("الطلب غير موجود.");
    const circle = await circleInScope(q, user, at.circle_id);
    await lockCircle(q, circle.id);
    const done = await q.query<{ id: number }>(
      `update week_edit_requests set status = $2, decided_by = $3, decided_at = now()
        where id = $1 and status = 'pending' returning id`, [id, allow ? "allowed" : "denied", user.id]);
    if (!done.length) throw conflict(message("EDIT_DECIDED"));
    if (allow) {
      if (await isMonthApproved(q, circle.id, at.week_start)) throw conflict(message("EDIT_MONTH_APPROVED"));
      await q.query("update week_submissions set locked_at = null where id = $1", [at.submission_id]);
    }
    await q.query(
      "insert into audit_log (user_id, action, entity, entity_id, details) values ($1, $2, 'week_submission', $3, $4)",
      [user.id, allow ? "week_edit_allow" : "week_edit_deny", String(at.submission_id), JSON.stringify({ requestId: id })]);
    pushes.push(...await notify(q, await supervisorIds(q, circle.branch_id), allow ? {
      kind: "edit_allowed",
      title: `سُمح بتعديل كشف ${circle.name}`,
      body: `${weekLabel(at.week_start)}. عدّله ثم ارفعه من جديد.`,
      link: `#/week/${circle.id}/${at.week_start}`,
      dedupeKey: `edit-res:${id}`,
    } : {
      kind: "edit_denied",
      title: `لم توافق المديرة على تعديل كشف ${circle.name}`,
      body: `${weekLabel(at.week_start)}. الكشف باقٍ كما رفعته.`,
      link: `#/report/week/${circle.id}/${at.week_start}`,
      dedupeKey: `edit-res:${id}`,
    }));
  });
  deliverPushLater(db, pushes);
}
