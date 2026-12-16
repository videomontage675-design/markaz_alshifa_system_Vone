// كل حالات قبول ملف الأسبوع ورفضه (ق-04). الرفع يقفل الكشف (R16)، فلا يُقبل ملف ملتبس، ولا يُحفظ شيء قبل التأكيد.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { surahName, wholeSurah, type Bootstrap, type StudentDTO, type WeekPreview } from "@alshifa/domain";
import { createApp } from "../src/main/app";
import { createPgliteDb } from "../src/shared/db/pglite";
import { migrate } from "../src/shared/db/migrate";
import { seed, seedHistory } from "../src/seed/seed";
import type { Db } from "../src/shared/db/db";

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
/** القالب بعد تعديله. أول طالب في السطر 10. */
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
    ["عناوين مبدّلة", () => edited(set({ C9: "عذر", D9: "غياب" })), 400, /أعمدة القالب تغيّرت/],
    ["قالب نُزّل قبل تغيير الأعمدة", () => edited((_, wb) => { wb.getWorksheet("النظام")!.getCell("A1").value = "alshifa-week-v1"; }), 400, /أعمدة القالب تغيّرت/],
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
  // الطلاب في 10 إلى 13، وبعدهم الخلاصة والتوقيع. والرقم في العمود المخفي K
  const extra = (id: ExcelJS.CellValue, name: string) => (ws: ExcelJS.Worksheet) => {
    ws.getRow(20).values = [5, name, 0, 0, "الناس", "الناس", "لا مراجعة", "", "جيد", "", id];
  };
  it.each<[string, (ws: ExcelJS.Worksheet, wb: ExcelJS.Workbook) => void, RegExp[]]>([
    ["سطر طالب محذوف", (ws) => { ws.spliceRows(11, 1); }, [/غير موجود في الملف/]],
    ["سطر زائد بلا رقم", extra(null, "ياسين عبد الله ناصر الوصابي"), [/^السطر 20: سطر ليس من القالب \(«ياسين/]],
    ["طالب من خارج الحلقة", extra(99999, "طالب"), [/^السطر 20: الطالب «طالب» ليس في هذه الحلقة/]],
    ["طالب مكرر", (ws) => { ws.getCell("K11").value = ws.getCell("K10").value; }, [/^السطر 11: .*مكرر/, /غير موجود في الملف/]],
    ["اسمان متبادلان", (ws) => {
      const a = ws.getCell("B10").value;
      ws.getCell("B10").value = ws.getCell("B11").value;
      ws.getCell("B11").value = a;
    }, [/^السطر 10: هذا السطر للطالب /, /^السطر 11: هذا السطر للطالب /]],
    ["غياب ليس عدداً صحيحاً", set({ C10: "يومين", C11: -1, D12: 1.5 }),
      [/^السطر 10: «يومين» ليس عدداً في خانة الغياب/, /^السطر 11: «-1»/, /^السطر 12: «1.5» ليس عدداً في خانة العذر/]],
    ["أيام أكثر من الانعقاد", set({ C10: 4, D10: 4 }), [/^السطر 10: مجموع الغياب والعذر \(8\)/]],
    ["أيام الانعقاد من النظام ولو غُيّرت في الملف", (ws, wb) => {
      wb.getWorksheet("النظام")!.getCell("A4").value = 99;
      ws.getCell("C10").value = 50;
    }, [/^السطر 10: مجموع الغياب والعذر \(50\) أكبر من أيام انعقاد الحلقة \([1-7]\)/]],
    ["حفظ فارغ", set({ E10: null, F10: 5, E11: "الناس", F11: null }), [/^السطر 10: خانة الحفظ «من» فارغة/, /^السطر 11: خانة الحفظ «إلى» فارغة/]],
    ["سورة أو جزء غير معروف، أو نوعان", set({ E10: "سورة ما 5", F10: "الناس", E11: "الجزء 31", F11: "الجزء 30", E12: "الجزء 30", F12: "الناس" }),
      [/^السطر 10: «سورة ما 5» في خانة الحفظ «من» غير مفهوم/, /^السطر 11: «الجزء 31» في خانة الحفظ «من» ليس جزءاً/, /^السطر 12: في الحفظ: إحدى الخانتين سورة والأخرى جزء/]],
    ["«إلى» قبل «من»", set({ E10: "الناس", F10: "الفلق" }), [/^السطر 10: في الحفظ: «إلى»/]],
    ["مراجعة من سورة إلى سورة، أو جزأين، أو فارغة، أو غير معروفة", set({
      G10: "الضحى", H10: "الناس", G11: "الجزء 29", H11: "الجزء 30", G12: null, H12: "الناس 3", G13: "سورة ما", H13: 5,
    }), [/^السطر 10: في المراجعة أكثر من موضع: «الضحى إلى الناس»\. اختر سورة واحدة/, /^السطر 11: في المراجعة أكثر من موضع/, /^السطر 12: خانة المراجعة «من» فارغة/, /^السطر 13: «سورة ما» في خانة المراجعة «من» غير مفهوم/]],
    ["آيات خارج السورة، أو لسورتين", set({ E10: "النبأ 1", F10: "النبأ 41", E11: "النبأ 0", F11: "النبأ", E12: "الضحى 1", F12: "الناس 6" }),
      [/^السطر 10: الآية 41 في الحفظ غير صحيحة\. سورة النبأ آياتها 40/, /^السطر 11: الآية 0 في الحفظ/, /^السطر 12: في الحفظ: السورتان مختلفتان ومعهما رقم آية/]],
    ["«لا مراجعة» ومعها سورة", set({ G10: "لا مراجعة", H10: "البقرة" }), [/^السطر 10: اخترت «لا مراجعة» ومعها/]],
    ["تقدير فارغ أو من خارج القائمة", set({ I10: null, I11: "رائع" }), [/^السطر 10: خانة التقدير فارغة/, /^السطر 11: التقدير «رائع»/]],
    ["ملاحظة طويلة", set({ J10: "م".repeat(201) }), [/^السطر 10: الملاحظة أطول من 200/]],
    ["معادلات بلا نتيجة", set({
      C10: { formula: "1/0", result: { error: "#DIV/0!" } } as ExcelJS.CellValue, J11: { error: "#REF!" } as ExcelJS.CellValue, D12: { formula: "1+1" } as ExcelJS.CellValue,
    }), [/^السطر 10: في خانة الغياب معادلة/, /^السطر 11: في خانة الملاحظة معادلة/, /^السطر 12: في خانة العذر معادلة/]],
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
      wb.getWorksheet("الأسبوع")!.getCell("C11").value = 0;
      const back = (await upload(await wb.xlsx.writeBuffer() as ArrayBuffer)).body as WeekPreview;
      expect(back).toMatchObject({ unchanged: false });
      expect(back.rows[1]!.fullyAbsent).toBe(false);
    } finally {
      await db.query("update students set status = 'regular' where id = $1", [id]);
    }
  });

  it("الفارغ صفر، والأرقام العربية، والمعادلة الصحيحة تُقبل، ويظهر الغائب في الملخص", async () => {
    const r = await upload(await edited(set({ C10: null, C11: "٢", C12: { formula: "1+1", result: 2 } as ExcelJS.CellValue, G13: "لا مراجعة", H13: "" })));
    expect(r.status).toBe(200);
    const p = r.body as WeekPreview;
    expect(p.unchanged).toBe(false);
    expect(p.rows.map((x) => x.entry.absenceDays)).toEqual([0, 2, 2, 0]);
    expect(p.rows[3]!.entry.review).toBeNull();
  });

  it("الآيات (ADR-0008): «عبس 42»، أو الرقم وحده في «إلى»، وبلا رقم من أول السورة إلى آخرها، وما لم يُمسّ يبقى كما كان", async () => {
    const surah = students[0]!.direction === "forward" ? 111 : 2; // أبعد من كل موضع سابق
    const name = surahName(surah);
    const read = async (cells: Record<string, ExcelJS.CellValue>) => ((await upload(await edited(set({ E10: name, F10: name, ...cells })))).body as WeekPreview).rows[0]!.entry;
    const part = { unit: "surah", from: surah, to: surah, fromAyah: 1, toAyah: 3 };
    expect((await read({ E10: `${name} ١`, F10: `${name} 3` })).hifz).toEqual(part);
    expect((await read({ F10: 3 })).hifz).toEqual(part);
    expect((await read({ E10: `${name} 2` })).hifz).toEqual({ ...wholeSurah(surah), fromAyah: 2 });
    expect((await read({})).hifz).toEqual(wholeSurah(surah));
    expect((await read({ G10: "النبأ 5", H10: "النبأ 20" })).review).toEqual({ unit: "surah", from: 78, to: 78, fromAyah: 5, toAyah: 20 });
    expect((await read({ G10: "الجزء 30", H10: "الجزء 30" })).review).toEqual({ unit: "juz", from: 30, to: 30 });
    const untouched = ((await upload(template)).body as WeekPreview).rows[0]!.entry;
    expect(untouched.hifz).not.toHaveProperty("fromAyah");
  });

  it("من سُجّلت آياته في الأسبوع السابق: تأتي في القالب، وتغيير السورة دونها لا يمر بصمت", async () => {
    const id = students[0]!.id, last = "2026-11-28";
    const [old] = await db.query<Record<string, unknown>>("select hifz_unit, hifz_from, hifz_to from weekly_records where student_id = $1 and week_start = $2", [id, last]);
    const put = (n: number, from: number, to: number) => db.query(
      "update weekly_records set hifz_unit = 'surah', hifz_from = $3, hifz_to = $3, hifz_from_ayah = $4, hifz_to_ayah = $5 where student_id = $1 and week_start = $2", [id, last, n, from, to]);
    const fill = async (cells: Record<string, ExcelJS.CellValue>) => {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await templateOf(c0));
      set(cells)(wb.getWorksheet("الأسبوع")!);
      return upload(await wb.xlsx.writeBuffer() as ArrayBuffer, { confirm: String(id) });
    };
    try {
      await put(18, 1, 30);
      const same = (await fill({})).body as WeekPreview;
      expect(same.unchanged).toBe(true);
      expect(same.rows[0]!.entry.hifz).toMatchObject({ from: 18, fromAyah: 30, toAyah: 30 });
      expect(messages(await fill({ F10: "مريم 20" }))).toEqual([expect.stringMatching(/السورتان مختلفتان/)]);
      expect(((await fill({ E10: "الكهف 31", F10: 50 })).body as WeekPreview).rows[0]!.entry.hifz).toMatchObject({ from: 18, fromAyah: 31, toAyah: 50 });
      await put(110, 1, 3);
      expect(((await fill({ E10: "الكافرون", F10: "الكافرون" })).body as WeekPreview).rows[0]!.entry.hifz).toEqual(wholeSurah(109));
    } finally {
      await db.query("update weekly_records set hifz_unit = $3, hifz_from = $4, hifz_to = $5, hifz_from_ayah = null, hifz_to_ayah = null where student_id = $1 and week_start = $2",
        [id, last, old!.hifz_unit, old!.hifz_from, old!.hifz_to]);
    }
  });

  it("المراجعة سورة واحدة (قاعدة 7): من راجع عدة سور يأتي أسبوعه الجديد بآخرها، وكشفه القديم يعود كما سُجّل", async () => {
    const { id, direction } = students[0]!, last = "2026-11-28";
    const cols = "review_unit, review_from, review_to, review_from_ayah, review_to_ayah";
    const [old] = await db.query<Record<string, unknown>>(`select ${cols} from weekly_records where student_id = $1 and week_start = $2`, [id, last]);
    const put = (v: unknown[]) => db.query(
      "update weekly_records set review_unit = $3, review_from = $4, review_to = $5, review_from_ayah = $6, review_to_ayah = $7 where student_id = $1 and week_start = $2", [id, last, ...v]);
    const lock = (v: string) => db.query(`update week_submissions set locked_at = ${v} where circle_id = $1 and week_start = $2`, [c0, last]);
    try {
      await put(["surah", 93, 114, null, null]);
      const p = (await upload(await templateOf(c0))).body as WeekPreview;
      expect(p.unchanged).toBe(true);
      expect(p.rows[0]!.entry.review).toEqual(wholeSurah(direction === "forward" ? 114 : 93));

      await lock("null");
      const data = await templateOf(c0, last);
      const confirm = students.map((s) => s.id).join(",");
      const same = (await upload(data, { confirm }, { week: last })).body as WeekPreview;
      expect(same.unchanged).toBe(true);
      expect(same.rows[0]!.entry.review).toEqual({ unit: "surah", from: 93, to: 114 });
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(data);
      wb.getWorksheet("الأسبوع")!.getRow(10).getCell(7).value = "التين";
      wb.getWorksheet("الأسبوع")!.getRow(10).getCell(8).value = "التين";
      const one = (await upload(await wb.xlsx.writeBuffer() as ArrayBuffer, { confirm }, { week: last })).body as WeekPreview;
      expect(one.rows[0]!.entry.review).toEqual(wholeSurah(95));
    } finally {
      await lock("now()");
      await put(Object.values(old!));
    }
  });

  it("التراجع يحتاج تأكيداً قبل الملخص، ثم يُرفع الملف ويُقفل، ولا يُقبل ثانية", async () => {
    const start = students[0]!.direction === "forward" ? "الفاتحة" : "الناس";
    const data = await edited(set({ E10: start, F10: start }));
    const asked = await upload(data, { final: "1" });
    expect(asked.status).toBe(422);
    expect(asked.body.error.regressions).toMatchObject([{ row: 10, studentId: students[0]!.id }]);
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
