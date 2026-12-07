// كل حالات قبول ملف الأسبوع ورفضه (ق-04). الرفع يقفل الكشف (R16)، فلا يُقبل ملف ملتبس، ولا يُحفظ شيء قبل التأكيد.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import type { Bootstrap, StudentDTO, WeekPreview } from "@alshifa/domain";
import { createApp } from "./app";
import { createPgliteDb } from "./db/pglite";
import { migrate } from "./db/migrate";
import { seed, seedHistory } from "./seed/seed";
import type { Db } from "./db/db";

const PASSWORD = "test-password-1";
const WEEK = "2026-12-05";
const SUP = "sup.wadi";
let db: Db;
let app: ReturnType<typeof createApp>;
const tokens: Record<string, string> = {};
let c0: number, c1: number;
let students: StudentDTO[];
let template: ArrayBuffer;

const get = (path: string, user = SUP) => app.request(path, { headers: { Authorization: `Bearer ${tokens[user]}` } });
const templateOf = async (circle: number, week = WEEK) => (await get(`/weeks/${circle}/${week}/template.xlsx`)).arrayBuffer();
async function upload(data: BlobPart | null, fields: Record<string, string> = {}, o: { user?: string; circle?: number; week?: string } = {}) {
  const form = new FormData();
  if (data !== null) form.append("file", new File([data], "week.xlsx"));
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  const res = await app.request(`/weeks/${o.circle ?? c0}/${o.week ?? WEEK}/import`, {
    method: "POST", headers: { Authorization: `Bearer ${tokens[o.user ?? SUP]}` }, body: form,
  });
  return { status: res.status, body: (await res.json()) as any };
}
/** القالب بعد تعديله. أول طالب في السطر 8. */
async function edited(change: (ws: ExcelJS.Worksheet, wb: ExcelJS.Workbook) => void): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(template);
  change(wb.getWorksheet("الأسبوع")!, wb);
  return await wb.xlsx.writeBuffer() as ArrayBuffer;
}
const set = (cells: Record<string, ExcelJS.CellValue>) => (ws: ExcelJS.Worksheet) => {
  for (const [k, v] of Object.entries(cells)) ws.getCell(k).value = v;
};
const savedCount = async () => (await db.query("select 1 from week_submissions where circle_id = $1 and week_start = $2", [c0, WEEK])).length;
const messages = (r: { body: any }) => (r.body.error?.details ?? []).map((d: any) => d.message) as string[];

beforeAll(async () => {
  db = await createPgliteDb();
  await migrate(db);
  await seed(db, { password: PASSWORD, anaqibPerCircle: 3, otherPerCircle: 4 });
  await seedHistory(db);
  app = createApp(db, { allowedOrigins: [], now: () => new Date("2026-12-05T08:00:00Z") });
  for (const u of ["manager", "sup.anaqib", SUP]) {
    const r = await app.request("/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: u, password: PASSWORD }),
    });
    tokens[u] = ((await r.json()) as { token: string }).token;
  }
  const b = (await (await get("/sync/bootstrap")).json()) as Bootstrap;
  [c0, c1] = b.circles.map((c) => c.id) as [number, number];
  students = b.students.filter((s) => s.circleId === c0);
  template = await templateOf(c0);
}, 60000);
afterAll(() => db.close());

describe("الملف كله", () => {
  it.each<[string, () => Promise<BlobPart | null> | BlobPart | null, number, RegExp]>([
    ["لا ملف", () => null, 400, /اختر ملف Excel/],
    ["ليس Excel", () => "نص", 400, /ليس قالب أسبوع/],
    ["أكبر من الحد", () => new Uint8Array(3 * 1024 * 1024), 413, /أكبر من 2 ميغابايت/],
    ["قالب حلقة أخرى", () => templateOf(c1), 400, /لحلقة أو أسبوع غير/],
    ["قالب أسبوع آخر", () => templateOf(c0, "2026-11-28"), 400, /لحلقة أو أسبوع غير/],
    ["عناوين مبدّلة", () => edited(set({ C7: "العذر", D7: "الغياب" })), 400, /أعمدة القالب تغيّرت/],
    ["عمود محذوف", () => edited((ws) => { ws.spliceColumns(4, 1); }), 400, /أعمدة القالب تغيّرت/],
  ])("%s", async (_, data, status, text) => {
    const r = await upload(await data(), { final: "1" });
    expect(r.status).toBe(status);
    expect(r.body.error.message).toMatch(text);
    expect(await savedCount()).toBe(0);
  });

  it("من ليس مشرف الحلقة، والأسبوع المقبل، والحلقة الموقوفة، والشهر المعتمد: تُرفض عند الفحص لا بعد التأكيد", async () => {
    expect((await upload(template, {}, { user: "sup.anaqib" })).status).toBe(403);
    expect((await upload(template, {}, { user: "manager" })).status).toBe(403);
    expect((await upload(await templateOf(c0, "2026-12-12"), {}, { week: "2026-12-12" })).body.error.reason).toBe("WEEK_FUTURE");
    expect((await upload(await templateOf(c0, "2026-10-10"), {}, { week: "2026-10-10" })).body.error.reason).toBe("WEEK_MONTH_APPROVED");
    await db.query("update circles set status = 'inactive' where id = $1", [c1]);
    const r = await upload(await templateOf(c1), {}, { circle: c1 });
    await db.query("update circles set status = 'active' where id = $1", [c1]);
    expect(r.status).toBe(409);
    expect(r.body.error.message).toMatch(/موقوفة/);
  });
});

