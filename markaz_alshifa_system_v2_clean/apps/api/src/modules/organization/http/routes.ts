// مسارات الهيكل: الفرع وبدايته في النظام (R27)، وإعداد الفروع والمعلمين والحلقات والإعدادات (ق-01، م غ-10).
import { Hono } from "hono";
import type { AppContext, Env } from "../../../shared/context";
import { int, json } from "../../../shared/http";
import { authorize } from "../../access/index";
import { adminPhone, getBranch } from "../application/organization";
import { setLaunch, setOfficial } from "../application/launch";
import { listGrades, saveBranch, saveCircle, saveGrades, saveSettings, saveTeacher } from "../application/structure";

/** بلا جلسة: جوال مسؤول النظام لزر «راسل مسؤول النظام» في شاشة الدخول. */
export function publicOrganizationRoutes(ctx: AppContext) {
  const r = new Hono<Env>();
  r.get("/auth/help", async (c) => c.json({ adminPhone: await adminPhone(ctx.db) }));
  return r;
}

export function organizationRoutes(ctx: AppContext) {
  const r = new Hono<Env>();
  const id = (v: string) => int(v, "المعرّف", 1);
  r.get("/branches/:id", async (c) => c.json({ branch: await getBranch(ctx.db, c.get("user"), id(c.req.param("id"))) }));
  r.put("/branches/:id/launch", async (c) => c.json({ branch: await setLaunch(ctx, c.get("user"), id(c.req.param("id")), await json(c), ctx.now()) }));
  r.put("/branches/:id/official", async (c) => c.json({ branch: await setOfficial(ctx, c.get("user"), id(c.req.param("id")), await json(c), ctx.now()) }));

  r.post("/admin/branches", async (c) => c.json(await saveBranch(ctx.db, c.get("user"), null, await json(c))));
  r.patch("/admin/branches/:id", async (c) => c.json(await saveBranch(ctx.db, c.get("user"), id(c.req.param("id")), await json(c))));
  r.post("/admin/teachers", async (c) => c.json(await saveTeacher(ctx.db, c.get("user"), null, await json(c))));
  r.patch("/admin/teachers/:id", async (c) => c.json(await saveTeacher(ctx.db, c.get("user"), id(c.req.param("id")), await json(c))));
  r.post("/admin/circles", async (c) => c.json(await saveCircle(ctx.db, c.get("user"), null, await json(c))));
  r.patch("/admin/circles/:id", async (c) => c.json(await saveCircle(ctx.db, c.get("user"), id(c.req.param("id")), await json(c))));
  r.put("/admin/settings", async (c) => {
    await saveSettings(ctx.db, c.get("user"), await json(c));
    return c.json({ ok: true });
  });
  r.get("/admin/grades", async (c) => {
    authorize(c.get("user"), "admin.settings");
    return c.json({ grades: await listGrades(ctx.db) });
  });
  r.put("/admin/grades", async (c) => {
    await saveGrades(ctx.db, c.get("user"), (await json(c)).grades);
    return c.json({ ok: true });
  });
  return r;
}
