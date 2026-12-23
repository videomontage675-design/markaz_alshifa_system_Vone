// المراقبة، المرحلة 1 (HLD/07 §13): تسجيل الرفض والأعطال في ops_events، وما يراه مسؤول النظام وحده.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prefillEntry, weekRoster, type Bootstrap, type WeekCommand } from "@alshifa/domain";
import { createApp } from "../src/main/app";
import { createPgliteDb } from "../src/shared/db/pglite";
import { migrate } from "../src/shared/db/migrate";
import { seed, seedHistory } from "../src/seed/seed";
import type { Db } from "../src/shared/db/db";

const PASSWORD = "test-password-1";
const WEEK = "2026-12-05";
const SUP = "sup.anaqib";
let db: Db, app: ReturnType<typeof createApp>;
const tokens: Record<string, string> = {};

beforeAll(async () => {
  db = await createPgliteDb();
  await migrate(db);
  await seed(db, { password: PASSWORD, anaqibPerCircle: 3, otherPerCircle: 1 });
  await seedHistory(db);
  app = createApp(db, { allowedOrigins: [], now: () => new Date("2026-12-05T08:00:00Z") });
  for (const u of ["manager", "admin", SUP]) {
    const r = await app.request("/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: u, password: PASSWORD }),
    });
    tokens[u] = ((await r.json()) as { token: string }).token;
  }
}, 120000);
afterAll(() => db.close());

