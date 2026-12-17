// المُبلِّغ: يحوّل «جمهوراً» (من يملك إذناً، في فرع) إلى مستلمين، ويكتب الصندوق داخل المعاملة،
// ويسجّل تسليماً «ينتظر» لكل قناة مفعّلة، ثم يسلّم بعد نجاح المعاملة. لا يعرف شيئاً عن الأسابيع ولا الأشهر.
import type { Permission } from "@alshifa/domain";
import type { Db, Queryable } from "../../../shared/db/db";
import type { HandlerResult } from "../../../shared/events";
import { holders } from "../../access/index";
import { insertInbox, type NewNotification } from "../infrastructure/inbox";
import type { DeliveryOutcome, NotificationChannel, OutgoingNotification } from "./ports";

/** من يُبلَّغ: أصحاب إذن، وفي نطاقهم فرع إن حُدد. دور جديد يملك الإذن يصله الإشعار دون تعديل هنا. */
export interface Audience {
  permission: Permission;
  branchId?: number;
}

export type Notify = (q: Queryable, audiences: Audience[], message: NewNotification) => Promise<HandlerResult>;
/** إلى أشخاص بأعينهم (الإشعار اليدوي): المستلمون حُسبوا وقُيّدوا بنطاق المرسِل قبل الوصول هنا */
export type NotifyUsers = (q: Queryable, userIds: number[], message: NewNotification) => Promise<HandlerResult>;

export function createNotifier(db: Db, channels: readonly NotificationChannel[]): { notify: Notify; notifyUsers: NotifyUsers } {
  const active = channels.filter((c) => c.enabled);
  const notifyUsers: NotifyUsers = async (q, userIds, message) => {
    const created = await insertInbox(q, [...new Set(userIds)], message);
    if (!created.length || !active.length) return { notified: created.length };
    const plan = await planDeliveries(q, created, active);
    return { notified: created.length, after: () => deliver(db, plan) };
  };
  const notify: Notify = async (q, audiences, message) => {
    const ids: number[] = [];
    for (const a of audiences) ids.push(...await holders(q, a.permission, a.branchId));
    return notifyUsers(q, ids, message);
  };
  return { notify, notifyUsers };
}

type Plan = { channel: NotificationChannel; batch: OutgoingNotification[] }[];

/** لكل قناة: من لم يُطفئها (أو من لم يحدد وهي تعمل افتراضياً). ويُسجَّل لكل واحد تسليم «ينتظر». */
async function planDeliveries(q: Queryable, created: OutgoingNotification[], channels: NotificationChannel[]): Promise<Plan> {
  const prefs = await q.query<{ user_id: number; channel: string; enabled: boolean }>(
    "select user_id, channel, enabled from notification_channel_prefs where user_id = any($1::int[])",
    [[...new Set(created.map((n) => n.userId))]]);
  const plan: Plan = [];
  for (const channel of channels) {
    const wants = (userId: number) => prefs.find((p) => p.user_id === userId && p.channel === channel.id)?.enabled ?? channel.defaultOn;
    const batch = created.filter((n) => wants(n.userId));
    if (!batch.length) continue;
    await q.query(
      `insert into notification_deliveries (notification_id, channel) select unnest($1::bigint[]), $2 on conflict do nothing`,
      [batch.map((n) => n.id), channel.id]);
    plan.push({ channel, batch });
  }
  return plan;
}

/** بعد نجاح المعاملة: كل قناة وحدها، ففشل إحداها لا يمنع الأخرى. والنتيجة تُحفظ لإعادة المحاولة لاحقاً. */
async function deliver(db: Db, plan: Plan): Promise<void> {
  await Promise.all(plan.map(async ({ channel, batch }) => {
    let outcomes: DeliveryOutcome[];
    try {
      outcomes = await channel.deliver(db, batch);
    } catch (e) {
      outcomes = batch.map((n) => ({ notificationId: n.id, status: "failed" as const, error: (e as Error).message }));
    }
    for (const o of outcomes) {
      await db.query(
        `update notification_deliveries set status = $3, attempts = attempts + 1, last_error = $4, updated_at = now()
          where notification_id = $1 and channel = $2`,
        [o.notificationId, channel.id, o.status, o.error?.slice(0, 500) ?? null]);
    }
  }));
}
