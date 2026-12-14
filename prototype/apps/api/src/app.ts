// خادم التطبيق (ADR-0001): وحدة نشر واحدة. كل الوصول إلى البيانات يمر من هنا (ن-1).
import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { randomUUID } from "node:crypto";
import type { NotificationDTO } from "@alshifa/domain";
import type { Db } from "./db/db";
import { ApiError, badRequest, forbidden, int, isoDate, monthStr, notFound, requireRole, unauthenticated } from "./http";
import { verifyPassword } from "./auth/password";
import { createSession, resolveSession, revokeSession, loadUser, type AuthUser } from "./auth/sessions";
import { one } from "./db/db";
import { bootstrap } from "./modules/registry";
import { loadSubmission, loadWeekRecords, parseCommand, submitWeek } from "./modules/weeks";
import { approveMonthly, approveSound, dashboard, getMonthly, listMonthly, remindBranch, returnMonthly, supportersReport, waitingMonths } from "./modules/reports";
import { insights, studentHistory } from "./modules/insights";
import { decideEdit, pendingEditRequests, requestEdit } from "./modules/edit-requests";
import { addStudent, circleDirectory, reorderCircle, transferStudent, updateStudent } from "./modules/students";
import { listGrades, listUsers, saveBranch, saveCircle, saveGrades, saveSettings, saveTeacher, saveUser } from "./modules/admin";
import { MAX_UPLOAD_BYTES, monthlyXlsx, parseWeekFile, previewRoster, rosterTemplate, tableXlsx, weekReportXlsx, weekTemplate } from "./modules/excel";
import { commitRoster } from "./modules/roster";
import { setLaunch, setOfficial } from "./modules/launch";
import { circleInScope, loadSettings } from "./modules/common";
import { pushEnabled, vapidPublicKey } from "./modules/notify";

export interface AppConfig {
  /** أصول الواجهة المسموح لها (GitHub Pages، والتطوير المحلي). */
  allowedOrigins: string[];
  /** للاختبارات: «الآن» ثابت */
  now?: () => Date;
}

type Env = { Variables: { user: AuthUser; token: string } };

const DUMMY_HASH = "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

const json = async (c: Context): Promise<Record<string, unknown>> =>
  ((await c.req.json().catch(() => null)) as Record<string, unknown> | null) ?? {};

/** ملف للتنزيل باسم عربي (RFC 5987). */
function file(buffer: ArrayBuffer, filename: string) {
  return new Response(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="export.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "no-store",
    },
  });
}

/** ملف Excel مرفوع (multipart)، بحد للحجم. */
async function upload(c: Context): Promise<{ data: ArrayBuffer; fields: Record<string, string> }> {
  const body = await c.req.parseBody().catch(() => null);
  const f = body?.file;
  if (!(f instanceof File)) throw badRequest("اختر ملف Excel لرفعه.");
  if (f.size > MAX_UPLOAD_BYTES) throw new ApiError(413, "TOO_LARGE", "الملف أكبر من 2 ميغابايت. ارفع قالب الحلقة فقط.");
  const fields = Object.fromEntries(Object.entries(body ?? {}).filter(([, v]) => typeof v === "string")) as Record<string, string>;
  return { data: await f.arrayBuffer(), fields };
}

