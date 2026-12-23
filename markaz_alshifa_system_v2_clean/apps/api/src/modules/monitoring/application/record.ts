// تسجيل أحداث التشغيل (HLD/07 §13): عطل في الخادم، أو طلب كتابة رفضه الخادم.
// يُستدعى من معالج الأخطاء في نقطة التجميع. لا يرمي أبداً: فشل التسجيل لا يغيّر رد المستخدم.
import type { OpsKind } from "@alshifa/domain";
import type { Queryable } from "../../../shared/db/db";

export type { OpsKind };

export interface OpsEvent {
  kind: OpsKind;
  userId: number | null;
  method: string;
  path: string;
  status: number;
  code: string;
  message?: string | null;
  context?: OpsContext | null;
}

/** السياق المسموح وحده: لا أسماء ولا هواتف ولا محتوى الكشف. */
export interface OpsContext {
  circleId?: number;
  weekStart?: string;
  date?: string;
  reason?: string;
  issues?: number;
}

/** مدة الاحتفاظ. الحذف مع كل إضافة، بالفهرس على الوقت، فلا يحتاج مؤقتاً. */
export const OPS_RETENTION_DAYS = 90;

const clip = (s: string | null | undefined, n: number) => (s ? s.slice(0, n) : null);

export async function recordOpsEvent(q: Queryable, e: OpsEvent): Promise<void> {
  try {
    await q.query(
      `with old as (delete from ops_events where at < now() - make_interval(days => $9::int))
       insert into ops_events (kind, user_id, method, path, status, code, message, context)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [e.kind, e.userId, e.method, clip(e.path, 200), e.status, e.code, clip(e.message, 500),
        e.context && Object.keys(e.context).length ? JSON.stringify(e.context) : null, OPS_RETENTION_DAYS],
    );
  } catch (err) {
    console.error("ops-event:", (err as Error).message);
  }
}

/** يستخرج من جسم الطلب الحقول المسموحة وحدها (المعرّفات والتواريخ)، ويتجاهل غيرها. */
export function pickContext(body: unknown, extra: { reason?: unknown; issues?: number }): OpsContext {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const day = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  const out: OpsContext = {
    circleId: Number.isInteger(b.circleId) ? (b.circleId as number) : undefined,
    weekStart: day(b.weekStart),
    date: day(b.date),
    reason: typeof extra.reason === "string" ? extra.reason.slice(0, 40) : undefined,
    issues: extra.issues || undefined,
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as OpsContext;
}
