// مسارات الأسبوع (ق-03..ق-07، ق-13، R20). كانت في app.ts مع كل المسارات الأخرى.
import { Hono } from "hono";
import { randomUUID } from "node:crypto";
import type { AppContext, Env } from "../../../shared/context";
import { file, int, isoDate, json, upload } from "../../../shared/http";
import { authorize } from "../../access/index";
import { parseCommand, submitWeek, weekSheet } from "../application/submit-week";
import { decideEdit, pendingEditRequests, requestEdit } from "../application/edit-requests";
import { parseWeekFile, weekTemplate } from "../infrastructure/excel-week";

export function weeklyRoutes(ctx: AppContext) {
  const r = new Hono<Env>();
  const id = (v: string) => int(v, "المعرّف", 1);
  const week = (v: string) => isoDate(v, "الأسبوع");

  r.put("/weeks", async (c) => c.json(await submitWeek(ctx, c.get("user"), parseCommand(await json(c)), { source: "app", now: ctx.now() })));

  r.get("/weeks/:circleId/:weekStart", async (c) =>
    c.json(await weekSheet(ctx.db, c.get("user"), id(c.req.param("circleId")), week(c.req.param("weekStart")))));

  r.get("/weeks/:circleId/:weekStart/template.xlsx", async (c) => {
    const t = await weekTemplate(ctx.db, c.get("user"), id(c.req.param("circleId")), week(c.req.param("weekStart")));
    return file(t.buffer, t.filename);
  });

  /** رفع القالب (ق-04): يُفحص ويُعاد ملخصه دون حفظ. ولا يُرفع ويُقفل إلا بـ final=1، بعد أن يؤكد المشرف الملخص. */
  r.post("/weeks/:circleId/:weekStart/import", async (c) => {
    const user = c.get("user");
    authorize(user, "week.submit");
    const cid = id(c.req.param("circleId"));
    const w = week(c.req.param("weekStart"));
    const { data, fields } = await upload(c);
    const confirmed = new Set((fields.confirm ?? "").split(",").filter(Boolean).map(Number));
    const parsed = await parseWeekFile(ctx.db, user, cid, w, data, confirmed, ctx.now());
    if (fields.final !== "1") return c.json(parsed.preview);
    const key = /^[0-9a-f-]{36}$/i.test(fields.idempotencyKey ?? "") ? fields.idempotencyKey! : randomUUID();
    return c.json(await submitWeek(ctx, user, { ...parsed.command, idempotencyKey: key }, { source: "excel", now: ctx.now() }));
  });

  // ─── طلب تعديل كشف مقفل (R20) ─────────────────────────────
  r.post("/weeks/:circleId/:weekStart/edit-request", async (c) => c.json({
    submission: await requestEdit(ctx, c.get("user"), id(c.req.param("circleId")), week(c.req.param("weekStart")), await json(c)),
  }));
  r.get("/edit-requests", async (c) => c.json({ items: await pendingEditRequests(ctx.db, c.get("user")) }));
  r.post("/edit-requests/:id/decide", async (c) => {
    await decideEdit(ctx, c.get("user"), id(c.req.param("id")), await json(c));
    return c.json({ ok: true });
  });
  return r;
}
