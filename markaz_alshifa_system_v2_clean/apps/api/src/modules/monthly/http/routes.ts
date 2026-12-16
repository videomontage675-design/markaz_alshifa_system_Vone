// مسارات التقرير الشهري (ق-11، R21).
import { Hono } from "hono";
import type { AppContext, Env } from "../../../shared/context";
import { badRequest, int, json, monthStr } from "../../../shared/http";
import { approveMonthly, approveSound, getMonthly, listMonthly, returnMonthly, waitingMonths } from "../application/monthly";

export function monthlyRoutes(ctx: AppContext) {
  const r = new Hono<Env>();
  const circle = (v: string) => int(v, "المعرّف", 1);
  r.get("/monthly/waiting", async (c) => c.json({ months: await waitingMonths(ctx.db, c.get("user"), ctx.now()) }));
  r.post("/monthly/approve-sound", async (c) => {
    const b = await json(c);
    const ids = Array.isArray(b.circleIds) ? b.circleIds.map((x) => int(x, "الحلقة", 1)) : [];
    if (!ids.length || ids.length > 20) throw badRequest("اختر التقارير التي تُعتمد.");
    return c.json(await approveSound(ctx, c.get("user"), monthStr(b.month), ids, ctx.now()));
  });
  r.get("/monthly", async (c) => c.json({ items: await listMonthly(ctx.db, c.get("user"), monthStr(c.req.query("month"))) }));
  r.get("/monthly/:circleId/:month", async (c) =>
    c.json(await getMonthly(ctx.db, c.get("user"), circle(c.req.param("circleId")), monthStr(c.req.param("month")), ctx.now())));
  r.post("/monthly/:circleId/:month/approve", async (c) =>
    c.json(await approveMonthly(ctx, c.get("user"), circle(c.req.param("circleId")), monthStr(c.req.param("month")), ctx.now())));
  r.post("/monthly/:circleId/:month/return", async (c) =>
    c.json(await returnMonthly(ctx, c.get("user"), circle(c.req.param("circleId")), monthStr(c.req.param("month")), (await json(c)).note, ctx.now())));
  return r;
}
