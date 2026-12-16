// أسبوع إطلاق الفرع (R27): المديرة تحدد بداية كل فرع وتغيّرها متى شاءت، ولا يُحسب الفرع ولا يُرفع له قبلها،
// وتعلن متى يصبح تقرير النظام هو الرسمي. بتاريخ ثابت: السبت 5 ديسمبر 2026، وكل الفروع بدأت في البذر من 3 أكتوبر.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Bootstrap } from "@alshifa/domain";
import { createApp } from "../src/main/app";
import { createPgliteDb } from "../src/shared/db/pglite";
import { migrate } from "../src/shared/db/migrate";
import { seed } from "../src/seed/seed";
import type { Db } from "../src/shared/db/db";

const PASSWORD = "test-password-1";
const NOW = new Date("2026-12-05T08:00:00Z");
const WEEK = "2026-12-05";
let db: Db, app: ReturnType<typeof createApp>, b: Bootstrap;
const tokens: Record<string, string> = {};

beforeAll(async () => {
  db = await createPgliteDb();
  await migrate(db);
  await seed(db, { password: PASSWORD, anaqibPerCircle: 2, otherPerCircle: 1 });
  app = createApp(db, { allowedOrigins: [], now: () => NOW });
  for (const u of ["manager", "admin", "sup.anaqib", "sup.dhayah"]) {
    const r = await app.request("/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: u, password: PASSWORD }),
    });
    tokens[u] = ((await r.json()) as { token: string }).token;
  }
  b = (await call("manager", "/sync/bootstrap")).body;
}, 60000);
afterAll(() => db.close());

