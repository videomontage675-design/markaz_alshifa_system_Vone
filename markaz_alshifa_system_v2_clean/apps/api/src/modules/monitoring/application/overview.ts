// ما يراه مسؤول النظام (إذن ops.view): ملخص آخر 24 ساعة، وأحداث التشغيل، وسجل التدقيق.
// قراءة فقط. تقرأ audit_log وnotification_deliveries وusers ولا تكتب فيها.
import type { AuditDTO, OpsEventDTO, OpsKind, OpsSummary, SessionUser } from "@alshifa/domain";
import type { Queryable } from "../../../shared/db/db";
import { authorize } from "../../access/index";
import { LOGIN_LOCK } from "../../identity/index";

export const PAGE = 50;

export async function opsSummary(q: Queryable, user: SessionUser): Promise<OpsSummary> {
  authorize(user, "ops.view");
  const [counts] = await q.query<{ errors: number; rejected: number; last_error: Date | null }>(
    `select count(*) filter (where kind = 'error' and at > now() - interval '1 day')::int as errors,
            count(*) filter (where kind = 'rejected' and at > now() - interval '1 day')::int as rejected,
            max(at) filter (where kind = 'error') as last_error
       from ops_events`,
  );
  const [logins] = await q.query<{ n: number }>(
    "select count(*)::int as n from audit_log where action = 'login_failed' and at > now() - interval '1 day'",
  );
  const [push] = await q.query<{ n: number }>(
    "select count(*)::int as n from notification_deliveries where status = 'failed' and updated_at > now() - interval '1 day'",
  );
  const locked = await q.query<{ username: string }>(
    `select entity_id as username from audit_log
      where action = 'login_failed' and entity = 'login' and at > now() - make_interval(mins => $1::int)
      group by entity_id having count(*) >= $2::int
      order by max(at) desc`,
    [LOGIN_LOCK.lockMin, LOGIN_LOCK.failures],
  );
  return {
    errors: counts?.errors ?? 0,
    rejected: counts?.rejected ?? 0,
    failedLogins: logins?.n ?? 0,
    pushFailed: push?.n ?? 0,
    lockedUsernames: locked.map((r) => r.username),
    lastErrorAt: counts?.last_error ? new Date(counts.last_error).toISOString() : null,
  };
}

/** الأحدث أولاً، صفحة بعد صفحة (before: آخر معرّف في الصفحة السابقة). */
export async function opsEvents(q: Queryable, user: SessionUser, f: { kind?: OpsKind; before?: number }): Promise<OpsEventDTO[]> {
  authorize(user, "ops.view");
  const rows = await q.query<{
    id: string; at: Date; kind: OpsKind; user_name: string | null; method: string; path: string;
    status: number; code: string; message: string | null; context: unknown;
  }>(
    `select e.id, e.at, e.kind, u.display_name as user_name, e.method, e.path, e.status, e.code, e.message, e.context
       from ops_events e left join users u on u.id = e.user_id
      where ($1::text is null or e.kind = $1) and ($2::bigint is null or e.id < $2)
      order by e.id desc limit $3`,
    [f.kind ?? null, f.before ?? null, PAGE],
  );
  return rows.map((r) => ({
    id: Number(r.id), at: new Date(r.at).toISOString(), kind: r.kind, userName: r.user_name,
    method: r.method, path: r.path, status: r.status, code: r.code, message: r.message, context: r.context as OpsEventDTO["context"],
  }));
}

/** سجل التدقيق: الأحدث أولاً. action: عملية بعينها (مثل week_submit أو login_failed). */
export async function auditLog(q: Queryable, user: SessionUser, f: { action?: string; before?: number }): Promise<AuditDTO[]> {
  authorize(user, "ops.view");
  const rows = await q.query<{
    id: string; at: Date; user_name: string | null; action: string; entity: string; entity_id: string | null; details: unknown;
  }>(
    `select a.id, a.at, u.display_name as user_name, a.action, a.entity, a.entity_id, a.details
       from audit_log a left join users u on u.id = a.user_id
      where ($1::text is null or a.action = $1) and ($2::bigint is null or a.id < $2)
      order by a.id desc limit $3`,
    [f.action ?? null, f.before ?? null, PAGE],
  );
  return rows.map((r) => ({
    id: Number(r.id), at: new Date(r.at).toISOString(), userName: r.user_name, action: r.action,
    entity: r.entity, entityId: r.entity_id, details: r.details,
  }));
}
