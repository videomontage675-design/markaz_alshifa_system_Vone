// اختبارات المسارات الكاملة (م1–م4) على قاعدة PGlite في الذاكرة، بتاريخ ثابت: السبت 5 ديسمبر 2026.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { prefillEntry, type Bootstrap, type StoredRecord, type WeekCommand } from "@alshifa/domain";
import { createApp } from "../src/main/app";
import { createPgliteDb } from "../src/shared/db/pglite";
import { migrate } from "../src/shared/db/migrate";
import { seed, seedHistory } from "../src/seed/seed";
import type { Db } from "../src/shared/db/db";

const PASSWORD = "test-password-1";
const NOW = new Date("2026-12-05T08:00:00Z");
const WEEK = "2026-12-05";
let db: Db;
let app: ReturnType<typeof createApp>;
const tokens: Record<string, string> = {};

beforeAll(async () => {
  db = await createPgliteDb();
  await migrate(db);
  await seed(db, { password: PASSWORD, anaqibPerCircle: 6, otherPerCircle: 3 });
  await seedHistory(db);
  app = createApp(db, { allowedOrigins: [], now: () => NOW });
  for (const u of ["manager", "admin", "sup.anaqib", "sup.dhayah", "sup.wadi"]) {
    const r = await app.request("/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: u, password: PASSWORD }),
    });
    tokens[u] = ((await r.json()) as { token: string }).token;
  }
}, 60000);
afterAll(() => db.close());

