// المسارات التي صار app.ts يوجّهها إلى وحداتها (ADR-0016، الخطوة 2): الدخول، والفرع، وكشف الأسبوع،
// والتنبيهات، واشتراك الإشعارات. السلوك نفسه، والكتابة صارت في الوحدة المالكة.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/main/app";
import { createPgliteDb } from "../src/shared/db/pglite";
import { migrate } from "../src/shared/db/migrate";
import { seed, seedHistory } from "../src/seed/seed";
import type { Db } from "../src/shared/db/db";

const PASSWORD = "test-password-1";
const NOW = new Date("2026-12-05T08:00:00Z");
let db: Db, app: ReturnType<typeof createApp>;
const tokens: Record<string, string> = {};

const login = (username: string, password = PASSWORD) => app.request("/auth/login", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }),
});
const call = async (user: string, path: string, method = "GET", body?: unknown) => {
  const res = await app.request(path, {
    method, headers: { Authorization: `Bearer ${tokens[user]}`, "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: (await res.json()) as any };
};
const branchId = async (name: string) => (await db.query<{ id: number }>("select id from branches where name = $1", [name]))[0]!.id;

beforeAll(async () => {
  db = await createPgliteDb();
  await migrate(db);
  await seed(db, { password: PASSWORD, anaqibPerCircle: 2, otherPerCircle: 1 });
  await seedHistory(db);
  app = createApp(db, { allowedOrigins: [], now: () => NOW });
  for (const u of ["manager", "sup.anaqib", "admin"]) tokens[u] = ((await (await login(u)).json()) as { token: string }).token;
}, 120000);
afterAll(() => db.close());

describe("الدخول", () => {
  it("كلمة مرور خاطئة أو حساب غير موجود: 401 بالرسالة نفسها، ولا جلسة", async () => {
    const sessions = (await db.query<{ n: number }>("select count(*)::int as n from sessions"))[0]!.n;
    for (const r of [await login("manager", "wrong-password"), await login("nobody")]) {
      expect(r.status).toBe(401);
      expect(((await r.json()) as any).error.message).toBe("اسم المستخدم أو كلمة المرور غير صحيحة.");
    }
    expect((await login("", "")).status).toBe(400);
    expect((await db.query<{ n: number }>("select count(*)::int as n from sessions"))[0]!.n).toBe(sessions);
  });

  it("الدخول الصحيح يعطي جلسة وبيانات المستخدم، ويُسجَّل", async () => {
    const r = await login("  Manager ");
    expect(r.status).toBe(200);
    const body = (await r.json()) as any;
    expect(body.token).toBeTruthy();
    expect(body.user.role).toBe("manager");
    expect(body.user.passwordChangeEnabled).toBe(true);
    expect((await db.query("select 1 from audit_log where action = 'login'")).length).toBeGreaterThan(0);
  });

  it("إيقاف تغيير كلمة المرور يتجاوز الإلزام ويمنع التغيير الذاتي", async () => {
    const disabled = await call("admin", "/admin/settings", "PUT", { password_change_enabled: false });
    expect(disabled.status).toBe(200);
    const disabledLogin = await login("manager");
    expect(((await disabledLogin.json()) as any).user.passwordChangeEnabled).toBe(false);
    expect((await call("manager", "/auth/change-password", "POST", { password: "new-password-1" })).status).toBe(403);

    expect((await call("admin", "/admin/settings", "PUT", { password_change_enabled: true })).status).toBe(200);
    const enabledLogin = await login("manager");
    expect(((await enabledLogin.json()) as any).user.passwordChangeEnabled).toBe(true);
  });
});

describe("الفرع وكشف الأسبوع", () => {
  it("المشرف يرى فرعه، ولا يرى فرعاً غيره", async () => {
    const own = await call("sup.anaqib", `/branches/${await branchId("عناقب")}`);
    expect(own.status).toBe(200);
    expect(own.body.branch).toMatchObject({ name: "عناقب", liveFrom: expect.any(String) });
    expect((await call("sup.anaqib", `/branches/${await branchId("ضية")}`)).status).toBe(403);
    expect((await call("manager", "/branches/999")).status).toBe(404);
  });

  it("كشف أسبوع مرفوع: الحلقة والرفع والسجلات وأسماء الطلاب", async () => {
    const s = (await db.query<{ circle_id: number; week_start: string }>(
      "select s.circle_id, s.week_start from week_submissions s join circles c on c.id = s.circle_id where c.branch_id = $1 limit 1",
      [await branchId("عناقب")]))[0]!;
    const r = await call("sup.anaqib", `/weeks/${s.circle_id}/${s.week_start}`);
    expect(r.status).toBe(200);
    expect(r.body.circle).toMatchObject({ id: s.circle_id, branchName: "عناقب" });
    expect(r.body.submission.weekStart).toBe(s.week_start);
    expect(r.body.records.length).toBeGreaterThan(0);
    expect(Object.keys(r.body.names)).toHaveLength(r.body.records.length);
    // حلقة فرع آخر: خارج النطاق
    const other = (await db.query<{ id: number }>("select id from circles where branch_id = $1 limit 1", [await branchId("ضية")]))[0]!.id;
    expect((await call("sup.anaqib", `/weeks/${other}/${s.week_start}`)).status).toBe(403);
  });
});

describe("التنبيهات واشتراك الإشعارات", () => {
  it("قائمة التنبيهات، ثم تعليم واحد مقروءاً، ثم الكل", async () => {
    const user = (await db.query<{ id: number }>("select id from users where username = 'sup.anaqib'"))[0]!.id;
    await db.query(`insert into notifications (user_id, kind, title, body) values ($1, 'week_submitted', 'أ', 'أ'), ($1, 'week_submitted', 'ب', 'ب')`, [user]);
    const list = await call("sup.anaqib", "/notifications");
    expect(list.status).toBe(200);
    const unread = list.body.items.filter((n: any) => n.readAt === null);
    expect(unread.length).toBeGreaterThanOrEqual(2);

    await call("sup.anaqib", "/notifications/read", "POST", { ids: [unread[0].id] });
    const after = (await call("sup.anaqib", "/notifications")).body.items;
    expect(after.find((n: any) => n.id === unread[0].id).readAt).not.toBeNull();
    expect(after.find((n: any) => n.id === unread[1].id).readAt).toBeNull();

    const othersRead = async () => (await db.query<{ n: number }>(
      "select count(*)::int as n from notifications where user_id <> $1 and read_at is not null", [user]))[0]!.n;
    const before = await othersRead();
    await call("sup.anaqib", "/notifications/read", "POST", {});
    expect((await call("sup.anaqib", "/notifications")).body.items.every((n: any) => n.readAt !== null)).toBe(true);
    // لا يمس تنبيهات غيره
    expect(await othersRead()).toBe(before);
  });

  it("الاشتراك: يُرفض غير الصالح، ويُحفظ الصالح مرة واحدة، ويُلغى", async () => {
    const endpoint = "https://push.example.test/abc";
    const count = async () => (await db.query<{ n: number }>("select count(*)::int as n from push_subscriptions where endpoint = $1", [endpoint]))[0]!.n;
    expect((await call("sup.anaqib", "/push/subscribe", "POST", { endpoint: "http://insecure", keys: { p256dh: "k", auth: "a" } })).status).toBe(400);
    expect((await call("sup.anaqib", "/push/subscribe", "POST", { endpoint })).status).toBe(400);
    for (let i = 0; i < 2; i++) {
      expect((await call("sup.anaqib", "/push/subscribe", "POST", { endpoint, keys: { p256dh: "k", auth: "a" } })).status).toBe(200);
    }
    expect(await count()).toBe(1);
    expect((await call("sup.anaqib", "/push/unsubscribe", "POST", { endpoint })).status).toBe(200);
    expect(await count()).toBe(0);
  });

  it("جوال مسؤول النظام: يضبطه المسؤول، وتقرؤه شاشة الدخول بلا جلسة", async () => {
    const help = async () => ((await (await app.request("/auth/help")).json()) as any).adminPhone;
    expect(await help()).toBeNull();
    expect((await call("admin", "/admin/settings", "PUT", { admin_phone: "abc" })).status).toBe(400);
    expect((await call("admin", "/admin/settings", "PUT", { admin_phone: "+967 770 000 000" })).status).toBe(200);
    expect(await help()).toBe("967770000000");
    // رقم محلي بلا رمز الدولة يفتح محادثة خاطئة؛ و«00» في أوله تُحذف
    for (const bad of ["770000000", "0770000000"]) {
      expect((await call("admin", "/admin/settings", "PUT", { admin_phone: bad })).status).toBe(400);
    }
    expect((await call("admin", "/admin/settings", "PUT", { admin_phone: "00967770000001" })).status).toBe(200);
    expect(await help()).toBe("967770000001");
    expect((await call("admin", "/admin/settings", "PUT", { admin_phone: "" })).status).toBe(200);
    expect(await help()).toBeNull();
  });

  it("كلمة يسلّمها المسؤول لمن نسي: يغيّرها صاحبها عند دخوله التالي", async () => {
    const id = (await db.query<{ id: number }>("select id from users where username = 'sup.dhayah'"))[0]!.id;
    const u = (await call("admin", "/admin/users")).body.users.find((x: any) => x.id === id);
    const { overrides: _o, roleLabel: _l, workspace: _w, scope: _s, ...rest } = u;
    expect((await call("admin", `/admin/users/${id}`, "PATCH", { ...rest, password: "temp-pass-77", mustChangePassword: true })).status).toBe(200);
    const r = (await (await login("sup.dhayah", "temp-pass-77")).json()) as any;
    expect(r.user.mustChangePassword).toBe(true);
    // ولو كان التغيير الذاتي معطّلاً، تُغيَّر الكلمة المؤقتة
    expect((await call("admin", "/admin/settings", "PUT", { password_change_enabled: false })).status).toBe(200);
    tokens.tmp = ((await (await login("sup.dhayah", "temp-pass-77")).json()) as any).token;
    expect((await call("tmp", "/auth/change-password", "POST", { password: "own-pass-88" })).status).toBe(200);
    expect((await call("tmp", "/auth/change-password", "POST", { password: "own-pass-99" })).status).toBe(403);
    expect((await call("admin", "/admin/settings", "PUT", { password_change_enabled: true })).status).toBe(200);
  });

  it("كلمة دائمة يضعها المسؤول (المفتاح مطفأ) تزيل إلزام التغيير السابق", async () => {
    const id = (await db.query<{ id: number }>("select id from users where username = 'sup.dhayah'"))[0]!.id;
    const u = (await call("admin", "/admin/users")).body.users.find((x: any) => x.id === id);
    const { overrides: _o, roleLabel: _l, workspace: _w, scope: _s, ...rest } = u;
    await call("admin", `/admin/users/${id}`, "PATCH", { ...rest, password: "temp-pass-55", mustChangePassword: true });
    expect((await call("admin", `/admin/users/${id}`, "PATCH", { ...rest, password: "perm-pass-55", mustChangePassword: false })).status).toBe(200);
    const r = (await (await login("sup.dhayah", "perm-pass-55")).json()) as any;
    expect(r.user.mustChangePassword).toBe(false);
  });
});
