// مسارات القراءة (ق-08، ق-10، ق-11، ق-12): بيانات الجهاز، ولوحة المتابعة، والإحصاء، والتقارير وتصديرها.
import { Hono } from "hono";
import type { AppContext, Env } from "../../../shared/context";
import { file, int, isoDate, json, monthStr } from "../../../shared/http";
import { authorize } from "../../access/index";
import { getMonthly } from "../../monthly/index";
import { listGrades } from "../../organization/index";
import { bootstrap } from "../application/bootstrap";
import { dashboard, remindBranch } from "../application/follow-up";
import { insights, studentHistory } from "../application/insights";
import { supportersReport } from "../application/supporters";
import { monthlyXlsx, tableXlsx, weekReportXlsx } from "../infrastructure/excel-reports";

export function insightsRoutes(ctx: AppContext) {
  const r = new Hono<Env>();
  const id = (v: string) => int(v, "المعرّف", 1);

  /** بيانات العمل دون اتصال (ADR-0003): نطاق المستخدم فقط (ADR-0006). */
  r.get("/sync/bootstrap", async (c) => c.json(await bootstrap(ctx.db, c.get("user"), ctx.now())));

  r.get("/dashboard", async (c) => {
    const w = c.req.query("week");
    return c.json(await dashboard(ctx.db, c.get("user"), w ? isoDate(w, "الأسبوع") : undefined, ctx.now()));
  });
  r.post("/reminders", async (c) => {
    const b = await json(c);
    return c.json(await remindBranch(ctx, c.get("user"), int(b.branchId, "الفرع", 1), isoDate(b.weekStart, "الأسبوع"), ctx.now()));
  });
  r.get("/insights", async (c) => {
    const from = c.req.query("from"), to = c.req.query("to");
    const range = from || to ? { from: isoDate(from, "بداية الفترة"), to: isoDate(to, "نهاية الفترة") } : undefined;
    return c.json(await insights(ctx.db, c.get("user"), ctx.now(), range));
  });
  r.get("/students/:id/history", async (c) => c.json(await studentHistory(ctx.db, c.get("user"), id(c.req.param("id")))));

  // ─── التصدير ─────────────────────────────────────────────────
  // التقرير كما عُرض على الشاشة: البيانات نفسها لا تصل المستخدم إلا من نطاقه.
  r.post("/export/table", async (c) => {
    authorize(c.get("user"), "reports.export");
    const t = await tableXlsx(await json(c));
    return file(t.buffer, t.filename);
  });
  r.get("/weeks/:circleId/:weekStart/export.xlsx", async (c) => {
    const t = await weekReportXlsx(ctx.db, c.get("user"), id(c.req.param("circleId")), isoDate(c.req.param("weekStart"), "الأسبوع"));
    return file(t.buffer, t.filename);
  });
  r.get("/monthly/:circleId/:month/export.xlsx", async (c) => {
    const m = await getMonthly(ctx.db, c.get("user"), id(c.req.param("circleId")), monthStr(c.req.param("month")), ctx.now());
    const t = await monthlyXlsx(m, await listGrades(ctx.db));
    return file(t.buffer, t.filename);
  });
  r.get("/reports/supporters", async (c) => {
    const ids = (c.req.query("branches") ?? "").split(",").filter(Boolean).map((x) => int(Number(x), "الفرع", 1));
    return c.json(await supportersReport(ctx.db, c.get("user"), monthStr(c.req.query("from")), monthStr(c.req.query("to")), ids, ctx.now()));
  });
  r.post("/reports/supporters", async (c) => {
    const b = await json(c);
    const ids = Array.isArray(b.branchIds) ? b.branchIds.map((x) => int(x, "الفرع", 1)) : [];
    return c.json(await supportersReport(ctx.db, c.get("user"), monthStr(b.from), monthStr(b.to), ids, ctx.now()));
  });
  return r;
}
