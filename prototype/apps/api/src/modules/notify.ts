// الإشعارات (ADR-0007، ق-07، ق-09): صندوق داخلي دائماً، وWeb Push إن ضُبطت مفاتيح VAPID.
// الإشعار يُكتب داخل معاملة الحدث نفسه، والإرسال إلى الجوالات بعد نجاحها فقط.
import * as webpush from "web-push";
import type { NotificationKind } from "@alshifa/domain";
import type { Queryable } from "../db/db";

export interface NewNotification {
  kind: NotificationKind;
  title: string;
  body: string;
  link?: string;
  /** يمنع تكرار الإشعار نفسه للمستخدم نفسه */
  dedupeKey?: string;
}

export interface Created { id: number; userId: number; title: string; body: string; link: string | null }

export async function notify(q: Queryable, userIds: number[], n: NewNotification): Promise<Created[]> {
  if (!userIds.length) return [];
  return q.query<Created>(
    `insert into notifications (user_id, kind, title, body, link, dedupe_key)
     select u, $2, $3, $4, $5, $6 from unnest($1::int[]) as u
     on conflict (user_id, dedupe_key) do nothing
     returning id, user_id as "userId", title, body, link`,
    [[...new Set(userIds)], n.kind, n.title, n.body, n.link ?? null, n.dedupeKey ?? null],
  );
}

/** المديرة (ومن في دورها). */
export async function managerIds(q: Queryable): Promise<number[]> {
  return (await q.query<{ id: number }>("select id from users where role = 'manager' and is_active")).map((r) => r.id);
}

/** مشرفو فرع. */
export async function supervisorIds(q: Queryable, branchId: number): Promise<number[]> {
  return (await q.query<{ id: number }>(
    `select u.id from users u join supervisor_branches sb on sb.user_id = u.id
      where sb.branch_id = $1 and u.is_active`, [branchId],
  )).map((r) => r.id);
}

// ─── Web Push ────────────────────────────────────────────────
// تُقرأ عند الحاجة لا عند التحميل: ملف .env يُحمَّل في config بعد استيراد الوحدات.
let configured = false;
export const pushEnabled = () => Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
export const vapidPublicKey = () => (pushEnabled() ? process.env.VAPID_PUBLIC_KEY! : null);
function ensureVapid() {
  if (configured) return;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT ?? "mailto:admin@example.invalid",
    process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!,
  );
  configured = true;
}

/** يُستدعى بعد نجاح المعاملة. الفشل لا يؤثر في الحدث: الإشعار محفوظ في الصندوق. */
export async function deliverPush(q: Queryable, created: Created[]): Promise<void> {
  if (!pushEnabled() || !created.length) return;
  ensureVapid();
  const subs = await q.query<{ id: number; user_id: number; endpoint: string; p256dh: string; auth: string }>(
    "select id, user_id, endpoint, p256dh, auth from push_subscriptions where user_id = any($1::int[])",
    [[...new Set(created.map((c) => c.userId))]],
  );
  await Promise.all(created.flatMap((n) => subs.filter((s) => s.user_id === n.userId).map(async (s) => {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ title: n.title, body: n.body, link: n.link }),
        { TTL: 7 * 24 * 3600 },
      );
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      // اشتراك انتهى (الجوال ألغى الإذن أو مُسح المتصفح)
      if (status === 404 || status === 410) await q.query("delete from push_subscriptions where id = $1", [s.id]);
    }
  })));
}

/** يُرسل في الخلفية دون أن ينتظره الطلب. */
export function deliverPushLater(q: Queryable, created: Created[]): void {
  if (!pushEnabled() || !created.length) return;
  const job = deliverPush(q, created).catch((e) => console.error("push:", (e as Error).message));
  // على Vercel تتوقف الدالة بعد الرد، فنطلب منها إكمال الإرسال أولاً.
  if (process.env.VERCEL) void import("@vercel/functions").then((m) => m.waitUntil(job)).catch(() => undefined);
}
