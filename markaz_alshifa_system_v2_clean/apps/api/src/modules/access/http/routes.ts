// مسارات إدارة الصلاحيات (سيناريو 2 و3). كلها لصاحب إذن access.manage.
import { Hono } from "hono";
import { PERMISSIONS } from "@alshifa/domain";
import type { AppContext, Env } from "../../../shared/context";
import { int, json } from "../../../shared/http";
import { authorize } from "../application/authorize";
import { listRoles, saveRole, setOverrides } from "../application/administration";

export function accessRoutes(ctx: AppContext) {
  const r = new Hono<Env>();
  r.get("/admin/roles", async (c) => {
    authorize(c.get("user"), "access.manage");
    return c.json({ roles: await listRoles(ctx.db), permissions: PERMISSIONS });
  });
  r.put("/admin/roles/:code", async (c) => c.json({ role: await saveRole(ctx.db, c.get("user"), c.req.param("code"), await json(c)) }));
  r.put("/admin/users/:id/permissions", async (c) =>
    c.json({ overrides: await setOverrides(ctx.db, c.get("user"), int(c.req.param("id"), "المعرّف", 1), (await json(c)).overrides) }));
  return r;
}
