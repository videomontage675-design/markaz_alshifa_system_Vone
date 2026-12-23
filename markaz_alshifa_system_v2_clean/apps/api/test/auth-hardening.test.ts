// تقوية الدخول (HLD/07 §4.1 و§4.2): حد المحاولات، وفرض تغيير الكلمة المؤقتة في الخادم، وانتهاء صلاحيتها.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/main/app";
import { createPgliteDb } from "../src/shared/db/pglite";
import { migrate } from "../src/shared/db/migrate";
import { seed } from "../src/seed/seed";
import { hashPassword } from "../src/modules/identity/index";
import type { Db } from "../src/shared/db/db";

const PASSWORD = "test-password-1";
let db: Db, app: ReturnType<typeof createApp>;

const login = (username: string, password = PASSWORD, ip?: string) => app.request("/auth/login", {
  method: "POST",
  headers: { "Content-Type": "application/json", ...(ip ? { "x-real-ip": ip } : {}) },
  body: JSON.stringify({ username, password }),
});
const errorOf = async (r: Response) => ((await r.json()) as any).error as { code: string; message: string };
const get = (token: string, path: string, method = "GET", body?: unknown) => app.request(path, {
  method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  body: body === undefined ? undefined : JSON.stringify(body),
});
const count = async (sql: string, params: unknown[] = []) => (await db.query<{ n: number }>(sql, params))[0]!.n;
const sessionsOf = (username: string) =>
  count("select count(*)::int as n from sessions s join users u on u.id = s.user_id where u.username = $1", [username]);
/** محاولات فاشلة مزروعة قبل الآن بدقائق (لاختبار النوافذ دون انتظار). */
const plantFailures = async (username: string, minutesAgo: number[], ip?: string) => {
  for (const m of minutesAgo) {
    await db.query(
      `insert into audit_log (action, entity, entity_id, details, at)
       values ('login_failed', 'login', $1, $2, now() - $3::float * interval '1 minute')`,
      [username, ip ? JSON.stringify({ ip }) : null, m],
    );
  }
};

beforeAll(async () => {
  db = await createPgliteDb();
  await migrate(db);
  await seed(db, { password: PASSWORD, anaqibPerCircle: 1, otherPerCircle: 1 });
  app = createApp(db, { allowedOrigins: [] });
}, 120000);
afterAll(() => db.close());

describe("حد محاولات الدخول", () => {
  it("بعد خمس محاولات فاشلة يُرفض الدخول ولو بالكلمة الصحيحة، دون جلسة", async () => {
    for (let i = 0; i < 5; i++) expect((await login("manager", "wrong")).status).toBe(401);
    const before = await sessionsOf("manager");
    const r = await login("manager");
    expect(r.status).toBe(429);
    const e = await errorOf(r);
    expect(e.code).toBe("TOO_MANY_REQUESTS");
    expect(e.message).toContain("15 دقيقة");
    expect(await sessionsOf("manager")).toBe(before);
  });

  it("المحاولات تُسجَّل في سجل الأمان بلا كلمة المرور، ولا تُسجَّل أثناء القفل", async () => {
    const rows = await db.query<{ details: unknown; user_id: number | null }>(
      "select details, user_id from audit_log where action = 'login_failed' and entity_id = 'manager'");
    expect(rows).toHaveLength(5);
    expect(rows.every((r) => r.user_id !== null)).toBe(true);
    expect(JSON.stringify(rows)).not.toContain("wrong");
  });

  it("الاسم غير الموجود يُعامل كالموجود: الرسالة نفسها، والقفل نفسه", async () => {
    for (let i = 0; i < 5; i++) {
      const r = await login("ghost", "wrong");
      expect(r.status).toBe(401);
      expect((await errorOf(r)).message).toBe("اسم المستخدم أو كلمة المرور غير صحيحة.");
    }
    expect((await login("ghost", "wrong")).status).toBe(429);
  });

  it("قفل اسم لا يمس غيره", async () => {
    expect((await login("admin")).status).toBe(200);
  });

  it("ينتهي القفل بعد 15 دقيقة من آخر محاولة، والدخول الناجح يصفّر العدّ", async () => {
    await plantFailures("sup.dhayah", [16, 16.5, 17, 17.5, 18]);
    expect((await login("sup.dhayah")).status).toBe(200);
    // بعد النجاح: أربع محاولات جديدة لا تقفل (القديمة لا تُعدّ)
    for (let i = 0; i < 4; i++) expect((await login("sup.dhayah", "wrong")).status).toBe(401);
    expect((await login("sup.dhayah")).status).toBe(200);
  });

  it("عشر محاولات متتالية متباعدة: قفل ساعة، ولو لم تبلغ خمساً في عشر دقائق", async () => {
    await plantFailures("sup.sharqi", [41, 37, 33, 29, 25, 21, 17, 13, 9, 5]);
    const r = await login("sup.sharqi");
    expect(r.status).toBe(429);
    expect((await errorOf(r)).message).toContain("55 دقيقة");
  });

  it("تسع محاولات متباعدة لا تقفل", async () => {
    await plantFailures("sup.wadi", [37, 33, 29, 25, 21, 17, 13, 9, 5]);
    expect((await login("sup.wadi")).status).toBe(200);
  });

  it("حد العنوان: ثلاثون محاولة من عنوان واحد على أسماء مختلفة تقفل العنوان لا الأسماء", async () => {
    for (let i = 0; i < 30; i++) await plantFailures(`guess${i}`, [1], "203.0.113.7");
    const r = await login("sup.arari", PASSWORD, "203.0.113.7");
    expect(r.status).toBe(429);
    expect((await login("sup.arari", PASSWORD, "198.51.100.2")).status).toBe(200);
  });
});

