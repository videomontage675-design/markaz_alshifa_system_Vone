// نقطة التجميع (Composition Root، ADR-0001 وADR-0016): وحدة نشر واحدة. هنا وحدها تُختار التطبيقات الفعلية للمنافذ
// (قنوات الإشعار، مشغّل ما بعد الرد)، وتُربط الأحداث بمشتركيها، وتُركَّب مسارات كل وحدة.
// كان هذا الملف 290 سطراً يحوي كل المسارات وفحوص الأدوار؛ الآن لا قرار أعمال فيه.
import { Hono } from "hono";
import { cors } from "hono/cors";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import type { Db } from "../shared/db/db";
import type { AppContext, Env } from "../shared/context";
import { EventBus, runDetached, type BackgroundRunner } from "../shared/events";
import { ApiError, MAX_UPLOAD_BYTES, tooLarge } from "../shared/http";
import { accessRoutes } from "../modules/access/index";
import { authenticate, identityRoutes, publicIdentityRoutes } from "../modules/identity/index";
import { organizationRoutes, publicOrganizationRoutes } from "../modules/organization/index";
import { studentRoutes } from "../modules/students/index";
import { dailyRoutes } from "../modules/daily/index";
import { weeklyRoutes } from "../modules/weekly/index";
import { monthlyRoutes } from "../modules/monthly/index";
import { insightsRoutes } from "../modules/insights/index";
import {
  EmailChannel, WebPushChannel, createNotifier, notificationRoutes, subscribeNotifications,
  type MailTransport, type NotificationChannel, type VapidConfig,
} from "../modules/notifications/index";

export interface AppConfig {
  /** أصول الواجهة المسموح لها (GitHub Pages، والتطوير المحلي). */
  allowedOrigins: string[];
  /** للاختبارات: «الآن» ثابت */
  now?: () => Date;
  /** مفاتيح Web Push. null أو غيابها: القناة معطلة والصندوق وحده (ADR-0007). */
  vapid?: VapidConfig | null;
  /** ناقل البريد. null أو غيابه: قناة البريد معطلة (قرار مفتوح). */
  mail?: MailTransport | null;
  /** عنوان الواجهة، لروابط البريد */
  appUrl?: string;
  /** على Vercel: waitUntil (main/vercel.ts). وفي الاختبارات: ما يجمع الأعمال لفحصها. */
  background?: BackgroundRunner;
  /** قنوات إضافية (للاختبارات، أو لقناة جديدة قبل أن تُضاف هنا) */
  extraChannels?: NotificationChannel[];
}

export function createApp(db: Db, config: AppConfig) {
  const ctx: AppContext = {
    db,
    now: config.now ?? (() => new Date()),
    events: new EventBus(),
    background: config.background ?? runDetached,
  };

  // ─── الإشعارات: القنوات والاشتراك في الأحداث (سيناريو 1) ─────────
  // قناة جديدة = محوّل يطبّق NotificationChannel + سطر في هذه القائمة. لا تُفتح وحدة أعمال.
  const webPush = new WebPushChannel(config.vapid ?? null);
  const channels: NotificationChannel[] = [
    webPush,
    new EmailChannel(config.mail ?? null, config.appUrl ?? ""),
    ...(config.extraChannels ?? []),
  ];
  const notifier = createNotifier(db, channels);
  subscribeNotifications(ctx.events, notifier.notify);

  // ─── HTTP ───────────────────────────────────────────────────────
  const app = new Hono<Env>();
  app.use("*", cors({
    origin: (origin) => (config.allowedOrigins.includes(origin) ? origin : null),
    allowHeaders: ["Authorization", "Content-Type"],
    allowMethods: ["GET", "POST", "PUT", "PATCH", "OPTIONS"],
    exposeHeaders: ["Content-Disposition"],
    maxAge: 600,
  }));
  // لا جسم طلب أكبر من حد الملفات (يحمي الخادم من الطلبات الضخمة)
  app.use("*", bodyLimit({ maxSize: MAX_UPLOAD_BYTES + 64 * 1024, onError: () => { throw tooLarge(); } }));

  app.onError((err, c) => {
    if (err instanceof ApiError) {
      return c.json({ error: { code: err.code, message: err.message, details: err.details, ...err.extra } }, err.status);
    }
    if (err instanceof HTTPException) {
      return c.json({ error: { code: "BAD_REQUEST", message: "طلب غير صالح." } }, err.status);
    }
    console.error(err);
    return c.json({ error: { code: "INTERNAL", message: "حدث خطأ في الخادم. أعد المحاولة بعد قليل." } }, 500);
  });

  app.get("/health", async (c) => {
    await db.query("select 1");
    return c.json({ ok: true });
  });
  app.route("/", publicIdentityRoutes(ctx));
  app.route("/", publicOrganizationRoutes(ctx));

  // كل ما بعد هذا يتطلب جلسة
  const a = new Hono<Env>();
  a.use("*", authenticate(ctx));
  for (const routes of [
    identityRoutes(ctx), accessRoutes(ctx), organizationRoutes(ctx), studentRoutes(ctx), dailyRoutes(ctx),
    weeklyRoutes(ctx), monthlyRoutes(ctx), insightsRoutes(ctx), notificationRoutes(ctx, { webPush, all: channels, notifyUsers: notifier.notifyUsers }),
  ]) a.route("/", routes);
  app.route("/", a);
  return app;
}
