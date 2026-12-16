// قناة Web Push (ADR-0007): كانت مدمجة في notify.ts، تقرأ متغيرات البيئة وتستورد مكتبة المنصة (@vercel/functions).
// الآن محوّل لمنفذ NotificationChannel: الإعداد يُمرَّر من نقطة التجميع، والإرسال في الخلفية من مشغّل ما بعد الرد.
import * as webpush from "web-push";
import { badRequest } from "../../../../shared/http";
import type { Queryable } from "../../../../shared/db/db";
import type { DeliveryOutcome, NotificationChannel, OutgoingNotification } from "../../application/ports";

export interface VapidConfig { publicKey: string; privateKey: string; subject: string }

export class WebPushChannel implements NotificationChannel {
  readonly id = "web_push";
  readonly defaultOn = true;
  private configured = false;

  constructor(private readonly vapid: VapidConfig | null) {}

  get enabled(): boolean { return this.vapid !== null; }
  get publicKey(): string | null { return this.vapid?.publicKey ?? null; }

  async deliver(q: Queryable, batch: OutgoingNotification[]): Promise<DeliveryOutcome[]> {
    if (!this.vapid) return batch.map((n) => ({ notificationId: n.id, status: "skipped" as const }));
    if (!this.configured) {
      webpush.setVapidDetails(this.vapid.subject, this.vapid.publicKey, this.vapid.privateKey);
      this.configured = true;
    }
    const subs = await q.query<{ id: number; user_id: number; endpoint: string; p256dh: string; auth: string }>(
      "select id, user_id, endpoint, p256dh, auth from push_subscriptions where user_id = any($1::int[])",
      [[...new Set(batch.map((n) => n.userId))]]);
    return Promise.all(batch.map(async (n): Promise<DeliveryOutcome> => {
      const mine = subs.filter((s) => s.user_id === n.userId);
      if (!mine.length) return { notificationId: n.id, status: "skipped" };
      const errors: string[] = [];
      for (const s of mine) {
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
          else errors.push((e as Error).message);
        }
      }
      return errors.length ? { notificationId: n.id, status: "failed", error: errors.join("; ") } : { notificationId: n.id, status: "sent" };
    }));
  }
}

// ─── اشتراك الجهاز ──────────────────────────────────────────────
export async function subscribePush(q: Queryable, userId: number, b: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }) {
  if (typeof b.endpoint !== "string" || !/^https:\/\//.test(b.endpoint) || b.endpoint.length > 1000 ||
      typeof b.keys?.p256dh !== "string" || typeof b.keys?.auth !== "string") throw badRequest("اشتراك غير صالح.");
  await q.query(
    `insert into push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, $2, $3, $4)
     on conflict (endpoint) do update set user_id = $1, p256dh = $3, auth = $4`,
    [userId, b.endpoint, b.keys.p256dh, b.keys.auth]);
}

export const unsubscribePush = (q: Queryable, userId: number, endpoint: unknown) =>
  q.query("delete from push_subscriptions where user_id = $1 and endpoint = $2", [userId, endpoint]);
