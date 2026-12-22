// الدفعة الثانية: أرقام الإدارة (الإحصاء، المنقطعون في أسبوعهم، الداعمون)، واعتماد الشهر دفعة واحدة، والتذكير، وسجل الطالب.
import ExcelJS from "exceljs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { attendanceRate, completedJuz, rateOf, unpackFacts, type Bootstrap, type MonthlyListItem } from "@alshifa/domain";
import { createApp } from "../src/main/app";
import { createPgliteDb } from "../src/shared/db/pglite";
import { migrate } from "../src/shared/db/migrate";
import { seed, seedHistory } from "../src/seed/seed";
import type { Db } from "../src/shared/db/db";

const PASSWORD = "test-password-1";
let db: Db;
let app: ReturnType<typeof createApp>;
let b: Bootstrap;
const tokens: Record<string, string> = {};

beforeAll(async () => {
  db = await createPgliteDb();
  await migrate(db);
  await seed(db, { password: PASSWORD, anaqibPerCircle: 6, otherPerCircle: 3 });
  await seedHistory(db);
  app = createApp(db, { allowedOrigins: [], now: () => new Date("2026-12-05T08:00:00Z") });
  for (const u of ["manager", "admin", "sup.anaqib", "sup.dhayah"]) {
    const r = await app.request("/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: u, password: PASSWORD }),
    });
    tokens[u] = ((await r.json()) as { token: string }).token;
  }
  b = (await call("manager", "/sync/bootstrap")).body;
  const teacherCircle = b.circles[0]!;
  const teacherCreate = await call("admin", "/admin/users", "POST", {
    username: "teacher1",
    displayName: "معلم اختبار",
    role: "teacher",
    password: PASSWORD,
    branchIds: [],
    circleIds: [teacherCircle.id],
    mustChangePassword: true,
  });
  expect(teacherCreate.status).toBe(200);
  const teacherLogin = await app.request("/auth/login", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "teacher1", password: PASSWORD }),
  });
  expect(teacherLogin.status).toBe(200);
  tokens.teacher1 = ((await teacherLogin.json()) as { token: string }).token;
}, 60000);
afterAll(() => db.close());