const call = async (user: string, path: string, method = "GET", body?: unknown) => {
  const res = await app.request(path, {
    method,
    headers: { Authorization: `Bearer ${tokens[user]}`, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const ct = res.headers.get("Content-Type") ?? "";
  return { status: res.status, body: (ct.includes("json") ? await res.json() : await res.arrayBuffer()) as any, headers: res.headers };
};
const boot = async (user: string) => (await call(user, "/sync/bootstrap")).body as Bootstrap;
const uuid = () => crypto.randomUUID();
/** الكشف يُقفل عند رفعه (R16): المشرف يطلب فتحه والمديرة توافق (R20). */
async function reopen(user: string, circleId: number, week = WEEK) {
  const r = await call(user, `/weeks/${circleId}/${week}/edit-request`, "POST", { fields: ["attendance"] });
  expect((await call("manager", `/edit-requests/${r.body.submission.editRequest.id}/decide`, "POST", { allow: true })).status).toBe(200);
}

/** أمر أسبوع معبأ من الأسبوع السابق، كما يُعدّه الجوال (ق-03). */
function prefilledCommand(b: Bootstrap, circleId: number, week = WEEK): WeekCommand {
  const circle = b.circles.find((c) => c.id === circleId)!;
  const students = b.students.filter((s) => s.circleId === circleId && (s.status === "regular" || s.status === "dropout"));
  return {
    idempotencyKey: uuid(), circleId, weekStart: week, meetingDays: circle.meetingDays,
    records: students.map((s) => {
      const prev = b.records.filter((r) => r.studentId === s.id && r.weekStart < week)
        .sort((x, y) => y.weekStart.localeCompare(x.weekStart))[0];
      return { studentId: s.id, ...prefillEntry(prev, s.direction, s.baseline) };
    }),
  };
}

describe("التاريخ الوهمي وبيانات الجهاز (ADR-0003)", () => {
  it("المشرف يستلم آخر 4 أسابيع لكل طالب، والمديرة لا تستلم سجلات", async () => {
    const sup = await boot("sup.anaqib");
    expect(sup.records.length).toBeGreaterThan(0);
    const perStudent = new Map<number, number>();
    for (const r of sup.records) perStudent.set(r.studentId, (perStudent.get(r.studentId) ?? 0) + 1);
    expect(Math.max(...perStudent.values())).toBe(4);
    expect(sup.submissions.every((s) => sup.circles.some((c) => c.id === s.circleId))).toBe(true);
    expect((await boot("manager")).records).toEqual([]);
  });
});

describe("رفع الأسبوع (ق-03، ق-05، ق-06، ق-07، R12)", () => {
  let b: Bootstrap;
  let circleId: number;
  beforeAll(async () => {
    b = await boot("sup.anaqib");
    circleId = b.circles[0]!.id;
  });

  it("يرفع الأسبوع المعبأ، وتستلم المديرة إشعاراً بالفرع والحلقة ونسبة الحضور", async () => {
    const cmd = prefilledCommand(b, circleId);
    const r = await call("sup.anaqib", "/weeks", "PUT", cmd);
    expect(r.status).toBe(200);
    expect(r.body.duplicate).toBe(false);
    expect(r.body.submission).toMatchObject({ circleId, weekStart: WEEK, revision: 1, attendanceRate: 1 });
    expect(r.body.records).toHaveLength(cmd.records.length);
    const n = (await call("manager", "/notifications")).body.items[0];
    expect(n.kind).toBe("week_submitted");
    expect(n.body).toContain("عناقب");
    expect(n.body).toContain("100%");
  });

  it("الأمر نفسه إن وصل مرتين لا يُنفَّذ مرتين (دون تكرار)", async () => {
    const cmd = prefilledCommand(b, b.circles[1]!.id);
    const first = await call("sup.anaqib", "/weeks", "PUT", cmd);
    const again = await call("sup.anaqib", "/weeks", "PUT", cmd);
    expect(again.status).toBe(200);
    expect(again.body.duplicate).toBe(true);
    expect(again.body.submission.revision).toBe(first.body.submission.revision);
  });

  it("بعد الموافقة: الرفع الثاني يستبدل الأول، والأمر القديم المتأخر لا يعيد الكتابة فوقه", async () => {
    const old = prefilledCommand(b, circleId);
    const changed = { ...prefilledCommand(b, circleId) };
    changed.records = changed.records.map((r, i) => (i === 0 ? { ...r, absenceDays: 1 } : r));
    await reopen("sup.anaqib", circleId);
    const r2 = await call("sup.anaqib", "/weeks", "PUT", changed);
    expect(r2.body.submission.revision).toBe(2);
    expect(r2.body.records.find((x: StoredRecord) => x.studentId === changed.records[0]!.studentId).absenceDays).toBe(1);
    const count = await db.query<{ n: number }>(
      "select count(*)::int as n from weekly_records r join week_submissions s on s.id = r.submission_id where s.circle_id = $1 and s.week_start = $2",
      [circleId, WEEK]);
    expect(count[0]!.n).toBe(changed.records.length); // استبدال لا تكرار
    // رفع ثالث، ثم يصل الأمر الثاني متأخراً (إعادة إرسال من الطابور): لا يكتب فوق الثالث
    await reopen("sup.anaqib", circleId);
    await call("sup.anaqib", "/weeks", "PUT", old);
    const replay = await call("sup.anaqib", "/weeks", "PUT", changed);
    expect(replay.body.duplicate).toBe(true);
    expect(replay.body.submission.revision).toBe(3);
  });

  it("يرفض الأسبوع كله إن كان فيه خطأ، ويذكر الطالب والسبب بالعربية", async () => {
    const cmd = prefilledCommand(b, b.circles[2]!.id);
    cmd.records[1] = { ...cmd.records[1]!, absenceDays: 9 };
    const r = await call("sup.anaqib", "/weeks", "PUT", cmd);
    expect(r.status).toBe(422);
    expect(r.body.error.details[0].studentId).toBe(cmd.records[1]!.studentId);
    expect(r.body.error.details[0].message).toMatch(/أكبر من أيام انعقاد الحلقة/);
  });

  it("تراجع الحفظ يحتاج تأكيداً، ويُقبل بعده (R8)", async () => {
    const cmd = prefilledCommand(b, b.circles[2]!.id);
    const s = b.students.find((x) => x.id === cmd.records[0]!.studentId)!;
    const h = cmd.records[0]!.hifz!;
    // تراجع: عكس اتجاه الطالب
    cmd.records[0] = { ...cmd.records[0]!, hifz: s.direction === "backward" ? { ...h, from: Math.min(114, h.from + 2), to: Math.min(114, h.from + 2) } : { ...h, from: 1, to: 1 } };
    expect((await call("sup.anaqib", "/weeks", "PUT", cmd)).status).toBe(422);
    cmd.records[0] = { ...cmd.records[0]!, regressionConfirmed: true };
    expect((await call("sup.anaqib", "/weeks", "PUT", { ...cmd, idempotencyKey: uuid() })).status).toBe(200);
  });

  it("الصلاحيات: مشرف فرع آخر والمديرة لا يرفعان أسبوع عناقب", async () => {
    const cmd = prefilledCommand(b, circleId);
    expect((await call("sup.dhayah", "/weeks", "PUT", cmd)).status).toBe(403);
    expect((await call("manager", "/weeks", "PUT", { ...cmd, idempotencyKey: uuid() })).status).toBe(403);
  });

  it("قائمة الطلاب المختلفة، والأسبوع المقبل، يُرفضان", async () => {
    const cmd = prefilledCommand(b, b.circles[3]!.id);
    const r = await call("sup.anaqib", "/weeks", "PUT", { ...cmd, records: cmd.records.slice(1) });
    expect(r.body.error.reason).toBe("WEEK_STUDENTS_MISMATCH");
    expect((await call("sup.anaqib", "/weeks", "PUT", { ...prefilledCommand(b, circleId, "2026-12-12") })).status).toBe(400);
  });

  it("R16: أسبوع من شهر معتمد مقفل", async () => {
    const r = await call("sup.anaqib", "/weeks", "PUT", prefilledCommand(b, circleId, "2026-10-31"));
    expect(r.status).toBe(409);
    expect(r.body.error.message).toMatch(/مقفل/);
  });
});

describe("المنقطع (ق-09، R11)", () => {
  it("بلوغ المدة ينبّه المشرف والمديرة باسم الطالب وجوال ولي أمره، والحضور يعيده منتظماً", async () => {
    const b = await boot("sup.dhayah");
    const circleId = b.circles[0]!.id;
    expect((await call("admin", "/admin/settings", "PUT", { dropout_weeks: 1 })).status).toBe(200);
    const cmd = prefilledCommand(b, circleId);
    cmd.records[0] = { ...cmd.records[0]!, absenceDays: cmd.meetingDays };
    expect((await call("sup.dhayah", "/weeks", "PUT", cmd)).status).toBe(200);
    const st = b.students.find((s) => s.id === cmd.records[0]!.studentId)!;
    const sup = (await call("sup.dhayah", "/notifications")).body.items.find((n: any) => n.kind === "dropout");
    expect(sup.title).toContain(st.fullName);
    expect(sup.body).toContain(st.guardianPhone!);
    const mgr = (await call("manager", "/notifications")).body.items;
    expect(mgr.some((n: any) => n.kind === "dropout" && n.title.includes(st.fullName))).toBe(true);
    expect((await boot("sup.dhayah")).students.find((s) => s.id === st.id)!.status).toBe("dropout");
    // إعادة رفع الأسبوع نفسه لا تكرر التنبيه
    await reopen("sup.dhayah", circleId);
    expect((await call("sup.dhayah", "/weeks", "PUT", { ...cmd, idempotencyKey: uuid() })).status).toBe(200);
    const again = (await call("sup.dhayah", "/notifications")).body.items.filter((n: any) => n.kind === "dropout" && n.title.includes(st.fullName));
    expect(again).toHaveLength(1);
    // الحضور يعيده منتظماً
    const back = prefilledCommand(await boot("sup.dhayah"), circleId);
    await reopen("sup.dhayah", circleId);
    expect((await call("sup.dhayah", "/weeks", "PUT", back)).status).toBe(200);
    expect((await boot("sup.dhayah")).students.find((s) => s.id === st.id)!.status).toBe("regular");
    await call("admin", "/admin/settings", "PUT", { dropout_weeks: 4 });
  });
});

describe("لوحة الفروع (ق-08)", () => {
  it("كل فرع: الطلاب، والحضور، والمنبَّه عنهم، والحلقات التي لم ترفع", async () => {
    const d = (await call("manager", "/dashboard?week=2026-11-21")).body;
    expect(d.branches).toHaveLength(8);
    const missing = d.branches.flatMap((x: any) => x.notUploaded);
    expect(missing.length).toBe(2); // الأسبوعان الناقصان في البذر
    const anaqib = d.branches.find((x: any) => x.name === "عناقب");
    expect(anaqib.students).toBe(24);
    expect(anaqib.attendanceRate).toBeGreaterThan(0.5);
    const last = (await call("manager", "/dashboard?week=2026-11-28")).body;
    expect(last.branches.reduce((n: number, x: any) => n + x.flagged, 0)).toBeGreaterThanOrEqual(1);
  });
  it("R9: الأسبوع الذي لم يُرفع فيه شيء يظهر «لم ترفع» لا «صفر»", async () => {
    const d = (await call("manager", "/dashboard?week=2026-09-26")).body;
    expect(d.branches.every((x: any) => x.attendanceRate === null && x.notUploaded.length === x.circles)).toBe(true);
  });
  it("المشرف يرى فروعه فقط", async () => {
    const d = (await call("sup.wadi", "/dashboard")).body;
    expect(d.branches.map((x: any) => x.name).sort()).toEqual(["العين", "الوادي", "وبرة"].sort());
  });
});

describe("التقرير الشهري واعتماده (ق-11، R16)", () => {
  let circleId: number;
  beforeAll(async () => { circleId = (await boot("sup.anaqib")).circles[3]!.id; });

  it("أكتوبر معتمد ومجمّد", async () => {
    const m = (await call("sup.anaqib", `/monthly/${circleId}/2026-10`)).body;
    expect(m).toMatchObject({ status: "approved", frozen: true });
    expect(m.report.rows.length).toBeGreaterThan(0);
    expect(m.report.rows[0].fullName).toBeTruthy();
  });
  it("لا يُعتمد شهر لم ينتهِ", async () => {
    expect((await call("manager", `/monthly/${circleId}/2026-12/approve`, "POST")).status).toBe(409);
  });
  it("المشرف ومسؤول النظام لا يعتمدان، والمديرة تعيد بملاحظة أو تعتمد مباشرة فيُقفل الشهر (R21)", async () => {
    expect((await call("sup.anaqib", `/monthly/${circleId}/2026-11/approve`, "POST")).status).toBe(403);
    expect((await call("admin", `/monthly/${circleId}/2026-11/approve`, "POST")).status).toBe(403);
    let r = await call("manager", `/monthly/${circleId}/2026-11/return`, "POST", { note: "راجع غياب الأسبوع الثاني" });
    expect(r.body).toMatchObject({ status: "returned", returned: { note: "راجع غياب الأسبوع الثاني" } });
    expect((await call("sup.anaqib", "/notifications")).body.items[0].kind).toBe("monthly_returned");
    r = await call("manager", `/monthly/${circleId}/2026-11/approve`, "POST");
    expect(r.body).toMatchObject({ status: "approved", frozen: true });
    const locked = await call("sup.anaqib", "/weeks", "PUT", prefilledCommand(await boot("sup.anaqib"), circleId, "2026-11-28"));
    expect(locked.status).toBe(409);
  });
  it("القائمة تبيّن الأسابيع الناقصة", async () => {
    const items = (await call("manager", "/monthly?month=2026-11")).body.items;
    expect(items.filter((i: any) => i.missingWeeks > 0)).toHaveLength(2);
  });
  it("التصدير إلى Excel", async () => {
    const r = await call("sup.anaqib", `/monthly/${circleId}/2026-11/export.xlsx`);
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Disposition")).toContain("UTF-8''");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(r.body);
    expect(wb.worksheets[0]!.getCell("A3").value).toContain("نوفمبر 2026");
  });
});

describe("تقرير الداعمين (ق-12، أ-9)", () => {
  it("أرقام مجمّعة فقط: لا اسم طالب ولا رقمه", async () => {
    const all = (await boot("manager"));
    const r = await call("manager", "/reports/supporters", "POST", { from: "2026-10", to: "2026-11", branchIds: all.branches.map((x) => x.id) });
    expect(r.status).toBe(200);
    expect(r.body.totals.students).toBeGreaterThan(0);
    expect(r.body.totals.attendanceRate).toBeGreaterThan(0.5);
    expect(r.body.totals.avgCompletedJuz).toBeGreaterThan(0);
    const text = JSON.stringify(r.body);
    for (const s of all.students) {
      expect(text).not.toContain(s.fullName);
      expect(text).not.toContain(`"${s.id}"`);
    }
  });
  it("المشرف لا ينشئ تقرير الداعمين", async () => {
    expect((await call("sup.anaqib", "/reports/supporters", "POST", { from: "2026-10", to: "2026-11", branchIds: [1] })).status).toBe(403);
  });
});

describe("قالب Excel (ق-04)", () => {
  const upload = async (user: string, path: string, data: ArrayBuffer, fields: Record<string, string> = {}) => {
    const form = new FormData();
    form.append("file", new File([data], "week.xlsx"));
    for (const [k, v] of Object.entries(fields)) form.append(k, v);
    const res = await app.request(path, { method: "POST", headers: { Authorization: `Bearer ${tokens[user]}` }, body: form });
    return { status: res.status, body: (await res.json()) as any };
  };

  it("القالب معبأ ومقفل وبقوائم، ورفعه كما هو يحفظ الأسبوع كما لو أُدخل من الواجهة", async () => {
    const b = await boot("sup.wadi");
    const circleId = b.circles[0]!.id;
    const t = await call("sup.wadi", `/weeks/${circleId}/${WEEK}/template.xlsx`);
    expect(t.status).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(t.body);
    const ws = wb.getWorksheet("الأسبوع")!;
    expect(ws.views[0]!.rightToLeft).toBe(true);
    expect(ws.getCell("K10").value).toBe(b.students.find((s) => s.circleId === circleId)!.id);
    expect(ws.getCell("C10").protection?.locked).toBe(false);
    expect(ws.getCell("I10").dataValidation?.type).toBe("list");
    expect([ws.getCell("E8").value, ws.getCell("E9").value, ws.getCell("F9").value]).toEqual(["الحفظ", "من", "إلى"]);
    expect(ws.getImages()).toHaveLength(1);
    expect(ws.getColumn(11).hidden).toBe(true);
    const r = await upload("sup.wadi", `/weeks/${circleId}/${WEEK}/import`, t.body, { final: "1" });
    expect(r.status).toBe(200);
    expect(r.body.submission.weekStart).toBe(WEEK);
    const src = await db.query<{ source: string }>("select source from week_submissions where circle_id = $1 and week_start = $2", [circleId, WEEK]);
    expect(src[0]!.source).toBe("excel");
  });

  it("كل خطأ يظهر برقم السطر وسببه، ولا يُحفظ شيء", async () => {
    const b = await boot("sup.wadi");
    const circleId = b.circles[1]!.id;
    const t = await call("sup.wadi", `/weeks/${circleId}/${WEEK}/template.xlsx`);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(t.body);
    const ws = wb.getWorksheet("الأسبوع")!;
    ws.getCell("C11").value = 9;
    ws.getCell("E10").value = "سورة غير موجودة";
    ws.getCell("I12").value = "ممتاز";
    const r = await upload("sup.wadi", `/weeks/${circleId}/${WEEK}/import`, await wb.xlsx.writeBuffer() as ArrayBuffer);
    expect(r.status).toBe(422);
    const msgs = r.body.error.details.map((d: any) => d.message).join("\n");
    expect(msgs).toMatch(/السطر 10: «سورة غير موجودة»/);
    expect(msgs).toMatch(/السطر 11: .*أيام انعقاد/);
    expect(msgs).toMatch(/السطر 12: التقدير «ممتاز»/);
    const none = await db.query("select 1 from week_submissions where circle_id = $1 and week_start = $2", [circleId, WEEK]);
    expect(none).toHaveLength(0);
  });

  it("ملف ليس قالباً يُرفض برسالة واضحة", async () => {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("x").getCell("A1").value = "شيء";
    const b = await boot("sup.wadi");
    const r = await upload("sup.wadi", `/weeks/${b.circles[1]!.id}/${WEEK}/import`, await wb.xlsx.writeBuffer() as ArrayBuffer);
    expect(r.status).toBe(400);
    expect(r.body.error.message).toMatch(/ليس قالب أسبوع/);
  });
});

describe("الكشوف الأولى والإعداد (ق-01، ق-02)", () => {
  it("للفرع مشرف واحد: لا يُربط بثانٍ حتى يُزال من الأول، وللمشرف أكثر من فرع", async () => {
    const users = (await call("admin", "/admin/users")).body.users;
    const wadi = users.find((u: any) => u.username === "sup.wadi");
    const arari = users.find((u: any) => u.username === "sup.arari");
    const set = (u: any, branchIds: number[]) => call("admin", `/admin/users/${u.id}`, "PATCH", { branchIds });
    const moved = wadi.branchIds[0];
    expect(wadi.branchIds.length).toBeGreaterThan(1);

    const r = await set(arari, [...arari.branchIds, moved]);
    expect(r.status).toBe(409);
    expect(r.body.error.message).toContain(wadi.displayName);
    const after = (await call("admin", "/admin/users")).body.users;
    expect(after.find((u: any) => u.id === arari.id).branchIds).toEqual(arari.branchIds);
    // والقاعدة نفسها ترفض
    await expect(db.query("insert into user_branches (user_id, branch_id) values ($1, $2)", [arari.id, moved]))
      .rejects.toThrow(/user_branches_one_per_branch/);

    // بعد إزالته من الأول يُقبل، ثم نعيد الحال
    expect((await set(wadi, wadi.branchIds.slice(1))).status).toBe(200);
    expect((await set(arari, [...arari.branchIds, moved])).status).toBe(200);
    expect((await set(arari, arari.branchIds)).status).toBe(200);
    expect((await set(wadi, wadi.branchIds)).status).toBe(200);
  });

  it("فرع تاسع بلا تعديل تقني: يظهر لمشرفه وللإدارة فقط", async () => {
    const br = (await call("admin", "/admin/branches", "POST", { name: "السرور الجديد" })).body;
    const users = (await call("admin", "/admin/users")).body.users;
    const dhayah = users.find((u: any) => u.username === "sup.dhayah");
    await call("admin", `/admin/users/${dhayah.id}`, "PATCH", { branchIds: [...dhayah.branchIds, br.id] });
    const t = (await call("admin", "/admin/teachers", "POST", { fullName: "الأستاذ سالم أحمد", branchId: br.id })).body;
    const c = await call("admin", "/admin/circles", "POST", { branchId: br.id, teacherId: t.id, name: "حلقة الفجر", gender: "male", meetingDays: 4 });
    expect(c.status).toBe(200);
    // تسجيل دخول جديد يحمل النطاق الجديد
    const login = await app.request("/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "sup.dhayah", password: PASSWORD }) });
    tokens["sup.dhayah"] = ((await login.json()) as any).token;
    expect((await boot("sup.dhayah")).branches.map((x) => x.name)).toContain("السرور الجديد");
    expect((await boot("sup.anaqib")).branches.map((x) => x.name)).not.toContain("السرور الجديد");
    expect((await call("sup.anaqib", "/admin/branches", "POST", { name: "x" })).status).toBe(403);
  });

  it("رفع كشف: رقم فريد لكل طالب، والتكرار لا يُحفظ حتى يؤكَّد، والحفظ غير المفهوم يُعرض", async () => {
    const b = await boot("admin");
    const circle = b.circles.find((c) => b.branches.find((x) => x.id === c.branchId)!.name === "عناقب")!;
    const existing = b.students.find((s) => s.circleId === circle.id)!;
    const t = await call("admin", `/admin/roster/${circle.id}/template.xlsx`);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(t.body);
    const ws = wb.getWorksheet("الكشف")!;
    const rows = [
      ["حمزة علي سالم الاختباري", 2015, "000111222", "", "من الناس", "من النبأ إلى الناس"],
      [existing.fullName, 2014, "", "", "", "الملك"],
      ["زيد عمر خالد الاختباري", 2016, "", "", "من البقرة", "نصف البقرة"],
    ];
    rows.forEach((r, i) => { ws.getRow(8 + i).values = r; });
    const form = new FormData();
    form.append("file", new File([await wb.xlsx.writeBuffer() as ArrayBuffer], "r.xlsx"));
    const prev = await app.request(`/admin/roster/${circle.id}/preview`, { method: "POST", headers: { Authorization: `Bearer ${tokens.admin}` }, body: form });
    const p = ((await prev.json()) as any).rows;
    expect(p).toHaveLength(3);
    expect(p[0]).toMatchObject({ hifz: { unit: "surah", from: 78, to: 114 }, direction: "backward", errors: [], duplicateOf: null });
    expect(p[1].duplicateOf).toBe(existing.id);
    expect(p[2].errors.join()).toMatch(/لم يُفهم الحفظ «نصف البقرة»/);

    const commitRows = p.map((x: any) => ({ ...x, hifz: undefined, baseline: x.row === 10 ? { unit: "surah", from: 2, to: 2 } : x.hifz }));
    const refused = await call("admin", `/admin/roster/${circle.id}/commit`, "POST", { rows: commitRows });
    expect(refused.status).toBe(409);
    const ok = await call("admin", `/admin/roster/${circle.id}/commit`, "POST", { rows: commitRows.map((x: any) => ({ ...x, confirmDuplicate: true })) });
    expect(ok.status).toBe(200);
    expect(new Set(ok.body.ids).size).toBe(3);
    const after = await boot("admin");
    const added = after.students.filter((s) => ok.body.ids.includes(s.id));
    expect(added[0]!.baseline).toEqual({ unit: "surah", from: 78, to: 114 });
  });

  it("إضافة طالب ونقله بسجله (ق-10، R3)", async () => {
    const b = await boot("sup.anaqib");
    const [c1, c2] = b.circles;
    const dup = await call("sup.anaqib", "/students", "POST", {
      circleId: c1!.id, fullName: b.students.find((s) => s.circleId === c1!.id)!.fullName, direction: "backward",
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error.duplicateOf).toBeTypeOf("number");
    const st = b.students.find((s) => s.circleId === c1!.id && s.status === "regular")!;
    const before = await db.query<{ n: number }>("select count(*)::int as n from weekly_records where student_id = $1", [st.id]);
    expect((await call("sup.anaqib", `/students/${st.id}/transfer`, "POST", { toCircleId: c2!.id })).status).toBe(200);
    const after = await boot("sup.anaqib");
    expect(after.students.find((s) => s.id === st.id)!.circleId).toBe(c2!.id);
    expect(after.records.filter((r) => r.studentId === st.id).length).toBeGreaterThan(0);
    const still = await db.query<{ n: number }>("select count(*)::int as n from weekly_records where student_id = $1", [st.id]);
    expect(still[0]!.n).toBe(before[0]!.n);
    const tr = await db.query("select transferred_on from student_transfers where student_id = $1", [st.id]);
    expect(tr).toHaveLength(1);
  });
});