const call = async (user: string, path: string, method = "GET", body?: unknown) => {
  const res = await app.request(path, {
    method, headers: { Authorization: `Bearer ${tokens[user]}`, "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: (await res.json()) as any };
};
const branch = (name: string) => b.branches.find((x) => x.name === name)!;
const circlesOf = (name: string) => b.circles.filter((c) => c.branchId === branch(name).id);
const launch = (name: string, liveFrom: string | null, user = "manager") =>
  call(user, `/branches/${branch(name).id}/launch`, "PUT", { liveFrom });
const official = (name: string, value: boolean, user = "manager") =>
  call(user, `/branches/${branch(name).id}/official`, "PUT", { official: value });
/** الرفع يُرفض قبل التحقق من الطلاب إن لم يبدأ الفرع، فيكفي أمر بلا سجلات. */
const upload = (sup: string, circleId: number, weekStart = WEEK) =>
  call(sup, "/weeks", "PUT", { idempotencyKey: randomUUID(), circleId, weekStart, meetingDays: 4, records: [] });
const notes = async (user: string) => (await call(user, "/notifications")).body.items as { kind: string; title: string }[];

describe("من يحدد البداية", () => {
  it("المديرة وحدها، وبسبت فقط", async () => {
    expect((await launch("عناقب", "2026-12-12", "admin")).status).toBe(403);
    expect((await launch("عناقب", "2026-12-12", "sup.anaqib")).status).toBe(403);
    expect((await official("عناقب", true, "admin")).status).toBe(403);
    expect((await launch("عناقب", "2026-12-13")).status).toBe(400); // أحد
    expect((await launch("عناقب", "غدا")).status).toBe(400);
    expect(branch("عناقب").liveFrom).toBe("2026-10-03");
  });
});

describe("فرع لم يبدأ", () => {
  it("تأجيل البداية: لا رفع قبلها، ولا يظهر في اللوحة ولا في التذكير، ويصل المشرف إشعار", async () => {
    const r = await launch("عناقب", "2026-12-12");
    expect(r.status).toBe(200);
    expect(r.body.branch).toMatchObject({ liveFrom: "2026-12-12", officialAt: null });

    const up = await upload("sup.anaqib", circlesOf("عناقب")[0]!.id);
    expect(up.status).toBe(409);
    expect(up.body.error.reason).toBe("WEEK_BEFORE_LAUNCH");
    expect(up.body.error.message).toContain("السبت 12/12/2026");

    const dash = (await call("manager", `/dashboard?week=${WEEK}`)).body;
    expect(dash.branches.map((x: any) => x.name)).not.toContain("عناقب");
    expect(dash.branches.length).toBe(b.branches.length - 1);
    expect((await call("manager", "/reminders", "POST", { branchId: branch("عناقب").id, weekStart: WEEK })).status).toBe(409);

    expect((await notes("sup.anaqib")).some((n) => n.kind === "branch_launch" && n.title.includes("12/12/2026"))).toBe(true);
    expect((await official("عناقب", true)).status).toBe(409); // لا يُعلن رسمياً قبل البداية
  });

  it("إلغاء الموعد: الفرع لم يبدأ، ورسالة الرفع تقول ذلك", async () => {
    expect((await launch("عناقب", null)).body.branch.liveFrom).toBeNull();
    const up = await upload("sup.anaqib", circlesOf("عناقب")[0]!.id);
    expect(up.body.error.reason).toBe("BRANCH_NOT_STARTED");
    const boot = (await call("sup.anaqib", "/sync/bootstrap")).body as Bootstrap;
    expect(boot.branches[0]).toMatchObject({ name: "عناقب", liveFrom: null });
  });
});

describe("أول شهر جزئي", () => {
  it("يُحسب الشهر من أسبوع البداية، فلا تُعدّ أسابيعه السابقة ناقصة", async () => {
    await launch("عناقب", "2026-11-14"); // أسابيع نوفمبر: 7، 14، 21، 28
    const items = (await call("manager", "/monthly?month=2026-11")).body.items as { branchName: string; missingWeeks: number }[];
    expect(new Set(items.filter((i) => i.branchName === "عناقب").map((i) => i.missingWeeks))).toEqual(new Set([3]));
    expect(new Set(items.filter((i) => i.branchName === "ضية").map((i) => i.missingWeeks))).toEqual(new Set([4]));

    const m = (await call("manager", `/monthly/${circlesOf("عناقب")[0]!.id}/2026-11`)).body;
    expect(m.report.weeks).toEqual(["2026-11-14", "2026-11-21", "2026-11-28"]);
  });

  it("فرع بدأ بعد الشهر لا تقارير له فيه", async () => {
    await launch("عناقب", WEEK);
    const items = (await call("manager", "/monthly?month=2026-11")).body.items as { branchName: string }[];
    expect(items.some((i) => i.branchName === "عناقب")).toBe(false);
    expect(items.some((i) => i.branchName === "ضية")).toBe(true);
  });
});

describe("ما رُفع لا يختفي", () => {
  it("تُقدَّم البداية دائماً، ولا تُؤخَّر بعد أسبوع مرفوع، ولا تُلغى", async () => {
    await launch("عناقب", "2026-11-14");
    const [sup] = await db.query<{ id: number }>("select id from users where username = 'sup.anaqib'");
    await db.query(
      `insert into week_submissions (circle_id, week_start, meeting_days, idempotency_key, submitted_by)
       values ($1, '2026-11-21', 4, gen_random_uuid(), $2)`, [circlesOf("عناقب")[0]!.id, sup!.id]);

    const later = await launch("عناقب", "2026-11-28");
    expect(later.status).toBe(409);
    expect(later.body.error.message).toContain("21/11/2026");
    expect((await launch("عناقب", null)).status).toBe(409);
    expect((await launch("عناقب", "2026-11-21")).status).toBe(200); // حتى أول أسبوع مرفوع
    expect((await launch("عناقب", "2026-10-03")).status).toBe(200);
  });
});

describe("تقرير النظام رسمي", () => {
  it("تعلنه المديرة بعد البداية، ويصل المشرف إشعار، ولها أن تعيده إلى المقارنة", async () => {
    const on = await official("ضية", true);
    expect(on.status).toBe(200);
    expect(on.body.branch.officialAt).not.toBeNull();
    expect((await notes("sup.dhayah")).some((n) => n.kind === "branch_official" && n.title.includes("الرسمي"))).toBe(true);

    expect((await official("ضية", false)).body.branch.officialAt).toBeNull();
    expect((await notes("sup.dhayah")).some((n) => n.title.includes("مرحلة المقارنة"))).toBe(true);
  });

  it("تأجيل البداية إلى ما بعد الأسبوع الجاري يعيد الفرع إلى ما قبل البداية", async () => {
    await official("ضية", true);
    expect((await launch("ضية", "2026-12-19")).body.branch).toMatchObject({ liveFrom: "2026-12-19", officialAt: null });
  });

  it("كل تغيير في سجل التدقيق", async () => {
    const [a] = await db.query<{ n: number }>(
      "select count(*)::int as n from audit_log where entity = 'branch' and action in ('branch_launch', 'branch_official', 'branch_comparing')");
    expect(a!.n).toBeGreaterThanOrEqual(8);
  });
});