describe("الكلمة المؤقتة", () => {
  const setTemp = async (username: string, expiresInDays: number | null) => {
    await db.query(
      `update users set password_hash = $2, must_change_password = true,
              temporary_password_expires_at = case when $3::int is null then null else now() + make_interval(days => $3::int) end
        where username = $1`,
      [username, await hashPassword("temp-pass-1"), expiresInDays],
    );
  };

  it("الخادم يمنع صاحبها من كل شيء إلا معرفة حسابه وتغييرها والخروج", async () => {
    await setTemp("sup.anaqib", 7);
    const r = await login("sup.anaqib", "temp-pass-1");
    expect(r.status).toBe(200);
    const token = ((await r.json()) as any).token as string;

    expect((await get(token, "/me")).status).toBe(200);
    for (const path of ["/sync/bootstrap", "/notifications", "/admin/users"]) {
      const denied = await get(token, path);
      expect(denied.status).toBe(403);
      expect((await errorOf(denied)).code).toBe("PASSWORD_CHANGE_REQUIRED");
    }
    expect((await get(token, "/auth/change-password", "POST", { password: "own-pass-123" })).status).toBe(200);
    // بعد التغيير: يصل إلى بياناته بالجلسة نفسها
    expect((await get(token, "/sync/bootstrap")).status).toBe(200);
    expect((await get(token, "/auth/logout", "POST")).status).toBe(200);
  });

  it("المنتهية صلاحيتها تُرفض برسالة واضحة، دون جلسة ودون أن تُعدّ محاولة فاشلة", async () => {
    await setTemp("sup.wadi", -1);
    const before = await sessionsOf("sup.wadi");
    const failures = await count("select count(*)::int as n from audit_log where action = 'login_failed' and entity_id = 'sup.wadi'");
    const r = await login("sup.wadi", "temp-pass-1");
    expect(r.status).toBe(401);
    expect((await errorOf(r)).message).toContain("انتهت صلاحية كلمة المرور المؤقتة");
    expect(await sessionsOf("sup.wadi")).toBe(before);
    expect(await count("select count(*)::int as n from audit_log where action = 'login_failed' and entity_id = 'sup.wadi'")).toBe(failures);
  });

  it("الكلمة الخاطئة لحساب منتهي الكلمة تبقى بالرسالة العامة، فلا يُكشف شيء لمن لا يعرفها", async () => {
    const r = await login("sup.wadi", "not-it");
    expect(r.status).toBe(401);
    expect((await errorOf(r)).message).toBe("اسم المستخدم أو كلمة المرور غير صحيحة.");
  });

  it("الكلمة المؤقتة بلا تاريخ انتهاء (حسابات قديمة) تبقى مقبولة", async () => {
    await setTemp("sup.dhayah", null);
    expect((await login("sup.dhayah", "temp-pass-1")).status).toBe(200);
  });
});
