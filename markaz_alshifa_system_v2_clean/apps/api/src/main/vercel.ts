// مدخل الخادم على Vercel (ADR-0015، تعديل 2026-12-05): دالة واحدة تستقبل كل الطلبات.
// لا ترحيلات هنا: تُطبَّق من جهاز المطوّر أو من GitHub Actions قبل النشر، لأن الدالة لا ترى ملفات SQL.
import type { IncomingMessage, ServerResponse } from "node:http";
import { getRequestListener } from "@hono/node-server";
import { createApp } from "./app";
import { waitUntil } from "@vercel/functions";
import { env, openDb, vapidFromEnv } from "./config";
import { runDetached } from "../shared/events";

type Listener = ReturnType<typeof getRequestListener>;
let listener: Promise<Listener> | undefined;

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  // على Vercel تتوقف الدالة بعد الرد: ما بعد النجاح (Web Push، البريد) يُطلب إكماله بـ waitUntil.
  // كان هذا داخل notify.ts؛ الآن المنصة في نقطة التجميع وحدها (ADR-0016).
  listener ??= openDb().then(({ db }) => getRequestListener(createApp(db, {
    allowedOrigins: env.allowedOrigins, vapid: vapidFromEnv(), appUrl: env.appUrl,
    background: (job) => waitUntil(new Promise<void>((done) => runDetached(() => job().finally(done)))),
  }).fetch));
  const l = await listener;
  return l(req, res);
}
