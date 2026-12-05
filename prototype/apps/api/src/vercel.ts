// مدخل الخادم على Vercel (ADR-0015، تعديل 2026-12-05): دالة واحدة تستقبل كل الطلبات.
// لا ترحيلات هنا: تُطبَّق من جهاز المطوّر أو من GitHub Actions قبل النشر، لأن الدالة لا ترى ملفات SQL.
import type { IncomingMessage, ServerResponse } from "node:http";
import { getRequestListener } from "@hono/node-server";
import { createApp } from "./app";
import { env, openDb } from "./config";

type Listener = ReturnType<typeof getRequestListener>;
let listener: Promise<Listener> | undefined;

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  listener ??= openDb().then(({ db }) => getRequestListener(createApp(db, { allowedOrigins: env.allowedOrigins }).fetch));
  const l = await listener;
  return l(req, res);
}