describe("الأسطر والخانات: كل خطأ بسطره وسببه، ولا يُحفظ شيء", () => {
  const row12 = (id: ExcelJS.CellValue, name: string) => (ws: ExcelJS.Worksheet) => {
    ws.getRow(12).values = [id, name, 0, 0, "سورة", "الناس", "الناس", "لا مراجعة", "", "", "جيد", ""];
  };
  it.each<[string, (ws: ExcelJS.Worksheet, wb: ExcelJS.Workbook) => void, RegExp[]]>([
    ["سطر طالب محذوف", (ws) => { ws.spliceRows(9, 1); }, [/غير موجود في الملف/]],
    ["طالب بلا رقم", row12(null, "ياسين عبد الله ناصر الوصابي"), [/^السطر 12: سطر بلا رقم طالب \(«ياسين/]],
    ["رقم من خارج الحلقة", row12(99999, "طالب"), [/^السطر 12: رقم الطالب 99999 ليس في هذه الحلقة/]],
    ["رقم مكرر", (ws) => { ws.getCell("A9").value = ws.getCell("A8").value; }, [/^السطر 9: .*مكرر/, /غير موجود في الملف/]],
    ["اسمان متبادلان", (ws) => {
      const a = ws.getCell("B8").value;
      ws.getCell("B8").value = ws.getCell("B9").value;
      ws.getCell("B9").value = a;
    }, [/^السطر 8: الرقم \d+ للطالب /, /^السطر 9: الرقم \d+ للطالب /]],
    ["غياب ليس عدداً صحيحاً", set({ C8: "يومين", C9: -1, D10: 1.5 }),
      [/^السطر 8: «يومين» ليس عدداً في خانة الغياب/, /^السطر 9: «-1»/, /^السطر 10: «1.5» ليس عدداً في خانة العذر/]],
    ["أيام أكثر من الانعقاد", set({ C8: 4, D8: 4 }), [/^السطر 8: مجموع الغياب والعذر \(8\)/]],
    ["أيام الانعقاد من النظام ولو غُيّرت في الملف", (ws, wb) => {
      wb.getWorksheet("النظام")!.getCell("A4").value = 99;
      ws.getCell("C8").value = 50;
    }, [/^السطر 8: مجموع الغياب والعذر \(50\) أكبر من أيام انعقاد الحلقة \([1-7]\)/]],
    ["حفظ فارغ", set({ E8: null, F9: null }), [/^السطر 8: الوحدة في خانة الحفظ/, /^السطر 9: خانة الحفظ «من» فارغة/]],
    ["سورة أو جزء غير معروف", set({ F8: "سورة ما", E9: "جزء", F9: 31, G9: 30 }),
      [/^السطر 8: «سورة ما» في خانة الحفظ «من» ليس اسم سورة/, /^السطر 9: «31» في خانة الحفظ «من» ليس رقم جزء/]],
    ["«إلى» قبل «من»", set({ F8: "الناس", G8: "الفلق", H9: "سورة", I9: "الناس", J9: "البقرة" }), [/^السطر 8: في الحفظ: «إلى»/, /^السطر 9: في المراجعة: «إلى»/]],
    ["«لا مراجعة» ومعها سور", set({ H8: "لا مراجعة", I8: "البقرة", J8: "البقرة" }), [/^السطر 8: اخترت «لا مراجعة» ومعها/]],
    ["مراجعة بلا وحدة", set({ H8: null }), [/^السطر 8: الوحدة في خانة المراجعة .*أو «لا مراجعة»/]],
    ["تقدير فارغ أو من خارج القائمة", set({ K8: null, K9: "رائع" }), [/^السطر 8: خانة التقدير فارغة/, /^السطر 9: التقدير «رائع»/]],
    ["ملاحظة طويلة", set({ L8: "م".repeat(201) }), [/^السطر 8: الملاحظة أطول من 200/]],
    ["معادلات بلا نتيجة", set({
      C8: { formula: "1/0", result: { error: "#DIV/0!" } } as ExcelJS.CellValue, L9: { error: "#REF!" } as ExcelJS.CellValue, D10: { formula: "1+1" } as ExcelJS.CellValue,
    }), [/^السطر 8: في خانة الغياب معادلة/, /^السطر 9: في خانة الملاحظة معادلة/, /^السطر 10: في خانة العذر معادلة/]],
  ])("%s", async (_, change, expected) => {
    const r = await upload(await edited(change), { final: "1" });
    expect(r.status).toBe(422);
    const got = messages(r);
    expect(got).toHaveLength(expected.length);
    expected.forEach((e) => expect(got.some((m) => e.test(m)), `${e} في ${got.join(" | ")}`).toBe(true));
    expect(got.join()).not.toMatch(/object|undefined|\{/);
    expect(await savedCount()).toBe(0);
  });
});

describe("القبول: فحص وملخص، ثم رفع وإقفال", () => {
  beforeEach(async () => expect(await savedCount()).toBe(0));

  it("الفحص لا يحفظ شيئاً، والقالب الذي لم يُملأ يُنبَّه عليه", async () => {
    const r = await upload(template);
    expect(r.status).toBe(200);
    const p = r.body as WeekPreview;
    expect(p.unchanged).toBe(true);
    expect(p.rows.map((x) => x.id)).toEqual(students.map((s) => s.id));
  });

  it("المنقطع يأتي في القالب غائباً الأسبوع كله وبلا مراجعة، وغيره حاضراً", async () => {
    const id = students[1]!.id;
    await db.query("update students set status = 'dropout' where id = $1", [id]);
    try {
      const p = (await upload(await templateOf(c0))).body as WeekPreview;
      expect(p.unchanged).toBe(true);
      expect(p.rows.map((x) => x.fullyAbsent)).toEqual([false, true, false, false]);
      expect(p.rows[1]!.entry).toMatchObject({ excuseDays: 0, review: null });
      // حضر فعلاً: يغيّر المشرف غيابه
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await templateOf(c0));
      wb.getWorksheet("الأسبوع")!.getCell("C9").value = 0;
      const back = (await upload(await wb.xlsx.writeBuffer() as ArrayBuffer)).body as WeekPreview;
      expect(back).toMatchObject({ unchanged: false });
      expect(back.rows[1]!.fullyAbsent).toBe(false);
    } finally {
      await db.query("update students set status = 'regular' where id = $1", [id]);
    }
  });

  it("الفارغ صفر، والأرقام العربية، والمعادلة الصحيحة تُقبل، ويظهر الغائب في الملخص", async () => {
    const r = await upload(await edited(set({ C8: null, C9: "٢", C10: { formula: "1+1", result: 2 } as ExcelJS.CellValue, H11: "لا مراجعة", I11: null, J11: "" })));
    expect(r.status).toBe(200);
    const p = r.body as WeekPreview;
    expect(p.unchanged).toBe(false);
    expect(p.rows.map((x) => x.entry.absenceDays)).toEqual([0, 2, 2, 0]);
    expect(p.rows[3]!.entry.review).toBeNull();
  });

  it("التراجع يحتاج تأكيداً قبل الملخص، ثم يُرفع الملف ويُقفل، ولا يُقبل ثانية", async () => {
    const start = students[0]!.direction === "forward" ? "الفاتحة" : "الناس";
    const data = await edited(set({ E8: "سورة", F8: start, G8: start }));
    const asked = await upload(data, { final: "1" });
    expect(asked.status).toBe(422);
    expect(asked.body.error.regressions).toMatchObject([{ row: 8, studentId: students[0]!.id }]);
    expect(await savedCount()).toBe(0);

    const confirm = String(students[0]!.id);
    expect((await upload(data, { confirm })).body.rows).toHaveLength(students.length);
    expect(await savedCount()).toBe(0);
    const done = await upload(data, { confirm, final: "1" });
    expect(done.status).toBe(200);
    expect(done.body.submission.locked).toBe(true);
    const again = await upload(data, { confirm });
    expect(again.status).toBe(409);
    expect(again.body.error.reason).toBe("WEEK_LOCKED");
    await db.query("update week_submissions set locked_at = null where circle_id = $1 and week_start = $2", [c0, WEEK]);

    // كشف مفتوح للتعديل: القالب كما رُفع، فلا تغيير فيه
    const same = await upload(await templateOf(c0), { confirm });
    expect(same.body.unchanged).toBe(true);
  });
});
