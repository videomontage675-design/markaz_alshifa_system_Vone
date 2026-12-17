// مسح بيانات التجربة قبل البداية الموحدة: يُمسح ما رُفع للفرع التجريبي وما تفرّع عنه، ويبقى كل ما سواه.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/main/app";
import { createPgliteDb } from "../src/shared/db/pglite";
import { migrate } from "../src/shared/db/migrate";
import { seed, seedHistory } from "../src/seed/seed";
import { pilotReset } from "../src/ops/pilot-reset";
import type { Db } from "../src/shared/db/db";

const PASSWORD = "test-password-1";
const NOW = new Date("2026-12-05T08:00:00Z");
let db: Db, app: ReturnType<typeof createApp>;
let anaqib: number, other: number, auto: number, manual: number;
const tokens: Record<string, string> = {};

const n = async (sql: string, params: unknown[] = []) => (await db.query<{ n: number }>(`select count(*)::int as n ${sql}`, params))[0]!.n;
const call = async (user: string, path: string, method = "GET", body?: unknown) => {
  const res = await app.request(path, {
    method, headers: { Authorization: `Bearer ${tokens[user]}`, "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: (await res.json()) as any };
};
/** صورة لما يجب ألا يتغيّر أبداً */
const kept = async () => ({
  users: await n("from users"), circles: await n("from circles"), students: await n("from students"), teachers: await n("from teachers"),
  otherSubs: await n("from week_submissions s join circles c on c.id = s.circle_id where c.branch_id = $1", [other]),
  otherMonthly: await n("from monthly_reports m join circles c on c.id = m.circle_id where c.branch_id = $1", [other]),
});

beforeAll(async () => {
  db = await createPgliteDb();
  await migrate(db);
  await seed(db, { password: PASSWORD, anaqibPerCircle: 3, otherPerCircle: 2 });
  await seedHistory(db);
  app = createApp(db, { allowedOrigins: [], now: () => NOW });
  for (const u of ["manager", "sup.anaqib"]) {
    const r = await app.request("/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: u, password: PASSWORD }),
    });
    tokens[u] = ((await r.json()) as { token: string }).token;
  }
  const ids = (await db.query<{ id: number }>("select id from branches where name in ('عناقب', 'ضية') order by name = 'ضية'")).map((r) => r.id);
  anaqib = ids[0]!; other = ids[1]!;

  // ما تتركه التجربة: تقرير شهري، وطلب تعديل، وتنبيه، وطالبان منقطعان (أحدهما بالكشوف، والآخر بيد المشرف)، وفرع رسمي
  const [s1, s2] = (await db.query<{ id: number }>(
    "select st.id from students st join circles c on c.id = st.circle_id where c.branch_id = $1 and st.status = 'regular' order by st.id limit 2", [anaqib])).map((r) => r.id);
  auto = s1!; manual = s2!;
  await db.query("update students set status = 'dropout' where id = $1", [auto]);
  expect((await call("sup.anaqib", `/students/${manual}`, "PATCH", { status: "dropout" })).status).toBeLessThan(300);
  for (const b of [anaqib, other]) {
    await db.query(`insert into monthly_reports (circle_id, month, status)
                    select id, '2026-11', 'draft' from circles where branch_id = $1`, [b]);
  }
  const sub = (await db.query<{ id: number; revision: number }>(
    "select s.id, s.revision from week_submissions s join circles c on c.id = s.circle_id where c.branch_id = $1 limit 1", [anaqib]))[0]!;
  const sup = (await db.query<{ id: number }>("select id from users where username = 'sup.anaqib'"))[0]!.id;
  await db.query("insert into week_edit_requests (submission_id, revision, fields, requested_by) values ($1, $2, '{hifz}', $3)", [sub.id, sub.revision, sup]);
  await db.query("insert into notifications (user_id, kind, title, body) values ($1, 'week_submitted', 'كشف', 'رُفع')", [sup]);
  expect((await call("manager", `/branches/${anaqib}/official`, "PUT", { official: true })).status).toBe(200);
}, 120000);
afterAll(() => db.close());

describe("مسح بيانات التجربة", () => {
  it("العرض أولاً: يعدّ ما سيُمسح ولا يغيّر شيئاً", async () => {
    const before = await n("from week_submissions");
    const r = await pilotReset(db, { branch: "عناقب" });
    expect(r.applied).toBe(false);
    expect(r.counts.submissions).toBeGreaterThan(0);
    expect(r.counts.records).toBeGreaterThan(r.counts.submissions);
    expect(r.counts).toMatchObject({ editRequests: 1, dropoutsKept: 1 });
    expect(r.counts.dropoutsReset).toBeGreaterThanOrEqual(1);
    expect(r.counts.monthlyReports).toBeGreaterThan(0);
    expect(await n("from week_submissions")).toBe(before);
  });

  it("لا مسح دون كتابة اسم الفرع نفسه، ولا لفرع غير موجود", async () => {
    const before = await n("from week_submissions");
    await expect(pilotReset(db, { branch: "عناقب", apply: true })).rejects.toThrow("اكتب اسم الفرع");
    await expect(pilotReset(db, { branch: "عناقب", apply: true, confirm: "ضية" })).rejects.toThrow("اكتب اسم الفرع");
    await expect(pilotReset(db, { branch: "فرع لا يوجد" })).rejects.toThrow("لا فرع");
    expect(await n("from week_submissions")).toBe(before);
  });

  it("يمسح كشوف الفرع وما تفرّع عنها، ويُبقي كل ما سواها", async () => {
    const was = await kept();
    expect(was.otherSubs).toBeGreaterThan(0);
    const r = await pilotReset(db, { branch: String(anaqib), apply: true, confirm: "عناقب" });
    expect(r.applied).toBe(true);

    const inBranch = (t: string, col = "circle_id") => n(`from ${t} x join circles c on c.id = x.${col} where c.branch_id = $1`, [anaqib]);
    expect(await inBranch("week_submissions")).toBe(0);
    expect(await inBranch("monthly_reports")).toBe(0);
    expect(await n("from weekly_records r join students st on st.id = r.student_id join circles c on c.id = st.circle_id where c.branch_id = $1", [anaqib])).toBe(0);
    expect(await n("from week_edit_requests")).toBe(0);
    expect(await n("from notifications")).toBe(0);
    expect(await kept()).toEqual(was);

    // المنقطع بالكشوف يعود منتظماً، ومن جعله المشرف منقطعاً يبقى
    const status = async (id: number) => (await db.query<{ status: string }>("select status from students where id = $1", [id]))[0]!.status;
    expect(await status(auto)).toBe("regular");
    expect(await status(manual)).toBe("dropout");

    // يعود الفرع «لم يبدأ»، ويُسجَّل المسح
    expect(await db.query("select live_from, official_at, official_by from branches where id = $1", [anaqib]))
      .toEqual([{ live_from: null, official_at: null, official_by: null }]);
    const log = await db.query<{ details: Record<string, number> }>("select details from audit_log where action = 'pilot_reset' and entity_id = $1", [String(anaqib)]);
    expect(log).toHaveLength(1);
    expect(log[0]!.details.submissions).toBe(r.counts.submissions);
  });

  it("بعد المسح تختار المديرة أي بداية، والرفع يُرفض قبلها", async () => {
    // لا أسبوع مرفوع، فلا قيد على البداية: حتى سبت بعد أسابيع التجربة
    expect((await call("manager", `/branches/${anaqib}/launch`, "PUT", { liveFrom: "2027-01-02" })).status).toBe(200);
    const circle = (await db.query<{ id: number }>("select id from circles where branch_id = $1 limit 1", [anaqib]))[0]!.id;
    const r = await call("sup.anaqib", "/weeks", "PUT", { idempotencyKey: randomUUID(), circleId: circle, weekStart: "2026-12-05", meetingDays: 4, records: [] });
    expect(r.body.error.reason).toBe("WEEK_BEFORE_LAUNCH");
    // تشغيل ثانٍ لا يجد شيئاً يمسحه
    const again = await pilotReset(db, { branch: "عناقب" });
    expect(again.counts).toMatchObject({ submissions: 0, records: 0, editRequests: 0, monthlyReports: 0, dropoutsReset: 0 });
  });
});
