// تاريخ الالتحاق (17 ديسمبر 2026): يوم الإضافة افتراضاً، ويعدّله المشرف. والكشف الأول من ملف ليس قالب النظام:
// لا يُفقد أول طالب في ملف بلا عناوين، ولا يُتجاهل تاريخ غير صحيح بصمت.
import ExcelJS from "exceljs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { todayAtCenter, type Bootstrap } from "@alshifa/domain";
import { createApp } from "../src/main/app";
import { createPgliteDb } from "../src/shared/db/pglite";
import { migrate } from "../src/shared/db/migrate";
import { seed } from "../src/seed/seed";
import type { Db } from "../src/shared/db/db";

const PASSWORD = "test-password-1";
let db: Db, app: ReturnType<typeof createApp>;
const tokens: Record<string, string> = {};
const call = async (user: string, path: string, method = "GET", body?: unknown) => {
  const res = await app.request(path, {
    method, headers: { Authorization: `Bearer ${tokens[user]}`, "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: (await res.json()) as any };
};
const boot = async (user: string) => (await call(user, "/sync/bootstrap")).body as Bootstrap;
const tomorrow = () => new Date(Date.parse(`${todayAtCenter()}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);

beforeAll(async () => {
  db = await createPgliteDb();
  await migrate(db);
  await seed(db, { password: PASSWORD, anaqibPerCircle: 1, otherPerCircle: 1 });
  app = createApp(db, { allowedOrigins: [] });
  for (const u of ["admin", "manager", "sup.anaqib"]) {
    const r = await app.request("/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: u, password: PASSWORD }) });
    tokens[u] = ((await r.json()) as any).token;
  }
}, 120000);
afterAll(() => db.close());

describe("تاريخ الالتحاق", () => {
  it("دونه = يوم الإضافة، ومعه = ما اختاره المشرف، وبعد اليوم يُرفض", async () => {
    const circleId = (await boot("sup.anaqib")).circles[0]!.id;
    const base = { circleId, birthYear: 2015, direction: "backward" };
    const a = await call("sup.anaqib", "/students", "POST", { ...base, fullName: "سالم علي أحمد الوهمي" });
    const b = await call("sup.anaqib", "/students", "POST", { ...base, fullName: "ياسر علي أحمد الوهمي", enrolledOn: "2024-09-01" });
    expect((await call("sup.anaqib", "/students", "POST", { ...base, fullName: "عمر علي أحمد الوهمي", enrolledOn: tomorrow() })).status).toBe(400);
    const s = (await boot("sup.anaqib")).students;
    expect(s.find((x) => x.id === a.body.id)!.enrolledOn).toBe(todayAtCenter());
    expect(s.find((x) => x.id === b.body.id)!.enrolledOn).toBe("2024-09-01");
  });

  it("يعدّله المشرف لاحقاً، ولا يعدّله من لا يدير الطلاب", async () => {
    const st = (await boot("sup.anaqib")).students[0]!;
    expect((await call("sup.anaqib", `/students/${st.id}`, "PATCH", { enrolledOn: "2023-10-15" })).status).toBe(200);
    expect((await boot("sup.anaqib")).students.find((x) => x.id === st.id)!.enrolledOn).toBe("2023-10-15");
    expect((await call("sup.anaqib", `/students/${st.id}`, "PATCH", { enrolledOn: tomorrow() })).status).toBe(400);
    expect((await call("sup.anaqib", `/students/${st.id}`, "PATCH", { enrolledOn: "2023-02-30" })).status).toBe(400);
    expect((await call("manager", `/students/${st.id}`, "PATCH", { enrolledOn: "2023-01-01" })).status).toBe(403);
  });
});

describe("الكشف الأول من ملف ليس قالب النظام", () => {
  async function preview(rows: unknown[][]) {
    const circleId = (await boot("admin")).circles[1]!.id;
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("طلاب");
    rows.forEach((r, i) => { ws.getRow(i + 1).values = r as ExcelJS.CellValue[]; });
    const form = new FormData();
    form.append("file", new File([await wb.xlsx.writeBuffer() as ArrayBuffer], "list.xlsx"));
    const res = await app.request(`/admin/roster/${circleId}/preview`, { method: "POST", headers: { Authorization: `Bearer ${tokens.admin}` }, body: form });
    return ((await res.json()) as any).rows as any[];
  }

  it("بلا سطر عناوين: يُقرأ أول طالب (كان يُفقد بصمت)", async () => {
    const r = await preview([["أحمد علي سالم الوهمي", 2014], ["خالد عمر صالح الوهمي", 2015]]);
    expect(r.map((x) => x.fullName)).toEqual(["أحمد علي سالم الوهمي", "خالد عمر صالح الوهمي"]);
  });

  it("بسطر عناوين: يُتجاوز السطر الأول، ولو كان أربع كلمات فيها «اسم»", async () => {
    const r = await preview([["اسم الطالب رباعيا كاملا", "السنة"], ["أحمد علي سالم الوهمي", 2014]]);
    expect(r.map((x) => x.fullName)).toEqual(["أحمد علي سالم الوهمي"]);
  });

  it("تاريخ الالتحاق: الفارغ = اليوم، وغير المفهوم وما بعد اليوم خطآن ظاهران", async () => {
    const r = await preview([
      ["الاسم", "السنة", "الجوال", "الالتحاق"],
      ["أحمد علي سالم الوهمي", 2014, "", ""],
      ["خالد عمر صالح الوهمي", 2014, "", "2024/09/01"],
      ["زيد عمر صالح الوهمي", 2014, "", tomorrow()],
      ["بكر عمر صالح الوهمي", 2014, "", "2024-09-01"],
    ]);
    expect(r[0]).toMatchObject({ enrolledOn: null, errors: [] });
    expect(r[1].errors.join()).toMatch(/تاريخ الالتحاق «2024\/09\/01» غير صحيح/);
    expect(r[2].errors.join()).toMatch(/بعد اليوم/);
    expect(r[3]).toMatchObject({ enrolledOn: "2024-09-01", errors: [] });
  });
});
