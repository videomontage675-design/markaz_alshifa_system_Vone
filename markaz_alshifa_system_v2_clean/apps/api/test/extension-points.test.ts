// السيناريوهات الأربعة (ADR-0017): كل سيناريو يُنفَّذ هنا دون أن يُفتح ملف في وحدات الأسبوع أو الشهر أو الطلاب.
//   1. قناة إشعار جديدة (البريد، وقناة وهمية): تُمرَّر في createApp وحده.
//   2. منح إذن لمستخدم أو سحبه: بيانات عبر الواجهة البرمجية، دون نشر.
//   3. دور جديد (معلم، مشرف اختبارات): بيانات، ويصله ما يخص إذنه من الإشعارات.
//   4. وحدات الموضع: الجدول المرجعي والسجل في الحزمة متطابقان، والمحوّل وحده يعرف الأعمدة.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prefillEntry, UNIT_CODES, unitHasAyahs, unitMax, type Bootstrap, type WeekCommand } from "@alshifa/domain";
import { createApp } from "../src/main/app";
import { createPgliteDb } from "../src/shared/db/pglite";
import { migrate } from "../src/shared/db/migrate";
import { seed, seedHistory } from "../src/seed/seed";
import type { Db } from "../src/shared/db/db";
import type { AfterCommit } from "../src/shared/events";
import type { MailMessage, NotificationChannel, OutgoingNotification } from "../src/modules/notifications/index";
import { positionSelect, positionValues, readPosition } from "../src/shared/persistence/positions";

const PASSWORD = "test-password-1";
const NOW = new Date("2026-12-05T08:00:00Z");
const WEEK = "2026-12-05";
let db: Db, app: ReturnType<typeof createApp>;
const tokens: Record<string, string> = {};

// ─── القنوات: بريد بناقل وهمي، وقناة ثالثة لم تكن في النظام ─────────
const mails: MailMessage[] = [];
const sms: OutgoingNotification[] = [];
const smsChannel: NotificationChannel = {
  id: "sms_test", enabled: true, defaultOn: true,
  deliver: async (_q, batch) => { sms.push(...batch); return batch.map((n) => ({ notificationId: n.id, status: "sent" as const })); },
};
/** ما بعد النجاح يُجمع هنا لينتظره الاختبار (في التشغيل يُشغَّل في الخلفية) */
let jobs: Promise<void>[] = [];
const settle = async () => { await Promise.all(jobs); jobs = []; };

