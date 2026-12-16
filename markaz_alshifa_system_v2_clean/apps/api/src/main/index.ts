import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { env, openDb, vapidFromEnv } from "./config";
import { migrate } from "../shared/db/migrate";

const { db, kind } = await openDb();
const applied = await migrate(db);
if (applied.length) console.log(`ترحيلات طُبّقت: ${applied.join("، ")}`);

const app = createApp(db, { allowedOrigins: env.allowedOrigins, vapid: vapidFromEnv(), appUrl: env.appUrl });
serve({ fetch: app.fetch, port: env.port }, (info) => {
  console.log(`الخادم يعمل على المنفذ ${info.port} · قاعدة البيانات: ${kind}`);
});
