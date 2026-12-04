// خادم التطبيق (ADR-0001): وحدة نشر واحدة. كل الوصول إلى البيانات يمر من هنا (ن-1).
import { Hono } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import type { Db } from "./db/db";
import { ApiError, badRequest, forbidden, unauthenticated } from "./http";
import { verifyPassword } from "./auth/password";
import { createSession, resolveSession, revokeSession, loadUser, type AuthUser } from "./auth/sessions";
import { one } from "./db/db";
import { bootstrap } from "./modules/registry";

export interface AppConfig {
  /** أصول الواجهة المسموح لها (GitHub Pages، والتطوير المحلي). */
  allowedOrigins: string[];
}

type Env = { Variables: { user: AuthUser; token: string } };

const DUMMY_HASH = "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

export function createApp(db: Db, config: AppConfig) {
  const app = new Hono<Env>();

  app.use("*", cors({
    origin: (origin) => (config.allowedOrigins.includes(origin) ? origin : null),
    allowHeaders: ["Authorization", "Content-Type"],
    allowMethods: ["GET", "POST", "PUT", "OPTIONS"],
    maxAge: 600,
  }));

  app.onError((err, c) => {
    if (err instanceof ApiError) {
      return c.json({ error: { code: err.code, message: err.message } }, err.status);
    }
    if (err instanceof HTTPException) {
      return c.json({ error: { code: "BAD_REQUEST", message: "طلب غير صالح." } }, err.status);
    }
    console.error(err);
    return c.json({ error: { code: "INTERNAL", message: "حدث خطأ في الخادم. أعد المحاولة بعد قليل." } }, 500);
  });

  app.get("/health", async (c) => {
    await db.query("select 1");
    return c.json({ ok: true });
  });

  // ─── الدخول ───────────────────────────────────────────────
  app.post("/auth/login", async (c) => {
    const body = await c.req.json().catch(() => null) as { username?: unknown; password?: unknown } | null;
    const username = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    if (!username || !password) throw badRequest("أدخل اسم المستخدم وكلمة المرور.");

    const row = await one<{ id: number; password_hash: string }>(
      db, "select id, password_hash from users where username = $1 and is_active", [username],
    );
    // نتحقق دائماً حتى لا يكشف زمن الاستجابة وجود الحساب
    const valid = await verifyPassword(password, row?.password_hash ?? DUMMY_HASH);
    if (!row || !valid) {
      throw new ApiError(401, "UNAUTHENTICATED", "اسم المستخدم أو كلمة المرور غير صحيحة.");
    }
    const token = await createSession(db, row.id);
    await db.query(
      "insert into audit_log (user_id, action, entity, entity_id) values ($1, 'login', 'user', $2)",
      [row.id, String(row.id)],
    );
    return c.json({ token, user: await loadUser(db, row.id) });
  });

  // ─── كل ما بعد هذا يتطلب جلسة ─────────────────────────────
  const authed = new Hono<Env>();
  authed.use("*", async (c, next) => {
    const h = c.req.header("Authorization") ?? "";
    const token = h.startsWith("Bearer ") ? h.slice(7) : "";
    const user = token ? await resolveSession(db, token) : undefined;
    if (!user) throw unauthenticated();
    c.set("user", user);
    c.set("token", token);
    await next();
  });

  authed.post("/auth/logout", async (c) => {
    await revokeSession(db, c.get("token"));
    return c.json({ ok: true });
  });

  authed.get("/me", (c) => c.json({ user: c.get("user") }));

  /** بيانات العمل دون اتصال (ADR-0003): نطاق المستخدم فقط (ADR-0006). */
  authed.get("/sync/bootstrap", async (c) => c.json(await bootstrap(db, c.get("user"))));

  /** مثال على فرض النطاق في الخادم: تفاصيل فرع واحد. */
  authed.get("/branches/:id", async (c) => {
    const id = Number(c.req.param("id"));
    const user = c.get("user");
    if (user.branchIds && !user.branchIds.includes(id)) throw forbidden();
    const b = await one(db, "select id, name, status from branches where id = $1", [id]);
    if (!b) throw new ApiError(404, "NOT_FOUND", "الفرع غير موجود.");
    return c.json({ branch: b });
  });

  app.route("/", authed);
  return app;
}