export function createApp(db: Db, config: AppConfig) {
  const now = config.now ?? (() => new Date());
  const app = new Hono<Env>();

  app.use("*", cors({
    origin: (origin) => (config.allowedOrigins.includes(origin) ? origin : null),
    allowHeaders: ["Authorization", "Content-Type"],
    allowMethods: ["GET", "POST", "PUT", "PATCH", "OPTIONS"],
    exposeHeaders: ["Content-Disposition"],
    maxAge: 600,
  }));
  // لا جسم طلب أكبر من حد الملفات (يحمي الخادم من الطلبات الضخمة)
  app.use("*", bodyLimit({
    maxSize: MAX_UPLOAD_BYTES + 64 * 1024,
    onError: () => { throw new ApiError(413, "TOO_LARGE", "الملف أكبر من 2 ميغابايت. ارفع قالب الحلقة فقط."); },
  }));

  app.onError((err, c) => {
    if (err instanceof ApiError) {
      return c.json({ error: { code: err.code, message: err.message, details: err.details, ...err.extra } }, err.status);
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
    const body = await json(c);
    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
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
  const a = new Hono<Env>();
  a.use("*", async (c, next) => {
    const h = c.req.header("Authorization") ?? "";
    const token = h.startsWith("Bearer ") ? h.slice(7) : "";
    const user = token ? await resolveSession(db, token) : undefined;
    if (!user) throw unauthenticated();
    c.set("user", user);
    c.set("token", token);
    await next();
  });
  const id = (c: Context, name = "id") => int(c.req.param(name), "المعرّف", 1);

  a.post("/auth/logout", async (c) => {
    await revokeSession(db, c.get("token"));
    return c.json({ ok: true });
  });
  a.get("/me", (c) => c.json({ user: c.get("user") }));

  /** بيانات العمل دون اتصال (ADR-0003): نطاق المستخدم فقط (ADR-0006). */
  a.get("/sync/bootstrap", async (c) => c.json(await bootstrap(db, c.get("user"), now())));

  a.get("/branches/:id", async (c) => {
    const bid = id(c);
    const user = c.get("user");
    if (user.branchIds && !user.branchIds.includes(bid)) throw forbidden();
    const b = await one(db, `select id, name, status, live_from as "liveFrom", official_at as "officialAt" from branches where id = $1`, [bid]);
    if (!b) throw notFound("الفرع غير موجود.");
    return c.json({ branch: b });
  });
  // R27: المديرة تحدد بداية الفرع في النظام، وتعلن متى يصبح تقريره هو الرسمي
  a.put("/branches/:id/launch", async (c) => c.json({ branch: await setLaunch(db, c.get("user"), id(c), await json(c), now()) }));
  a.put("/branches/:id/official", async (c) => c.json({ branch: await setOfficial(db, c.get("user"), id(c), await json(c), now()) }));

  // ─── الأسبوع (ق-03..ق-07، ق-13) ───────────────────────────
  a.put("/weeks", async (c) => c.json(await submitWeek(db, c.get("user"), parseCommand(await json(c)), { source: "app", now: now() })));

  a.get("/weeks/:circleId/:weekStart", async (c) => {
    const cid = id(c, "circleId");
    const week = isoDate(c.req.param("weekStart"), "الأسبوع");
    const circle = await circleInScope(db, c.get("user"), cid);
    const records = await loadWeekRecords(db, cid, week);
    // الأسماء من هنا لا من قائمة الجهاز: في الكشف من نُقل بعده إلى فرع آخر
    const names = await db.query<{ id: number; name: string }>(
      "select id, full_name as name from students where id = any($1::int[])", [records.map((r) => r.studentId)]);
    return c.json({
      names: Object.fromEntries(names.map((n) => [n.id, n.name])),
      circle: { id: circle.id, name: circle.name, branchName: circle.branch_name, teacherName: circle.teacher_name },
      submission: await loadSubmission(db, cid, week),
      records,
    });
  });

  a.get("/weeks/:circleId/:weekStart/template.xlsx", async (c) => {
    const r = await weekTemplate(db, c.get("user"), id(c, "circleId"), isoDate(c.req.param("weekStart"), "الأسبوع"));
    return file(r.buffer, r.filename);
  });

  /** رفع القالب (ق-04): يُفحص ويُعاد ملخصه دون حفظ. ولا يُرفع ويُقفل إلا بـ final=1، بعد أن يؤكد المشرف الملخص. */
  a.post("/weeks/:circleId/:weekStart/import", async (c) => {
    const user = c.get("user");
    if (user.role !== "supervisor") throw forbidden();
    const cid = id(c, "circleId");
    const week = isoDate(c.req.param("weekStart"), "الأسبوع");
    const { data, fields } = await upload(c);
    const confirmed = new Set((fields.confirm ?? "").split(",").filter(Boolean).map(Number));
    const parsed = await parseWeekFile(db, user, cid, week, data, confirmed, now());
    if (fields.final !== "1") return c.json(parsed.preview);
    const key = /^[0-9a-f-]{36}$/i.test(fields.idempotencyKey ?? "") ? fields.idempotencyKey! : randomUUID();
    return c.json(await submitWeek(db, user, { ...parsed.command, idempotencyKey: key }, { source: "excel", now: now() }));
  });

  a.get("/weeks/:circleId/:weekStart/export.xlsx", async (c) => {
    const r = await weekReportXlsx(db, c.get("user"), id(c, "circleId"), isoDate(c.req.param("weekStart"), "الأسبوع"));
    return file(r.buffer, r.filename);
  });

  // ─── طلب تعديل كشف مقفل (R20) ─────────────────────────────
  a.post("/weeks/:circleId/:weekStart/edit-request", async (c) => c.json({
    submission: await requestEdit(db, c.get("user"), id(c, "circleId"), isoDate(c.req.param("weekStart"), "الأسبوع"), await json(c)),
  }));
  a.get("/edit-requests", async (c) => c.json({ items: await pendingEditRequests(db, c.get("user")) }));
  a.post("/edit-requests/:id/decide", async (c) => {
    await decideEdit(db, c.get("user"), id(c), await json(c));
    return c.json({ ok: true });
  });

  // ─── الطلاب (ق-02، ق-10) ──────────────────────────────────
  a.post("/students", async (c) => c.json(await addStudent(db, c.get("user"), await json(c))));
  a.get("/students/:id/history", async (c) => c.json(await studentHistory(db, c.get("user"), id(c))));
  a.patch("/students/:id", async (c) => {
    await updateStudent(db, c.get("user"), id(c), await json(c));
    return c.json({ ok: true });
  });
  a.post("/students/:id/transfer", async (c) => {
    await transferStudent(db, c.get("user"), id(c), await json(c));
    return c.json({ ok: true });
  });
  a.put("/circles/:id/order", async (c) => {
    await reorderCircle(db, c.get("user"), id(c), await json(c));
    return c.json({ ok: true });
  });
  a.get("/circles/directory", async (c) => {
    if (c.get("user").role === "manager") throw forbidden();
    return c.json({ circles: await circleDirectory(db) });
  });

  // ─── اللوحة والتقارير (ق-08، ق-11، ق-12) ───────────────────
  a.get("/dashboard", async (c) => {
    const w = c.req.query("week");
    return c.json(await dashboard(db, c.get("user"), w ? isoDate(w, "الأسبوع") : undefined, now()));
  });
  a.post("/reminders", async (c) => {
    const b = await json(c);
    return c.json(await remindBranch(db, c.get("user"), int(b.branchId, "الفرع", 1), isoDate(b.weekStart, "الأسبوع"), now()));
  });
  a.get("/insights", async (c) => {
    const from = c.req.query("from"), to = c.req.query("to");
    const range = from || to ? { from: isoDate(from, "بداية الفترة"), to: isoDate(to, "نهاية الفترة") } : undefined;
    return c.json(await insights(db, c.get("user"), now(), range));
  });
  // التقرير كما عُرض على الشاشة: المديرة لكل شيء، والمشرف لما في نطاقه (فالبيانات نفسها لا تصله إلا من فروعه).
  a.post("/export/table", async (c) => {
    requireRole(c.get("user"), "manager", "supervisor");
    const r = await tableXlsx(await json(c));
    return file(r.buffer, r.filename);
  });
  a.get("/monthly/waiting", async (c) => c.json({ months: await waitingMonths(db, c.get("user"), now()) }));
  a.post("/monthly/approve-sound", async (c) => {
    const b = await json(c);
    const ids = Array.isArray(b.circleIds) ? b.circleIds.map((x) => int(x, "الحلقة", 1)) : [];
    if (!ids.length || ids.length > 20) throw badRequest("اختر التقارير التي تُعتمد.");
    return c.json(await approveSound(db, c.get("user"), monthStr(b.month), ids, now()));
  });
  a.get("/monthly", async (c) => c.json({ items: await listMonthly(db, c.get("user"), monthStr(c.req.query("month"))) }));
  a.get("/monthly/:circleId/:month", async (c) =>
    c.json(await getMonthly(db, c.get("user"), id(c, "circleId"), monthStr(c.req.param("month")), now())));
  a.post("/monthly/:circleId/:month/approve", async (c) =>
    c.json(await approveMonthly(db, c.get("user"), id(c, "circleId"), monthStr(c.req.param("month")), now())));
  a.post("/monthly/:circleId/:month/return", async (c) =>
    c.json(await returnMonthly(db, c.get("user"), id(c, "circleId"), monthStr(c.req.param("month")), (await json(c)).note, now())));
  a.get("/monthly/:circleId/:month/export.xlsx", async (c) => {
    const m = await getMonthly(db, c.get("user"), id(c, "circleId"), monthStr(c.req.param("month")), now());
    const r = await monthlyXlsx(m, await listGrades(db));
    return file(r.buffer, r.filename);
  });
  a.get("/reports/supporters", async (c) => {
    const ids = (c.req.query("branches") ?? "").split(",").filter(Boolean).map((x) => int(Number(x), "الفرع", 1));
    return c.json(await supportersReport(db, c.get("user"), monthStr(c.req.query("from")), monthStr(c.req.query("to")), ids, now()));
  });
  a.post("/reports/supporters", async (c) => {
    const b = await json(c);
    const ids = Array.isArray(b.branchIds) ? b.branchIds.map((x) => int(x, "الفرع", 1)) : [];
    return c.json(await supportersReport(db, c.get("user"), monthStr(b.from), monthStr(b.to), ids, now()));
  });

  // ─── الإشعارات (ADR-0007) ─────────────────────────────────
  a.get("/notifications", async (c) => {
    const items = await db.query<NotificationDTO>(
      `select id, kind, title, body, link, created_at as "createdAt", read_at as "readAt"
         from notifications where user_id = $1 order by created_at desc, id desc limit 100`, [c.get("user").id]);
    return c.json({ items });
  });
  a.post("/notifications/read", async (c) => {
    const b = await json(c);
    const ids = Array.isArray(b.ids) ? b.ids.map((x) => int(x, "الإشعار", 1)) : null;
    await db.query(
      `update notifications set read_at = now() where user_id = $1 and read_at is null and ($2::bigint[] is null or id = any($2))`,
      [c.get("user").id, ids]);
    return c.json({ ok: true });
  });
  a.get("/push/key", (c) => c.json({ enabled: pushEnabled(), publicKey: vapidPublicKey() }));
  a.post("/push/subscribe", async (c) => {
    const b = await json(c) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
    if (typeof b.endpoint !== "string" || !/^https:\/\//.test(b.endpoint) || b.endpoint.length > 1000 ||
        typeof b.keys?.p256dh !== "string" || typeof b.keys?.auth !== "string") throw badRequest("اشتراك غير صالح.");
    await db.query(
      `insert into push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, $2, $3, $4)
       on conflict (endpoint) do update set user_id = $1, p256dh = $3, auth = $4`,
      [c.get("user").id, b.endpoint, b.keys.p256dh, b.keys.auth]);
    return c.json({ ok: true });
  });
  a.post("/push/unsubscribe", async (c) => {
    const b = await json(c);
    await db.query("delete from push_subscriptions where user_id = $1 and endpoint = $2", [c.get("user").id, b.endpoint]);
    return c.json({ ok: true });
  });

  // ─── الإعداد (ق-01، ق-02، م غ-10): مسؤول النظام ─────────────
  a.get("/admin/users", async (c) => c.json({ users: await listUsers(db, c.get("user")) }));
  a.post("/admin/users", async (c) => c.json(await saveUser(db, c.get("user"), null, await json(c))));
  a.patch("/admin/users/:id", async (c) => c.json(await saveUser(db, c.get("user"), id(c), await json(c))));
  a.post("/admin/branches", async (c) => c.json(await saveBranch(db, c.get("user"), null, await json(c))));
  a.patch("/admin/branches/:id", async (c) => c.json(await saveBranch(db, c.get("user"), id(c), await json(c))));
  a.post("/admin/teachers", async (c) => c.json(await saveTeacher(db, c.get("user"), null, await json(c))));
  a.patch("/admin/teachers/:id", async (c) => c.json(await saveTeacher(db, c.get("user"), id(c), await json(c))));
  a.post("/admin/circles", async (c) => c.json(await saveCircle(db, c.get("user"), null, await json(c))));
  a.patch("/admin/circles/:id", async (c) => c.json(await saveCircle(db, c.get("user"), id(c), await json(c))));
  a.put("/admin/settings", async (c) => {
    await saveSettings(db, c.get("user"), await json(c));
    return c.json({ ok: true });
  });
  a.get("/admin/grades", async (c) => {
    requireRole(c.get("user"), "admin");
    return c.json({ grades: await listGrades(db) });
  });
  a.put("/admin/grades", async (c) => {
    await saveGrades(db, c.get("user"), (await json(c)).grades);
    return c.json({ ok: true });
  });
  a.get("/admin/roster/:circleId/template.xlsx", async (c) => {
    requireRole(c.get("user"), "admin");
    const r = await rosterTemplate(db, c.get("user"), id(c, "circleId"));
    return file(r.buffer, r.filename);
  });
  a.post("/admin/roster/:circleId/preview", async (c) => {
    requireRole(c.get("user"), "admin");
    const { data } = await upload(c);
    const { default_direction } = await loadSettings(db);
    return c.json({ rows: await previewRoster(db, c.get("user"), id(c, "circleId"), data, default_direction) });
  });
  a.post("/admin/roster/:circleId/commit", async (c) =>
    c.json(await commitRoster(db, c.get("user"), id(c, "circleId"), await json(c))));

  app.route("/", a);
  return app;
}