const login = async (username: string) => {
  const r = await app.request("/auth/login", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password: PASSWORD }),
  });
  tokens[username] = ((await r.json()) as { token: string }).token;
};
const call = async (user: string, path: string, method = "GET", body?: unknown) => {
  const res = await app.request(path, {
    method, headers: { Authorization: `Bearer ${tokens[user]}`, "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: (await res.json()) as any };
};
const boot = async (user: string) => (await call(user, "/sync/bootstrap")).body as Bootstrap;
const userId = async (username: string) => (await db.query<{ id: number }>("select id from users where username = $1", [username]))[0]!.id;

function command(b: Bootstrap, circleId: number): WeekCommand {
  const circle = b.circles.find((c) => c.id === circleId)!;
  return {
    idempotencyKey: crypto.randomUUID(), circleId, weekStart: WEEK, meetingDays: circle.meetingDays,
    records: b.students.filter((s) => s.circleId === circleId && (s.status === "regular" || s.status === "dropout")).map((s) => {
      const prev = b.records.filter((r) => r.studentId === s.id && r.weekStart < WEEK).sort((x, y) => y.weekStart.localeCompare(x.weekStart))[0];
      return { studentId: s.id, ...prefillEntry(prev, s.direction, s.baseline) };
    }),
  };
}

beforeAll(async () => {
  db = await createPgliteDb();
  await migrate(db);
  await seed(db, { password: PASSWORD, anaqibPerCircle: 3, otherPerCircle: 1 });
  await seedHistory(db);
  app = createApp(db, {
    allowedOrigins: [], now: () => NOW, appUrl: "https://example.invalid/app",
    mail: { send: async (m) => { mails.push(m); } },
    extraChannels: [smsChannel],
    background: (job: AfterCommit) => { jobs.push(job()); },
  });
  for (const u of ["manager", "admin", "sup.anaqib", "sup.dhayah"]) await login(u);
}, 120000);
afterAll(() => db.close());

// ─── سيناريو 1 ───────────────────────────────────────────────────
describe("سيناريو 1: قناة إشعار جديدة دون فتح وحدة أعمال", () => {
  it("رفع أسبوع يصل عبر الصندوق والبريد (لمن فعّله) وقناة ثالثة، ويُسجَّل تسليم كل قناة", async () => {
    const managerId = await userId("manager");
    expect((await call("admin", `/admin/users/${managerId}`, "PATCH", { email: "manager@example.invalid" })).status).toBe(200);
    // البريد اختياري: لا يصل حتى يفعّله صاحب الحساب
    const channels = (await call("manager", "/notifications/channels")).body.channels;
    expect(channels).toEqual(expect.arrayContaining([{ id: "email", enabled: false }, { id: "sms_test", enabled: true }]));
    expect((await call("manager", "/notifications/channels/email", "PUT", { enabled: true })).status).toBe(200);

    const b = await boot("sup.anaqib");
    const circle = b.circles[0]!;
    const r = await call("sup.anaqib", "/weeks", "PUT", command(b, circle.id));
    expect(r.status).toBe(200);
    await settle();

    const inbox = (await call("manager", "/notifications")).body.items;
    expect(inbox[0]).toMatchObject({ kind: "week_submitted", title: `رُفع أسبوع ${circle.name}` });
    expect(mails).toEqual([expect.objectContaining({
      to: "manager@example.invalid", subject: `رُفع أسبوع ${circle.name}`,
      text: expect.stringContaining(`https://example.invalid/app/#/report/week/${circle.id}/${WEEK}`),
    })]);
    expect(sms.some((n) => n.userId === managerId && n.kind === "week_submitted")).toBe(true);
    const deliveries = await db.query<{ channel: string; status: string }>(
      "select channel, status from notification_deliveries where notification_id = $1 order by channel", [inbox[0].id]);
    expect(deliveries).toEqual([{ channel: "email", status: "sent" }, { channel: "sms_test", status: "sent" }]);
  });

  it("إطفاء قناة يوقفها لصاحبه وحده، والصندوق باقٍ", async () => {
    expect((await call("sup.dhayah", "/notifications/channels/sms_test", "PUT", { enabled: false })).status).toBe(200);
    expect((await call("sup.dhayah", "/notifications/channels/fax", "PUT", { enabled: true })).status).toBe(400);
    sms.length = 0;
    const branch = (await db.query<{ id: number }>("select id from branches where name = 'ضية'"))[0]!.id;
    const r = await call("manager", "/reminders", "POST", { branchId: branch, weekStart: WEEK });
    expect(r.status).toBe(200);
    await settle();
    expect((await call("sup.dhayah", "/notifications")).body.items[0].kind).toBe("upload_reminder");
    expect(sms.filter((n) => n.kind === "upload_reminder")).toEqual([]);
    // ولوحة المتابعة تقرأ وقت التذكير من مرجع الحدث، لا من نص المفتاح
    const dash = (await call("manager", `/dashboard?week=${WEEK}`)).body;
    expect(dash.branches.find((x: any) => x.id === branch).remindedAt).toBeTruthy();
  });
});

// ─── سيناريو 2 ───────────────────────────────────────────────────
describe("سيناريو 2: منح إذن أو سحبه دون تعديل الشيفرة", () => {
  it("سحب «الإحصاء» من مشرف يمنعه فوراً، وإعادته ترجعه", async () => {
    const id = await userId("sup.anaqib");
    expect((await call("sup.anaqib", "/insights")).status).toBe(200);
    expect((await call("admin", `/admin/users/${id}/permissions`, "PUT", { overrides: [{ permission: "insights.view", effect: "revoke" }] })).status).toBe(200);
    expect((await call("sup.anaqib", "/insights")).status).toBe(403);
    expect((await call("sup.anaqib", "/me")).body.user.permissions).not.toContain("insights.view");
    expect((await call("admin", `/admin/users/${id}/permissions`, "PUT", { overrides: [] })).status).toBe(200);
    expect((await call("sup.anaqib", "/insights")).status).toBe(200);
  });

  it("منح مشرف إذن «التذكير» يفتح له المسار، دون تغيير دوره", async () => {
    const id = await userId("sup.anaqib");
    const branch = (await db.query<{ id: number }>("select id from branches where name = 'العراري'"))[0]!.id;
    expect((await call("sup.anaqib", "/reminders", "POST", { branchId: branch, weekStart: WEEK })).status).toBe(403);
    await call("admin", `/admin/users/${id}/permissions`, "PUT", { overrides: [{ permission: "followup.remind", effect: "grant" }] });
    expect((await call("sup.anaqib", "/reminders", "POST", { branchId: branch, weekStart: WEEK })).status).not.toBe(403);
    expect((await call("admin", "/admin/users")).body.users.find((u: any) => u.id === id)).toMatchObject({
      role: "supervisor", overrides: [{ permission: "followup.remind", effect: "grant" }],
    });
    await call("admin", `/admin/users/${id}/permissions`, "PUT", { overrides: [] });
  });

  it("لا يدير الأذونات إلا صاحب إذنها، ولا إذن مجهول", async () => {
    expect((await call("manager", `/admin/users/${await userId("sup.anaqib")}/permissions`, "PUT", { overrides: [] })).status).toBe(403);
    expect((await call("admin", `/admin/users/${await userId("sup.anaqib")}/permissions`, "PUT",
      { overrides: [{ permission: "everything.all", effect: "grant" }] })).status).toBe(400);
  });
});

// ─── سيناريو 3 ───────────────────────────────────────────────────
describe("سيناريو 3: دور جديد بالبيانات، دون كسر الأدوار القائمة", () => {
  it("«معلم»: يرى فرعه ويحلل، ولا يرفع كشفاً ولا يستلم سجلات الإدخال", async () => {
    const r = await call("admin", "/admin/roles/teacher", "PUT",
      { label: "معلم", workspace: "supervisor", scope: "circles", permissions: ["insights.view"] });
    expect(r.status).toBe(200);
    const anaqib = (await db.query<{ id: number }>("select id from branches where name = 'عناقب'"))[0]!.id;
    const circle = (await db.query<{ id: number }>(
      "select c.id from circles c where c.branch_id = $1 order by c.id limit 1", [anaqib],
    ))[0]!;
    // نطاق المعلم حلقي؛ «واحد للفرع» قاعدة المشرف وحده
    expect((await call("admin", "/admin/users", "POST", {
      username: "teacher.anaqib", displayName: "معلم عناقب", role: "teacher", password: PASSWORD, circleIds: [circle.id],
    })).status).toBe(200);
    await login("teacher.anaqib");
    expect((await call("teacher.anaqib", "/me")).body.user).toMatchObject({
      role: "teacher", roleLabel: "معلم", workspace: "supervisor", permissions: ["insights.view"], branchIds: [anaqib],
    });
    const b = await boot("teacher.anaqib");
    expect(b.branches.map((x) => x.id)).toEqual([anaqib]);
    expect(b.records).toEqual([]);
    expect((await call("teacher.anaqib", "/insights")).status).toBe(200);
    const supervisorBoot = await boot("sup.anaqib");
    const outsideCircle = supervisorBoot.circles.find((item) => !b.circles.some((mine) => mine.id === item.id))!;
    expect((await call("teacher.anaqib", "/weeks", "PUT", command(supervisorBoot, outsideCircle.id))).status).toBe(403);
    // والمشرف كما كان
    expect((await call("sup.anaqib", "/me")).body.user.permissions).toContain("week.submit");
  });

  it("«مشرف اختبارات» بإذن قرار التعديل: يصله طلب التعديل، ويقرره، دون تعديل وحدة الأسبوع", async () => {
    expect((await call("admin", "/admin/roles/exam_supervisor", "PUT",
      { label: "مشرف الاختبارات", workspace: "manager", scope: "all", permissions: ["week.edit.decide"] })).status).toBe(200);
    expect((await call("admin", "/admin/users", "POST",
      { username: "exams", displayName: "مشرف الاختبارات", role: "exam_supervisor", password: PASSWORD })).status).toBe(200);
    await login("exams");
    const b = await boot("sup.anaqib");
    const circle = b.circles[1]!;
    expect((await call("sup.anaqib", "/weeks", "PUT", command(b, circle.id))).status).toBe(200);
    const req = await call("sup.anaqib", `/weeks/${circle.id}/${WEEK}/edit-request`, "POST", { fields: ["hifz"] });
    expect(req.status).toBe(200);
    await settle();
    expect((await call("exams", "/notifications")).body.items[0]).toMatchObject({ kind: "edit_requested", title: `طلب تعديل كشف ${circle.name}` });
    expect((await call("exams", "/monthly/waiting")).status).toBe(403);
    expect((await call("exams", `/edit-requests/${req.body.submission.editRequest.id}/decide`, "POST", { allow: false })).status).toBe(200);
  });

  it("دور بنطاق «كل الفروع» لا تُسند إليه فروع، ولا يبقى المركز بلا من يدير الصلاحيات", async () => {
    const anaqib = (await db.query<{ id: number }>("select id from branches where name = 'عناقب'"))[0]!.id;
    expect((await call("admin", `/admin/users/${await userId("exams")}`, "PATCH", { branchIds: [anaqib] })).status).toBe(400);
    expect((await call("admin", "/admin/roles/admin", "PUT", { label: "مسؤول النظام", permissions: ["admin.users"] })).status).toBe(409);
    expect((await call("admin", "/admin/roles", "GET")).body.roles.find((r: any) => r.code === "admin").permissions).toContain("access.manage");
    // «دور جديد» برمز قائم لا يكتب فوقه
    const r = await call("admin", "/admin/roles/teacher", "PUT", { label: "آخر", workspace: "manager", scope: "all", permissions: [], create: true });
    expect(r.status).toBe(409);
    expect((await call("admin", "/admin/roles")).body.roles.find((x: any) => x.code === "teacher")).toMatchObject({ label: "معلم", accounts: 1 });
  });
});

// ─── سيناريو 4 ───────────────────────────────────────────────────
describe("سيناريو 4: وحدات الموضع ومحوّل تخزينه", () => {
  it("الجدول المرجعي position_units مطابق لسجل الوحدات في الحزمة", async () => {
    const rows = await db.query<{ code: string; max_n: number; has_ayahs: boolean }>("select code, max_n, has_ayahs from position_units order by code");
    expect(rows).toEqual([...UNIT_CODES].sort().map((u) => ({ code: u, max_n: unitMax(u), has_ayahs: unitHasAyahs(u) })));
  });

  it("المحوّل: ما يُكتب يُقرأ كما هو، بأي اسم مستعار", async () => {
    for (const r of [{ unit: "surah" as const, from: 2, to: 2, fromAyah: 10, toAyah: 25 }, { unit: "juz" as const, from: 3, to: 5 }, null]) {
      const [row] = await db.query(`select ${positionSelect("x", "hifz", "p")} from (select $1::text as hifz_unit, $2::smallint as hifz_from,
        $3::smallint as hifz_to, $4::smallint as hifz_from_ayah, $5::smallint as hifz_to_ayah) x`, positionValues(r, "hifz"));
      expect(readPosition(row!, "p")).toEqual(r);
    }
  });

  it("القاعدة ترفض وحدة غير مسجلة، وموضعاً خارج حد وحدته", async () => {
    const [s] = await db.query<{ id: number; student_id: number }>("select submission_id as id, student_id from weekly_records limit 1");
    await expect(db.query("update weekly_records set hifz_unit = 'unregistered' where submission_id = $1 and student_id = $2", [s!.id, s!.student_id])).rejects.toThrow();
    await expect(db.query("update weekly_records set hifz_unit = 'juz', hifz_from = 1, hifz_to = 31, hifz_from_ayah = null, hifz_to_ayah = null where submission_id = $1 and student_id = $2", [s!.id, s!.student_id]))
      .rejects.toThrow(/خارج حدود وحدته/);
  });
});
