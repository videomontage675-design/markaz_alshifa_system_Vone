// مسارات الإشعارات: الصندوق، واشتراك الجهاز في Web Push، وتفضيل القنوات.
import { Hono } from "hono";
import type { AppContext, Env } from "../../../shared/context";
import { badRequest, int, json } from "../../../shared/http";
import { listNotifications, markRead } from "../infrastructure/inbox";
import { subscribePush, unsubscribePush, type WebPushChannel } from "../infrastructure/channels/web-push";
import type { NotificationChannel } from "../application/ports";
import type { NotifyUsers } from "../application/notifier";
import { announcementOptions, announcementReads, parseTarget, resolveRecipients, sendAnnouncement, sentAnnouncements } from "../application/announcements";
import { authorize } from "../../access/index";

export function notificationRoutes(ctx: AppContext, channels: { webPush: WebPushChannel; all: readonly NotificationChannel[]; notifyUsers: NotifyUsers }) {
  const r = new Hono<Env>();
  r.get("/notifications", async (c) => c.json({ items: await listNotifications(ctx.db, c.get("user").id) }));
  r.post("/notifications/read", async (c) => {
    const b = await json(c);
    await markRead(ctx.db, c.get("user").id, Array.isArray(b.ids) ? b.ids.map((x) => int(x, "الإشعار", 1)) : null);
    return c.json({ ok: true });
  });
  r.get("/push/key", (c) => c.json({ enabled: channels.webPush.enabled, publicKey: channels.webPush.publicKey }));
  r.post("/push/subscribe", async (c) => {
    await subscribePush(ctx.db, c.get("user").id, await json(c));
    return c.json({ ok: true });
  });
  r.post("/push/unsubscribe", async (c) => {
    await unsubscribePush(ctx.db, c.get("user").id, (await json(c)).endpoint);
    return c.json({ ok: true });
  });
  // القنوات المتاحة وتفضيل المستخدم: قناة جديدة تظهر هنا دون تعديل
  r.get("/notifications/channels", async (c) => {
    const prefs = await ctx.db.query<{ channel: string; enabled: boolean }>(
      "select channel, enabled from notification_channel_prefs where user_id = $1", [c.get("user").id]);
    return c.json({ channels: channels.all.filter((ch) => ch.enabled).map((ch) => ({
      id: ch.id, enabled: prefs.find((p) => p.channel === ch.id)?.enabled ?? ch.defaultOn,
    })) });
  });
  r.put("/notifications/channels/:id", async (c) => {
    const ch = channels.all.find((x) => x.id === c.req.param("id") && x.enabled);
    if (!ch) throw badRequest("قناة غير متاحة.");
    const enabled = (await json(c)).enabled;
    if (typeof enabled !== "boolean") throw badRequest("طلب غير صالح.");
    await ctx.db.query(
      `insert into notification_channel_prefs (user_id, channel, enabled) values ($1, $2, $3)
       on conflict (user_id, channel) do update set enabled = $3, updated_at = now()`, [c.get("user").id, ch.id, enabled]);
    return c.json({ ok: true });
  });

  // ─── الإشعارات اليدوية (17 ديسمبر 2026) ─────────────────────────
  r.get("/announcements/options", async (c) => c.json(await announcementOptions(ctx.db, c.get("user"))));
  /** عدد من سيصله الإشعار، قبل الإرسال */
  r.post("/announcements/preview", async (c) => {
    const user = c.get("user");
    authorize(user, "announcements.send");
    return c.json({ count: (await resolveRecipients(ctx.db, user, parseTarget((await json(c)).target))).length });
  });
  r.post("/announcements", async (c) => c.json({ announcement: await sendAnnouncement(
    { db: ctx.db, notifyUsers: channels.notifyUsers, background: ctx.background }, c.get("user"), await json(c)) }));
  r.get("/announcements/sent", async (c) => c.json({ items: await sentAnnouncements(ctx.db, c.get("user")) }));
  r.get("/announcements/:id", async (c) => c.json(await announcementReads(ctx.db, c.get("user"), int(c.req.param("id"), "الإشعار", 1))));
  return r;
}
