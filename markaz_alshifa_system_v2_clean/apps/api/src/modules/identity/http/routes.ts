// مسارات الهوية: الدخول والخروج، والتحقق من الجلسة لكل طلب، وإدارة الحسابات.
import { Hono, type MiddlewareHandler } from "hono";
import type { AppContext, Env } from "../../../shared/context";
import { ApiError, int, json, unauthenticated } from "../../../shared/http";
import { login } from "../application/login";
import { resolveSession, revokeSession } from "../application/sessions";
import { changePassword, listUsers, saveUser } from "../application/users";

/** الدخول وحده بلا جلسة. */
export function publicIdentityRoutes(ctx: AppContext) {
  const r = new Hono<Env>();
  r.post("/auth/login", async (c) => c.json(await login(ctx.db, await json(c), clientIp((n) => c.req.header(n)))));
  return r;
}

/** عنوان الطالب لحد المحاولات. Vercel يكتب x-real-ip وx-forwarded-for بنفسه ولا يمرر ما يرسله العميل.
 *  محلياً قد يُزوَّر، فيسقط حد العنوان وحده ويبقى حد الاسم. */
export const clientIp = (header: (name: string) => string | undefined): string | null =>
  header("x-real-ip")?.trim() || header("x-forwarded-for")?.split(",")[0]?.trim() || null;

/** ما يُسمح به لصاحب كلمة مؤقتة: تغييرها، ومعرفة حسابه، والخروج. الواجهة تفرض الشاشة،
 *  وهذا ما يفرضه فعلاً: من يتجاوز الواجهة لا يصل إلى غيره (HLD/07 §4.1). */
const TEMP_PASSWORD_PATHS = new Set(["GET /me", "POST /auth/change-password", "POST /auth/logout"]);

/** كل ما بعد هذا يتطلب جلسة: المستخدم بأذوناته الفعلية في متغير الطلب. */
export const authenticate = (ctx: AppContext): MiddlewareHandler<Env> => async (c, next) => {
  const h = c.req.header("Authorization") ?? "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  const user = token ? await resolveSession(ctx.db, token) : undefined;
  if (!user) throw unauthenticated();
  if (user.mustChangePassword && !TEMP_PASSWORD_PATHS.has(`${c.req.method} ${c.req.path}`)) {
    throw new ApiError(403, "PASSWORD_CHANGE_REQUIRED", "غيّر كلمة المرور المؤقتة أولاً.");
  }
  c.set("user", user);
  c.set("token", token);
  await next();
};

export function identityRoutes(ctx: AppContext) {
  const r = new Hono<Env>();
  const id = (v: string) => int(v, "المعرّف", 1);
  r.post("/auth/logout", async (c) => {
    await revokeSession(ctx.db, c.get("token"));
    return c.json({ ok: true });
  });
  r.get("/me", (c) => c.json({ user: c.get("user") }));
  r.post("/auth/change-password", async (c) => {
    await changePassword(ctx.db, c.get("user"), await json(c), c.get("token"));
    return c.json({ ok: true });
  });
  r.get("/admin/users", async (c) => c.json({ users: await listUsers(ctx.db, c.get("user")) }));
  r.post("/admin/users", async (c) => c.json(await saveUser(ctx.db, c.get("user"), null, await json(c))));
  r.patch("/admin/users/:id", async (c) => c.json(await saveUser(ctx.db, c.get("user"), id(c.req.param("id")), await json(c))));
  return r;
}
