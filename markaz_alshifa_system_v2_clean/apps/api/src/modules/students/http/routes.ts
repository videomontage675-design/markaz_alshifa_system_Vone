// مسارات الطلاب (ق-02، ق-10): الإضافة والتعديل والنقل وترتيب الدفتر، والكشوف الأولى.
import { Hono } from "hono";
import type { AppContext, Env } from "../../../shared/context";
import { file, int, json, upload } from "../../../shared/http";
import { authorize } from "../../access/index";
import { loadSettings } from "../../organization/index";
import { addStudent, circleDirectory, memorizationPaths, reorderCircle, setStudentMemorizationPath, studentMemorizationPath, transferStudent, updateStudent } from "../application/students";
import { commitRoster } from "../application/roster";
import { previewRoster, rosterTemplate } from "../infrastructure/excel-roster";

export function studentRoutes(ctx: AppContext) {
  const r = new Hono<Env>();
  const id = (v: string) => int(v, "المعرّف", 1);
  r.post("/students", async (c) => c.json(await addStudent(ctx.db, c.get("user"), await json(c))));
  r.patch("/students/:id", async (c) => {
    await updateStudent(ctx.db, c.get("user"), id(c.req.param("id")), await json(c));
    return c.json({ ok: true });
  });
  r.get("/memorization-paths", async (c) => c.json({ items: await memorizationPaths(ctx.db) }));
  r.get("/students/:id/memorization-path", async (c) =>
    c.json({ path: await studentMemorizationPath(ctx.db, c.get("user"), id(c.req.param("id"))) }));
  r.put("/students/:id/memorization-path", async (c) =>
    c.json(await setStudentMemorizationPath(ctx.db, c.get("user"), id(c.req.param("id")), await json(c)).then(() => ({ ok: true }))));
  r.post("/students/:id/transfer", async (c) => {
    await transferStudent(ctx.db, c.get("user"), id(c.req.param("id")), await json(c));
    return c.json({ ok: true });
  });
  r.put("/circles/:id/order", async (c) => {
    await reorderCircle(ctx.db, c.get("user"), id(c.req.param("id")), await json(c));
    return c.json({ ok: true });
  });
  r.get("/circles/directory", async (c) => {
    authorize(c.get("user"), "students.directory");
    return c.json({ circles: await circleDirectory(ctx.db, c.get("user")) });
  });

  // ─── الكشوف الأولى (ق-02) ───────────────────────────────────
  r.get("/admin/roster/:circleId/template.xlsx", async (c) => {
    authorize(c.get("user"), "students.roster");
    const t = await rosterTemplate(ctx.db, c.get("user"), id(c.req.param("circleId")));
    return file(t.buffer, t.filename);
  });
  r.post("/admin/roster/:circleId/preview", async (c) => {
    authorize(c.get("user"), "students.roster");
    const { data } = await upload(c);
    const { default_direction } = await loadSettings(ctx.db);
    return c.json({ rows: await previewRoster(ctx.db, c.get("user"), id(c.req.param("circleId")), data, default_direction) });
  });
  r.post("/admin/roster/:circleId/commit", async (c) =>
    c.json(await commitRoster(ctx.db, c.get("user"), id(c.req.param("circleId")), await json(c))));
  return r;
}
