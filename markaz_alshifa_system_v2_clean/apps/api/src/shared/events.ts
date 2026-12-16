// أحداث المجال داخل العملية (ADR-0017، مقترح): الوحدة تعلن ما حدث، ولا تعرف من يهتم به ولا كيف يُبلَّغ.
//
// ليس ناقل رسائل: لا طابور ولا خادم آخر. التوزيع متزامن داخل المعاملة نفسها، فيُكتب الإشعار مع الحدث أو لا يُكتب أحدهما
// (ADR-0007). وما يحتاج شبكة (Web Push، البريد) يُجمع «بعد النجاح» ويُنفَّذ بعد إتمام المعاملة فقط.
import type { Db, Queryable } from "./db/db";
import type { DomainEvent } from "../contracts/events";

/** عمل يُنفَّذ بعد نجاح المعاملة (إرسال عبر الشبكة). فشله لا يمسّ الحدث. */
export type AfterCommit = () => Promise<void>;

export interface HandlerResult {
  /** عدد من سُجّل لهم إشعار جديد (0: لا أحد، أو أُرسل من قبل) */
  notified: number;
  after?: AfterCommit;
}

type Handler<E extends DomainEvent> = (q: Queryable, event: E) => Promise<HandlerResult | void>;
type Of<T extends DomainEvent["type"]> = Extract<DomainEvent, { type: T }>;

export class EventBus {
  private readonly handlers = new Map<string, Handler<DomainEvent>[]>();

  on<T extends DomainEvent["type"]>(type: T, handler: Handler<Of<T>>): void {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), handler as Handler<DomainEvent>]);
  }

  /** يوزّع الحدث داخل المعاملة q. يعيد عدد المُبلَّغين، ويضيف أعمال ما بعد النجاح إلى after. */
  async dispatch(q: Queryable, event: DomainEvent, after: AfterCommit[]): Promise<{ notified: number }> {
    let notified = 0;
    for (const h of this.handlers.get(event.type) ?? []) {
      const r = await h(q, event);
      if (!r) continue;
      notified += r.notified;
      if (r.after) after.push(r.after);
    }
    return { notified };
  }
}

/** يشغّل عملاً بعد الرد دون أن ينتظره الطلب. على Vercel يُربط بـ waitUntil في main/vercel.ts (ADR-0016: المنصة في نقطة التجميع). */
export type BackgroundRunner = (job: AfterCommit) => void;

export const runDetached: BackgroundRunner = (job) => {
  void job().catch((e) => console.error("after-commit:", (e as Error).message));
};

export type Publish = (event: DomainEvent) => Promise<{ notified: number }>;

/**
 * معاملة واحدة مع أحداثها: ما يُعلن داخلها يُوزَّع فيها، وما بعد النجاح يُشغَّل بعد إتمامها فقط.
 * يحل محل النمط المكرر في ست وحدات: `const pushes = []; ... pushes.push(...notify()); ... deliverPushLater(db, pushes)`.
 */
export async function transaction<T>(
  ctx: { db: Db; events: EventBus; background: BackgroundRunner },
  fn: (q: Queryable, publish: Publish) => Promise<T>,
): Promise<T> {
  const after: AfterCommit[] = [];
  const result = await ctx.db.tx((q) => fn(q, (e) => ctx.events.dispatch(q, e, after)));
  for (const job of after) ctx.background(job);
  return result;
}
