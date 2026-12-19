import { Hono } from "hono";
import type { AppContext, Env } from "../../../shared/context";
import { int, json } from "../../../shared/http";
import { authorize } from "../../access/index";
import { dayRecords, listRecitationTypes, parseDate, saveAttendance, saveRecitation, saveRecitationTypes } from "../application/daily";

export function dailyRoutes(ctx: AppContext) {
  const r = new Hono<Env>();
  const id = (value: string) => int(value, "المعرّف", 1);

  r.get("/daily/recitation-types", async (c) => {
    authorize(c.get("user"), "week.submit");
    return c.json({ items: await listRecitationTypes(ctx.db) });
  });
  r.get("/admin/daily/recitation-types", async (c) => {
    authorize(c.get("user"), "admin.settings");
    return c.json({ items: await listRecitationTypes(ctx.db, true) });
  });
  r.put("/admin/daily/recitation-types", async (c) => {
    await saveRecitationTypes(ctx, c.get("user"), (await json(c)).items);
    return c.json({ ok: true });
  });
  r.get("/daily/:circleId/:date", async (c) => {
    authorize(c.get("user"), "week.submit");
    const date = parseDate(c.req.param("date"), ctx.now());
    return c.json(await dayRecords(ctx.db, c.get("user"), id(c.req.param("circleId")), date));
  });
  r.put("/daily/attendance", async (c) => c.json(await saveAttendance(ctx, c.get("user"), await json(c))));
  r.put("/daily/recitations", async (c) => c.json(await saveRecitation(ctx, c.get("user"), await json(c))));
  return r;
}
