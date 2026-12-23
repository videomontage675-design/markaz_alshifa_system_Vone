import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/main/app";
import { createPgliteDb } from "../src/shared/db/pglite";
import { migrate } from "../src/shared/db/migrate";
import { seed } from "../src/seed/seed";
import type { Db } from "../src/shared/db/db";

const PASSWORD = "test-password-1";
let db: Db;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  db = await createPgliteDb(); // في الذاكرة
  await migrate(db);
  await seed(db, { password: PASSWORD, anaqibPerCircle: 5, otherPerCircle: 2 });
  app = createApp(db, { allowedOrigins: ["http://localhost:5173"] });
}, 120000);
afterAll(() => db.close());

async function login(username: string, password = PASSWORD) {
  const res = await app.request("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  return { status: res.status, body: (await res.json()) as any };
}
const get = (path: string, token: string) => app.request(path, { headers: { Authorization: `Bearer ${token}` } });

describe("الترحيلات (ن-3)", () => {
  it("تُطبَّق مرة واحدة فقط", async () => {
    expect(await migrate(db)).toEqual([]);
  });
});

describe("الدخول والجلسات (ADR-0006)", () => {
  it("يدخل بكلمة المرور الصحيحة ويعيد المستخدم", async () => {
    const r = await login("manager");
    expect(r.status).toBe(200);
    expect(r.body.token).toBeTypeOf("string");
    expect(r.body.user).toMatchObject({ role: "manager", branchIds: null });
  });
  it("يرفض كلمة المرور الخاطئة والحساب غير الموجود بالرسالة نفسها", async () => {
    const a = await login("manager", "wrong-password");
    const b = await login("nobody", "wrong-password");
    expect(a.status).toBe(401);
    expect(a.body.error.message).toBe("اسم المستخدم أو كلمة المرور غير صحيحة.");
    expect(b.body.error.message).toBe(a.body.error.message);
  });
  it("لا وصول دون جلسة، والخروج يبطل الجلسة", async () => {
    expect((await get("/me", "")).status).toBe(401);
    const { body } = await login("admin");
    expect((await get("/me", body.token)).status).toBe(200);
    await app.request("/auth/logout", { method: "POST", headers: { Authorization: `Bearer ${body.token}` } });
    expect((await get("/me", body.token)).status).toBe(401);
  });
});

describe("نطاق الفروع (§3، م غ-06)", () => {
  it("مشرف عناقب يرى فرعه وحلقاته وطلابه فقط", async () => {
    const { body } = await login("sup.anaqib");
    const data = (await (await get("/sync/bootstrap", body.token)).json()) as any;
    expect(data.branches.map((b: any) => b.name)).toEqual(["عناقب"]);
    expect(data.circles).toHaveLength(4);
    const circleIds = new Set(data.circles.map((c: any) => c.id));
    expect(data.students.every((s: any) => circleIds.has(s.circleId))).toBe(true);
    expect(data.students).toHaveLength(20);
  });
  it("مشرف ثلاثة فروع يرى فروعه الثلاثة (§2)", async () => {
    const { body } = await login("sup.wadi");
    const data = (await (await get("/sync/bootstrap", body.token)).json()) as any;
    expect(data.branches.map((b: any) => b.name).sort()).toEqual(["العين", "الوادي", "وبرة"].sort());
  });
  it("المشرف لا يفتح فرع غيره، والمديرة ترى الكل", async () => {
    const sup = (await login("sup.anaqib")).body;
    const mgr = (await login("manager")).body;
    const all = (await (await get("/sync/bootstrap", mgr.token)).json()) as any;
    expect(all.branches).toHaveLength(8);
    const other = all.branches.find((b: any) => b.name === "ضية");
    expect((await get(`/branches/${other.id}`, sup.token)).status).toBe(403);
    expect((await get(`/branches/${other.id}`, mgr.token)).status).toBe(200);
  });
});

describe("قيود قاعدة البيانات: خط الدفاع الأخير", () => {
  it("R4: لا يُحذف سجل طالب", async () => {
    await expect(db.query("delete from students where id = 1001")).rejects.toThrow(/R4/);
  });
  it("R17: بداية الأسبوع سبت فقط", async () => {
    const insert = (week: string, key: string) => db.query(
      `insert into week_submissions (circle_id, week_start, meeting_days, idempotency_key, submitted_by)
       values ((select min(id) from circles), $1, 4, $2, (select id from users where username = 'sup.anaqib'))`,
      [week, key],
    );
    await expect(insert("2026-12-06", "00000000-0000-4000-8000-000000000001")).rejects.toThrow();
    await expect(insert("2026-12-05", "00000000-0000-4000-8000-000000000002")).resolves.toBeDefined();
  });
  it("R6 + R19: الغياب والعذر لا يتجاوزان أيام الانعقاد المحفوظة في الأسبوع", async () => {
    const rec = (absence: number) => db.query(
      `insert into weekly_records (submission_id, student_id, week_start, absence_days, excuse_days,
                                   hifz_unit, hifz_from, hifz_to, grade)
       select ws.id, st.id, ws.week_start, $1, 1, 'surah', 78, 80, 'good'
         from week_submissions ws join students st on st.circle_id = ws.circle_id
        where ws.week_start = '2026-12-05' order by st.id limit 1`,
      [absence],
    );
    await expect(rec(4)).rejects.toThrow(/أيام انعقاد/);
    await expect(rec(3)).resolves.toBeDefined();
  });
  it("R7: «إلى» لا يسبق «من»، والسورة ضمن 114", async () => {
    const bad = db.query(
      `insert into weekly_records (submission_id, student_id, week_start, absence_days, excuse_days,
                                   hifz_unit, hifz_from, hifz_to, grade)
       select ws.id, st.id, ws.week_start, 0, 0, 'surah', 90, 80, 'good'
         from week_submissions ws join students st on st.circle_id = ws.circle_id
        where ws.week_start = '2026-12-05' order by st.id desc limit 1`,
    );
    await expect(bad).rejects.toThrow();
  });
  it("لا تُربط الفروع إلا بدور نطاقه الفروع المسندة (كان: المشرف وحده)", async () => {
    await expect(db.query(
      "insert into user_branches (user_id, branch_id) values ((select id from users where username='manager'), 1)",
    )).rejects.toThrow(/الفروع المسندة/);
  });
});