const call = async (user: string, path: string, method = "GET", body?: unknown) => {
  const res = await app.request(path, {
    method, headers: { Authorization: `Bearer ${tokens[user]}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as any };
};
const events = () => db.query<{ kind: string; user_id: number | null; method: string; path: string; status: number; code: string; message: string | null; context: any }>(
  "select kind, user_id, method, path, status, code, message, context from ops_events order by id");
const idOf = async (username: string) => (await db.query<{ id: number }>("select id from users where username = $1", [username]))[0]!.id;

function command(b: Bootstrap, circleId: number): WeekCommand {
  const current = b.students.filter((s) => s.circleId === circleId && (s.status === "regular" || s.status === "dropout"));
  return {
    idempotencyKey: crypto.randomUUID(), circleId, weekStart: WEEK,
    meetingDays: b.circles.find((c) => c.id === circleId)!.meetingDays,
    records: weekRoster(current, b.records.filter((r) => r.weekStart === WEEK), circleId, false).map((s) => ({
      studentId: s.id,
      ...prefillEntry(b.records.filter((r) => r.studentId === s.id && r.weekStart < WEEK)
        .sort((x, y) => y.weekStart.localeCompare(x.weekStart))[0], s.direction, s.baseline),
    })),
  };
}

describe("تسجيل أحداث التشغيل", () => {
  it("رفض الكشف يُسجَّل في الخادم: من، وأي حلقة وأسبوع، وسبب الرفض، بلا محتوى الكشف", async () => {
    const boot = (await call(SUP, "/sync/bootstrap")).body as Bootstrap;
    const circleId = boot.circles[0]!.id;
    expect((await call(SUP, "/weeks", "PUT", command(boot, circleId))).status).toBe(200);
    const again = await call(SUP, "/weeks", "PUT", command((await call(SUP, "/sync/bootstrap")).body, circleId));
    expect(again.status).toBe(409);

    const rows = (await events()).filter((e) => e.kind === "rejected");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      user_id: await idOf(SUP), method: "PUT", path: "/weeks", status: 409, code: "CONFLICT",
      context: { circleId, weekStart: WEEK, reason: "WEEK_LOCKED" },
    });
    expect(Object.keys(rows[0]!.context).sort()).toEqual(["circleId", "reason", "weekStart"]);
    expect(JSON.stringify(rows[0])).not.toContain("studentId");
  });

  it("لا يُسجَّل: القراءة، ولا رفض الإذن أو الجلسة، ولا الدخول الفاشل (له سجل الأمان)", async () => {
    const before = (await events()).length;
    expect((await call(SUP, "/admin/users")).status).toBe(403);
    expect((await call(SUP, "/admin/branches", "POST", { name: "x" })).status).toBe(403);
    expect((await app.request("/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "manager", password: "wrong" }),
    })).status).toBe(401);
    expect((await app.request("/notifications")).status).toBe(401);
    expect((await events()).length).toBe(before);
  });

  it("عطل الخادم يُسجَّل بالمسار والمستخدم والرسالة الداخلية، والمستخدم يرى رسالة عامة", async () => {
    await db.exec("alter table announcements rename to announcements_off");
    try {
      const r = await call("manager", "/announcements/sent");
      expect(r.status).toBe(500);
      expect(r.body.error.message).not.toContain("announcements");
    } finally {
      await db.exec("alter table announcements_off rename to announcements");
    }
    const err = (await events()).filter((e) => e.kind === "error").at(-1)!;
    expect(err).toMatchObject({ user_id: await idOf("manager"), method: "GET", path: "/announcements/sent", status: 500, code: "INTERNAL" });
    expect(err.message).toContain("announcements");
  });

  it("الأحداث الأقدم من 90 يوماً تُحذف مع كل إضافة", async () => {
    await db.query(
      "insert into ops_events (kind, method, path, status, code, at) values ('error', 'GET', '/old', 500, 'INTERNAL', now() - interval '91 days')");
    await call(SUP, "/weeks", "PUT", { circleId: -1, weekStart: WEEK, records: [] }); // رفض جديد
    expect((await events()).some((e) => e.path === "/old")).toBe(false);
  });
});

describe("ما يراه مسؤول النظام", () => {
  it("المسؤول يرى الملخص والأحداث، الأحدث أولاً", async () => {
    const r = await call("admin", "/admin/ops");
    expect(r.status).toBe(200);
    expect(r.body.summary).toMatchObject({ errors: 1, failedLogins: 1, pushFailed: 0, lockedUsernames: [] });
    expect(r.body.summary.rejected).toBeGreaterThanOrEqual(2);
    expect(r.body.summary.lastErrorAt).toEqual(expect.any(String));
    const ids = r.body.events.map((e: any) => e.id);
    expect(ids).toEqual([...ids].sort((a, b) => b - a));
    expect(r.body.events.find((e: any) => e.path === "/weeks" && e.code === "CONFLICT")).toMatchObject({ userName: expect.any(String), kind: "rejected" });
  });

  it("تصفية الأحداث بالنوع، ونوع غير معروف يُرفض", async () => {
    const errors = (await call("admin", "/admin/ops?kind=error")).body.events;
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.every((e: any) => e.kind === "error")).toBe(true);
    expect((await call("admin", "/admin/ops?kind=drop")).status).toBe(400);
  });

  it("الأسماء المقفلة بحد المحاولات تظهر في الملخص", async () => {
    for (let i = 0; i < 5; i++) {
      await app.request("/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "sup.wadi", password: "wrong" }),
      });
    }
    expect((await call("admin", "/admin/ops")).body.summary.lockedUsernames).toEqual(["sup.wadi"]);
  });

  it("سجل التدقيق: الأحدث أولاً، باسم الفاعل، وبالتصفية بالعملية، وصفحة بعد صفحة", async () => {
    const all = (await call("admin", "/admin/audit")).body.items;
    expect(all[0]).toMatchObject({ action: "login_failed", entity: "login", entityId: "sup.wadi" });
    const submits = (await call("admin", "/admin/audit?action=week_submit")).body.items;
    expect(submits.length).toBe(1);
    expect(submits[0].userName).toEqual(expect.any(String));
    const next = (await call("admin", `/admin/audit?before=${all.at(-1).id}`)).body.items;
    expect(next.every((x: any) => x.id < all.at(-1).id)).toBe(true);
    expect((await call("admin", "/admin/audit?action=DROP%20TABLE")).status).toBe(400);
  });

  it("المديرة والمشرف ممنوعان من المراقبة وسجل التدقيق", async () => {
    for (const u of ["manager", SUP]) {
      expect((await call(u, "/admin/ops")).status).toBe(403);
      expect((await call(u, "/admin/audit")).status).toBe(403);
    }
  });

  it("الإذن بيانات: سحبه من المسؤول يمنعه، ومنحه لغيره يفتحه (ADR-0017)", async () => {
    await db.query("delete from role_permissions where role = 'admin' and permission = 'ops.view'");
    expect((await call("admin", "/admin/ops")).status).toBe(403);
    await db.query("insert into role_permissions (role, permission) values ('admin', 'ops.view'), ('manager', 'ops.view')");
    expect((await call("admin", "/admin/ops")).status).toBe(200);
    expect((await call("manager", "/admin/audit")).status).toBe(200);
    await db.query("delete from role_permissions where role = 'manager' and permission = 'ops.view'");
  });
});