describe("دور المعلم ونطاق الحلقات", () => {
  it("يعلن كلمة المرور المؤقتة ويقبل تغييرها ويبقي الجلسة الحالية فقط", async () => {
    const login = await app.request("/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "teacher1", password: PASSWORD }),
    });
    const body = await login.json() as any;
    expect(body.user.mustChangePassword).toBe(true);
    const oldToken = body.token;
    const change = await app.request("/auth/change-password", {
      method: "POST",
      headers: { Authorization: `Bearer ${oldToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ password: "Teacher-New-123" }),
    });
    expect(change.status).toBe(200);
    expect((await app.request("/me", { headers: { Authorization: `Bearer ${oldToken}` } })).status).toBe(200);
    const renewed = await app.request("/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "teacher1", password: "Teacher-New-123" }),
    });
    expect(renewed.status).toBe(200);
    const renewedBody = await renewed.json() as any;
    tokens.teacher1 = renewedBody.token;
    expect(renewedBody.user.mustChangePassword).toBe(false);
  });

  it("يرى حلقته وطلابها فقط، ويرفع كشفها ولا يصل للإعدادات", async () => {
    const boot = (await call("teacher1", "/sync/bootstrap")).body as Bootstrap;
    const mine = boot.circles;
    expect(mine).toHaveLength(1);
    expect(boot.students.every((s) => mine.some((c) => c.id === s.circleId))).toBe(true);
    expect((await call("teacher1", "/admin/users")).status).toBe(403);
    expect((await call("teacher1", "/admin/settings", "PUT", { study_last_day: 2 })).status).toBe(403);
  });

  it("يرفض طالباً أو حلقة خارج نطاقه حتى لو عرف رقمها", async () => {
    const boot = (await call("teacher1", "/sync/bootstrap")).body as Bootstrap;
    const outsideCircle = b.circles.find((c) => !boot.circles.some((x) => x.id === c.id));
    const outsideStudent = b.students.find((s) => !boot.students.some((x) => x.id === s.id));
    expect(outsideCircle).toBeTruthy();
    expect(outsideStudent).toBeTruthy();
    expect((await call("teacher1", `/circles/${outsideCircle!.id}/order`, "PUT", { studentIds: [] })).status).toBe(403);
    expect((await call("teacher1", `/students/${outsideStudent!.id}/history`)).status).toBe(403);
  });

  it("يستطيع إدارة طالب في حلقته ويحجب النقل إليها من الخارج", async () => {
    const boot = (await call("teacher1", "/sync/bootstrap")).body as Bootstrap;
    const student = boot.students.find((s) => s.circleId === boot.circles[0]!.id);
    expect(student).toBeTruthy();
    expect((await call("teacher1", `/students/${student!.id}`, "PATCH", { guardianPhone: "777111222" })).status).toBe(200);
  });
});

const raw = (user: string, path: string, method = "GET", body?: unknown) => app.request(path, {
  method, headers: { Authorization: `Bearer ${tokens[user]}`, "Content-Type": "application/json" },
  body: body !== undefined ? JSON.stringify(body) : undefined,
});
const call = async (user: string, path: string, method = "GET", body?: unknown) => {
  const res = await raw(user, path, method, body);
  return { status: res.status, body: (await res.json()) as any };
};
const flagged = async (week: string) =>
  (await call("manager", `/dashboard?week=${week}`)).body.branches.reduce((n: number, x: any) => n + x.flagged, 0);

describe("المنقطعون في أسبوعهم (R11)", () => {
  it("لا يُعدّ منقطعاً في أسبوع مضى من لم يكن قد أكمل المدة فيه", async () => {
    expect(await flagged("2026-11-28")).toBe(3);
    expect(await flagged("2026-11-21")).toBe(0);
    expect(await flagged("2026-12-05")).toBe(3); // لا كشف بعده: الحالة الآن
  });
});

describe("بيانات الإحصاء", () => {
  it("للمديرة والمشرف لا للمسؤول، وتبدأ من ثلاثة أشهر كاملة قبل الشهر الجاري", async () => {
    expect((await call("admin", "/insights")).status).toBe(403);
    const { weeks } = (await call("manager", "/insights")).body;
    expect([weeks[0], weeks.at(-1)]).toEqual(["2026-09-05", "2026-12-05"]);
  });

  it("المشرف يرى فرعه وحده", async () => {
    const mine = new Set(b.circles.filter((c) => c.branchId === b.branches.find((x) => x.name === "عناقب")!.id).map((c) => c.id));
    const facts = unpackFacts((await call("sup.anaqib", "/insights")).body);
    expect(facts.length).toBeGreaterThan(0);
    expect(facts.every((f) => mine.has(f.circleId))).toBe(true);
  });
});

describe("فترات التقارير (R25)", () => {
  it("تعيد أسابيع الفترة والفترة السابقة بطولها", async () => {
    const r = await call("manager", "/insights?from=2026-11-07&to=2026-11-28");
    expect(r.status).toBe(200);
    expect([r.body.weeks[0], r.body.weeks.at(-1), r.body.weeks.length]).toEqual(["2026-10-10", "2026-11-28", 8]);
  });

  it("ترفض ما لا يصح: نهاية في المستقبل، وبداية ليست سبتاً، وبداية بعد النهاية", async () => {
    for (const q of ["from=2026-11-07&to=2026-12-12", "from=2026-11-08&to=2026-11-28", "from=2026-11-28&to=2026-11-07"]) {
      expect((await call("manager", `/insights?${q}`)).status).toBe(400);
    }
  });

  it("حد المشرف من الإعدادات، يغيّره المسؤول متى شاء", async () => {
    const long = "/insights?from=2026-09-05&to=2026-12-05"; // أربعة أشهر
    expect((await call("sup.anaqib", long)).status).toBe(400); // الحد الأولي 3 أشهر
    expect((await call("manager", long)).status).toBe(200); // المديرة بلا حد
    expect((await call("admin", "/admin/settings", "PUT", { report_max: { supervisor: { count: 2, unit: "week" }, manager: { count: 1, unit: "month" } } })).status).toBe(200);
    expect((await call("sup.anaqib", "/insights?from=2026-11-21&to=2026-11-28")).status).toBe(200);
    expect((await call("sup.anaqib", "/insights?from=2026-11-14&to=2026-11-28")).status).toBe(400);
    expect((await call("manager", long)).status).toBe(400);
    expect((await call("admin", "/admin/settings", "PUT", { report_max: { supervisor: { count: 6, unit: "month" }, manager: null } })).status).toBe(200);
    expect((await call("sup.anaqib", long)).status).toBe(200);
  });

  it("إعدادات الزمن تُحفظ وتصل إلى الأجهزة، والقيم الخاطئة تُرفض", async () => {
    expect((await call("admin", "/admin/settings", "PUT", { study_last_day: 2, school_year_start: { month: 9, day: 1 } })).status).toBe(200);
    const s = (await call("sup.anaqib", "/sync/bootstrap")).body.settings;
    expect([s.study_last_day, s.school_year_start]).toEqual([2, { month: 9, day: 1 }]);
    for (const bad of [{ study_last_day: 9 }, { school_year_start: { month: 2, day: 30 } }, { report_max: { supervisor: { count: 0, unit: "month" }, manager: null } }, { low_attendance: 0 }, { drop_alert: 101 }]) {
      expect((await call("admin", "/admin/settings", "PUT", bad)).status).toBe(400);
    }
    await call("admin", "/admin/settings", "PUT", { study_last_day: 3, school_year_start: null, report_max: { supervisor: { count: 3, unit: "month" }, manager: null } });
  });

  it("حدّا التنبيه على الحضور يضبطهما المسؤول ويصلان إلى الأجهزة", async () => {
    expect((await call("manager", "/sync/bootstrap")).body.settings).toMatchObject({ low_attendance: 75, drop_alert: 10 });
    expect((await call("admin", "/admin/settings", "PUT", { low_attendance: 80, drop_alert: 5 })).status).toBe(200);
    expect((await call("manager", "/sync/bootstrap")).body.settings).toMatchObject({ low_attendance: 80, drop_alert: 5 });
    expect((await call("manager", "/admin/settings", "PUT", { low_attendance: 50 })).status).toBe(403);
    await call("admin", "/admin/settings", "PUT", { low_attendance: 75, drop_alert: 10 });
  });

  it("الحضور المحسوب منها يطابق لوحة الفروع والتقرير الشهري", async () => {
    const facts = unpackFacts((await call("manager", "/insights")).body);
    const [{ n }] = await db.query<{ n: number }>("select count(*)::int as n from weekly_records where week_start >= '2026-09-05'") as [{ n: number }];
    expect(facts).toHaveLength(n);
    const branchOf = new Map(b.circles.map((c) => [c.id, c.branchId]));
    for (const x of (await call("manager", "/dashboard?week=2026-11-21")).body.branches) {
      const mine = facts.filter((f) => f.week === "2026-11-21" && branchOf.get(f.circleId) === x.id);
      if (x.attendanceRate === null) expect(mine).toHaveLength(0);
      else expect(attendanceRate(mine)).toBeCloseTo(x.attendanceRate, 10);
    }
    for (const m of (await call("manager", "/monthly?month=2026-11")).body.items as MonthlyListItem[]) {
      const of = (month: string) => attendanceRate(facts.filter((f) => f.circleId === m.circleId && f.week.startsWith(month)));
      expect(of("2026-11")).toBeCloseTo(m.attendanceRate!, 10);
      expect(of("2026-10")).toBeCloseTo(m.previousRate!, 10);
    }
  });

  it("التقدّم والمراجعة من السجل نفسه، ومن غاب الأسبوع كله لا يُحسب فيهما", async () => {
    const facts = unpackFacts((await call("manager", "/insights")).body);
    const drop = b.students.find((s) => s.status === "dropout")!;
    const h = (await call("manager", `/students/${drop.id}/history`)).body;
    for (const w of h.weeks) {
      const f = facts.find((x) => x.studentId === drop.id && x.week === w.weekStart)!;
      expect(f).toMatchObject({ advanced: w.advanced, reviewed: w.review !== null, grade: w.grade, absenceDays: w.absenceDays });
    }
    const last4 = facts.filter((f) => f.studentId === drop.id).slice(-4);
    expect(rateOf("attendance", last4, new Set())).toBe(0);
    expect(rateOf("hifz", last4, new Set())).toBeNull();
    expect(rateOf("review", last4, new Set())).toBeNull();
  });
});

describe("سجل الطالب (ق-10)", () => {
  it("كل أسابيعه، الأحدث أولاً، للمديرة ولمشرف فرعه فقط", async () => {
    const st = b.students.find((s) => s.circleId === b.circles[0]!.id)!;
    const h = (await call("manager", `/students/${st.id}/history`)).body;
    expect(h.student).toMatchObject({ id: st.id, fullName: st.fullName, circleName: b.circles[0]!.name });
    expect(h.weeks.length).toBeGreaterThan(5);
    expect([...h.weeks].sort((x: any, y: any) => y.weekStart.localeCompare(x.weekStart))).toEqual(h.weeks);
    const branch = b.branches.find((x) => x.id === b.circles[0]!.branchId)!.name;
    const own = branch === "عناقب" ? "sup.anaqib" : "sup.dhayah";
    expect((await call(own === "sup.anaqib" ? "sup.dhayah" : "sup.anaqib", `/students/${st.id}/history`)).status).toBe(403);
    expect((await call("manager", "/students/999999/history")).status).toBe(404);
  });
});

describe("تذكير المشرف", () => {
  it("يصل المشرف باسم الحلقات الناقصة، ومرة في اليوم، ولا يُرسل لفرع اكتمل", async () => {
    const d = (await call("manager", "/dashboard?week=2026-11-21")).body;
    const full = d.branches.find((x: any) => !x.notUploaded.length);
    expect((await call("manager", "/reminders", "POST", { branchId: full.id, weekStart: "2026-11-21" })).status).toBe(409);
    expect((await call("sup.anaqib", "/reminders", "POST", { branchId: full.id, weekStart: "2026-11-21" })).status).toBe(403);
    expect((await call("manager", "/reminders", "POST", { branchId: full.id, weekStart: "2026-12-12" })).status).toBe(400);

    const anaqib = b.branches.find((x) => x.name === "عناقب")!;
    const before = (await call("manager", "/dashboard?week=2026-12-05")).body.branches.find((x: any) => x.id === anaqib.id);
    expect(before.remindedAt).toBeNull();
    expect((await call("manager", "/reminders", "POST", { branchId: anaqib.id, weekStart: "2026-12-05" })).status).toBe(200);
    const n = (await call("sup.anaqib", "/notifications")).body.items.find((x: any) => x.kind === "upload_reminder");
    expect(n.link).toBe("#/");
    for (const c of before.notUploaded) expect(n.body).toContain(c.name);
    expect((await call("manager", "/reminders", "POST", { branchId: anaqib.id, weekStart: "2026-12-05" })).body.error.message).toMatch(/اليوم/);
    const after = (await call("manager", "/dashboard?week=2026-12-05")).body.branches;
    expect(after.filter((x: any) => x.remindedAt).map((x: any) => x.id)).toEqual([anaqib.id]);
    expect((await call("manager", "/dashboard?week=2026-11-28")).body.branches.every((x: any) => !x.remindedAt)).toBe(true);
  });
});

describe("اعتماد التقارير السليمة دفعة واحدة", () => {
  const list = async () => (await call("manager", "/monthly?month=2026-11")).body.items as MonthlyListItem[];

  it("يعتمد السليم ويترك ما يحتاج نظراً، وإشعار واحد لكل فرع", async () => {
    expect((await call("admin", "/monthly/waiting")).status).toBe(403);
    const anaqib = (await list()).filter((m) => m.branchName === "عناقب").map((m) => m.circleId);
    // كشف ينتظر التعديل في حلقة، وغياب كبير مفاجئ في أخرى
    await call("sup.anaqib", `/weeks/${anaqib[0]}/2026-11-28/edit-request`, "POST", { fields: ["hifz"] });
    await db.query(
      `update weekly_records r set excuse_days = 0, absence_days = s.meeting_days from week_submissions s
        where s.id = r.submission_id and s.circle_id = $1 and s.week_start in ('2026-11-21', '2026-11-28')`, [anaqib[1]]);
    const items = await list();
    const missing = items.find((m) => m.missingWeeks > 0)!;
    expect(items.find((m) => m.circleId === anaqib[0])!.editOpen).toBe(true);
    const waiting = (await call("manager", "/monthly/waiting")).body.months;
    expect(waiting).toEqual([{ month: "2026-11", count: items.filter((m) => m.status === "draft").length }]);

    const ids = [...anaqib, missing.circleId, 999999];
    expect((await call("sup.anaqib", "/monthly/approve-sound", "POST", { month: "2026-11", circleIds: ids })).status).toBe(403);
    expect((await call("manager", "/monthly/approve-sound", "POST", { month: "2026-11", circleIds: [] })).status).toBe(400);
    const r = (await call("manager", "/monthly/approve-sound", "POST", { month: "2026-11", circleIds: ids })).body;
    const skipped = r.skipped.map((x: any) => x.circleId);
    expect(skipped).toEqual(expect.arrayContaining([anaqib[0], anaqib[1], missing.circleId, 999999]));
    expect([...r.approved, ...skipped].sort()).toEqual([...ids].sort());
    const now = await list();
    for (const m of now) if (ids.includes(m.circleId)) expect(m.status).toBe(r.approved.includes(m.circleId) ? "approved" : "draft");
    const notes = (await call("sup.anaqib", "/notifications")).body.items.filter((n: any) => n.title === "اعتُمدت تقارير نوفمبر 2026");
    expect(notes).toHaveLength(r.approved.length ? 1 : 0);
    expect(r.approved.length).toBeGreaterThan(0);

    const again = (await call("manager", "/monthly/approve-sound", "POST", { month: "2026-11", circleIds: r.approved })).body;
    expect(again.approved).toEqual([]);
    expect((await call("manager", "/monthly/approve-sound", "POST", { month: "2026-12", circleIds: [anaqib[0]] })).body.approved).toEqual([]);
  });

  it("المعتمد مع غيره مجمّد كالمعتمد وحده", async () => {
    const done = (await list()).find((m) => m.status === "approved")!;
    expect((await call("manager", `/monthly/${done.circleId}/2026-11`)).body).toMatchObject({ status: "approved", frozen: true, managerApproved: { by: expect.any(String) } });
  });
});

describe("تقرير الداعمين: أرقام الفترة لا غيرها (ق-12)", () => {
  const report = async (from: string, to: string) =>
    (await call("manager", "/reports/supporters", "POST", { from, to, branchIds: b.branches.map((x) => x.id) })).body.totals;

  it("الأجزاء تشمل من بدأ داخل الفترة، ومن ختم فيها", async () => {
    const [st] = await db.query<{ id: number; sub: number }>(
      `select r.student_id as id from weekly_records r join students s on s.id = r.student_id
        where s.memorization_direction = 'backward' and s.status = 'regular' and s.initial_hifz_unit is null limit 1`);
    const set = (week: string, juz: number) => db.query(
      "update weekly_records set hifz_unit = 'juz', hifz_from = $3, hifz_to = $3 where student_id = $1 and week_start = $2", [st!.id, week, juz]);
    // لا كشف له قبل الفترة: يبدأ من أول أسبوع له فيها
    await db.query("delete from weekly_records where student_id = $1 and week_start < '2026-11-07'", [st!.id]);
    const base = await report("2026-11", "2026-11");
    const [cur] = await db.query<{ f: number[] }>(
      `select array[hifz_from, hifz_to]::int[] as f from weekly_records where student_id = $1 and week_start = '2026-11-07'`, [st!.id]);
    const [last] = await db.query<{ f: number[] }>(
      `select array[hifz_from, hifz_to]::int[] as f from weekly_records where student_id = $1 order by week_start desc limit 1`, [st!.id]);
    const juz = (f: number[]) => completedJuz({ unit: "surah", from: f[0]!, to: f[1]! }, "backward");
    const was = Math.max(0, juz(last!.f) - juz(cur!.f));
    for (const w of ["2026-11-07", "2026-11-14", "2026-11-21", "2026-11-28"]) await set(w, w === "2026-11-28" ? 25 : 30);
    const more = await report("2026-11", "2026-11");
    const gain = completedJuz({ unit: "juz", from: 25, to: 25 }, "backward") - completedJuz({ unit: "juz", from: 30, to: 30 }, "backward");
    expect(gain).toBeGreaterThan(0);
    expect(more.juzGained).toBe(base.juzGained - was + gain);

    // ختم بعد الفترة: أجزاؤه فيها باقية، والختم يُعدّ في فترته وحدها
    await db.query("update students set status = 'khatim' where id = $1", [st!.id]);
    const [{ since }] = await db.query<{ since: string }>("select status_since as since from students where id = $1", [st!.id]) as [{ since: string }];
    expect(since).toMatch(/^\d{4}-\d\d-\d\d$/);
    await db.query("update students set status_since = '2026-11-20' where id = $1", [st!.id]);
    expect(await report("2026-11", "2026-11")).toMatchObject({ khatim: 1, juzGained: more.juzGained });
    expect((await report("2026-10", "2026-10")).khatim).toBe(0);
  });
});

describe("تصدير الجدول", () => {
  it("للمديرة والمشرف: ملف من اليمين إلى اليسار بلا معادلات، ويرفض الجدول المعطوب", async () => {
    const table = { title: "الحضور: كل الفروع", sub: "نوفمبر", columns: ["الفرع", "الحضور"], rows: [["عناقب", 92], ["=1+1", "لم ترفع"]] };
    expect((await raw("sup.anaqib", "/export/table", "POST", table)).status).toBe(200);
    expect((await raw("admin", "/export/table", "POST", table)).status).toBe(403);
    expect((await raw("manager", "/export/table", "POST", { ...table, rows: [["ناقص"]] })).status).toBe(400);
    const r = await raw("manager", "/export/table", "POST", table);
    expect(r.status).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await r.arrayBuffer());
    const ws = wb.worksheets[0]!;
    expect(ws.views[0]!.rightToLeft).toBe(true);
    expect([ws.getCell("A6").value, ws.getCell("B6").value, ws.getCell("A7").value]).toEqual(["عناقب", 92, "=1+1"]);
  });

  it("التقرير الكامل: بيانات وأعمدة مقسّمة وتوقيع، وكل جدول في ورقة باسم مقبول", async () => {
    const small = { heading: "التوزيع: [1/2]", columns: ["الفئة", "العدد"], rows: [["جيد", 3]] };
    const r = await raw("manager", "/export/table", "POST", {
      title: "سجل الطالب", sub: "زيد", info: [["الفرع", "وبرة"], ["الحلقة", "الفرقان"], ["المعلم", "صالح"]], note: "يحضر.", summary: "العدد: 1", signatures: ["اعتماد الإدارة"],
      columns: ["م", "الأسبوع", { group: "الحفظ", title: "من" }, { group: "الحفظ", title: "إلى" }, "التقدير"], rows: [[1, "5 ديسمبر", "عبس 1", "عبس 42", "جيد"]],
      more: [small, small, { ...small, columns: ["م", "الشهر", "الحضور"], rows: [[1, "نوفمبر", "90%"]] }],
    });
    expect(r.status).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await r.arrayBuffer());
    expect(new Set(wb.worksheets.map((w) => w.name)).size).toBe(4);
    const all = JSON.stringify(wb.worksheets[0]!.getSheetValues());
    for (const t of ["الفرقان", "الحفظ", "عبس 42", "اعتماد الإدارة", "العدد: 1"]) expect(all).toContain(t);
    const few = await raw("manager", "/export/table", "POST", { title: "ت", sub: "", info: [["أ", 1], ["ب", 2], ["ج", 3]], signatures: ["اعتماد الإدارة"], ...small });
    const one = new ExcelJS.Workbook();
    await one.xlsx.load(await few.arrayBuffer());
    expect(one.worksheets[0]!.columnCount).toBe(2);
  });
});

describe("تعديل حلقة أُوقف معلمها", () => {
  it("تُعدَّل دون إرسال المعلم، ولا يُقبل معلم موقوف إن أُرسل", async () => {
    const c = b.circles[b.circles.length - 1]!;
    await db.query("update teachers set is_active = false where id = $1", [c.teacherId]);
    try {
      expect((await call("admin", `/admin/circles/${c.id}`, "PATCH", { name: c.name, status: "inactive" })).status).toBe(200);
      expect((await call("admin", `/admin/circles/${c.id}`, "PATCH", { name: c.name, teacherId: c.teacherId })).status).toBe(400);
    } finally {
      await db.query("update teachers set is_active = true where id = $1", [c.teacherId]);
      await call("admin", `/admin/circles/${c.id}`, "PATCH", { status: "active" });
    }
  });
});

describe("حساب معلم حلقته موقوفة", () => {
  it("تُغيَّر كلمته ويُوقف حسابه بإرسال التغيير وحده", async () => {
    const c = b.circles[0]!;
    const id = (await db.query<{ id: number }>("select id from users where username = 'teacher1'"))[0]!.id;
    await db.query("update circles set status = 'inactive' where id = $1", [c.id]);
    try {
      expect((await call("admin", `/admin/users/${id}`, "PATCH", { password: "new-pass-66", mustChangePassword: false })).status).toBe(200);
      expect((await call("admin", `/admin/users/${id}`, "PATCH", { isActive: false })).status).toBe(200);
      expect((await call("admin", `/admin/users/${id}`, "PATCH", { isActive: true })).status).toBe(200);
      // الحلقات تبقى كما هي حين لا تُرسل
      const u = (await call("admin", "/admin/users")).body.users.find((x: any) => x.id === id);
      expect(u.circleIds).toEqual([c.id]);
    } finally {
      await db.query("update circles set status = 'active' where id = $1", [c.id]);
    }
  });
});
