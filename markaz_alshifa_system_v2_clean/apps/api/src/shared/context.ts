// ما تحتاجه كل حالة استخدام من البيئة: القاعدة، والزمن، والأحداث، ومشغّل ما بعد الرد.
// يُبنى مرة واحدة في نقطة التجميع (main/app.ts)، فلا تقرأ وحدة متغيرات البيئة ولا تستورد مكتبة منصة.
import type { Hono } from "hono";
import type { Db } from "./db/db";
import type { BackgroundRunner, EventBus } from "./events";
import type { SessionUser } from "@alshifa/domain";

export interface AppContext {
  db: Db;
  now: () => Date;
  events: EventBus;
  background: BackgroundRunner;
}

/** متغيرات الطلب بعد التحقق من الجلسة */
export type Env = { Variables: { user: SessionUser; token: string } };
export type Router = Hono<Env>;
