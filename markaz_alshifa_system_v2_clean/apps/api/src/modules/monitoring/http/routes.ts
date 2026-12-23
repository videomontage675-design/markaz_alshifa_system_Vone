// مسارات المراقبة: لمسؤول النظام وحده (ops.view)، قراءة فقط.
import { Hono } from "hono";
import type { AppContext, Env } from "../../../shared/context";
import { badRequest, int } from "../../../shared/http";
import { auditLog, opsEvents, opsSummary } from "../application/overview";
import type { OpsKind } from "../application/record";

const kindOf = (v: string | undefined): OpsKind | undefined => {
  if (v === undefined || v === "") return undefined;
  if (v === "error" || v === "rejected") return v;
  throw badRequest("نوع الحدث غير معروف.");
};
const before = (v: string | undefined) => (v ? int(v, "المعرّف", 1) : undefined);

export function monitoringRoutes(ctx: AppContext) {
  const r = new Hono<Env>();
  r.get("/admin/ops", async (c) => {
    const user = c.get("user");
    const summary = await opsSummary(ctx.db, user);
    const events = await opsEvents(ctx.db, user, { kind: kindOf(c.req.query("kind")), before: before(c.req.query("before")) });
    return c.json({ summary, events });
  });
  r.get("/admin/audit", async (c) => {
    const action = c.req.query("action");
    if (action !== undefined && !/^[a-z_]{1,40}$/.test(action)) throw badRequest("العملية غير معروفة.");
    return c.json({ items: await auditLog(ctx.db, c.get("user"), { action: action || undefined, before: before(c.req.query("before")) }) });
  });
  return r;
}
