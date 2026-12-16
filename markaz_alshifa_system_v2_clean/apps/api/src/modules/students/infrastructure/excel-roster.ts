// الكشوف الأولى (ق-02): قالب كشف الحلقة، ومعاينته قبل الحفظ (التكرار R2، والحفظ الذي لم يُفهم §6).
import ExcelJS from "exceljs";
import { isFourPartName, message, nameKey, normalizeArabic, parseLegacyRange, todayAtCenter, type Direction, type RosterRowPreview } from "@alshifa/domain";
import type { Queryable } from "../../../shared/db/db";
import type { AuthUser } from "../../identity/index";
import { badRequest } from "../../../shared/http";
import { circleInScope } from "../../organization/index";
import { officialSheet, type Col } from "../../../shared/excel/style";
import { findDuplicate } from "../application/students";
import { cellText, META } from "../../../shared/excel/cells";

const ROSTER_MARKER = "alshifa-roster-v1";
const ROSTER_COLS: Col[] = [
  { title: "الاسم رباعياً", width: 34, text: true, bold: true }, { title: "سنة الميلاد", width: 12 }, { title: "جوال ولي الأمر", width: 16 },
  { title: "تاريخ الالتحاق", width: 15 }, { title: "اتجاه الحفظ", width: 13 }, { title: "الحفظ الحالي (كما في الدفتر)", width: 34, text: true },
];
const ROSTER_FIRST = 8, ROSTER_ROWS = 60;
const DIR_LABEL: Record<Direction, string> = { backward: "من الناس", forward: "من البقرة" };

export async function rosterTemplate(q: Queryable, user: AuthUser, circleId: number) {
  const circle = await circleInScope(q, user, circleId);
  const wb = new ExcelJS.Workbook();
  const sheet = officialSheet(wb, "الكشف", {
    title: "كشف طلاب الحلقة", sub: `${circle.name} · فرع ${circle.branch_name}`, columns: ROSTER_COLS,
    note: "سطر لكل طالب بترتيب الدفتر. «الحفظ الحالي» يُكتب كما في الدفتر، مثل: الملك، أو من النبأ إلى الناس، أو الجزء الثاني. وما لا يُفهم يُعرض عليك لتختاره.",
  });
  sheet.rows(Array.from({ length: ROSTER_ROWS }, () => []));
  for (let r = sheet.first; r < sheet.first + ROSTER_ROWS; r++) {
    sheet.ws.getCell(r, 3).numFmt = "@"; // يبقى الصفر في أول رقم الجوال
    sheet.ws.getCell(r, 4).numFmt = "yyyy-mm-dd";
    sheet.ws.getCell(r, 5).dataValidation = { type: "list", allowBlank: true, formulae: ['"من الناس,من البقرة"'] };
  }
  const meta = wb.addWorksheet(META);
  meta.state = "veryHidden";
  meta.getCell("A1").value = ROSTER_MARKER;
  meta.getCell("A2").value = circle.id;
  return { buffer: await wb.xlsx.writeBuffer() as ArrayBuffer, filename: `كشف-${circle.name}.xlsx` };
}

/** معاينة الكشف قبل الحفظ: التكرار في الملف وفي الفرع (R2)، والحفظ الذي لم يُفهم (§6). */
export async function previewRoster(q: Queryable, user: AuthUser, circleId: number, data: ArrayBuffer, defaultDirection: Direction): Promise<RosterRowPreview[]> {
  const circle = await circleInScope(q, user, circleId);
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(data); } catch { throw badRequest("تعذّرت قراءة الملف. ارفع ملف Excel ‏(xlsx)."); }
  const ws = wb.getWorksheet("الكشف") ?? wb.worksheets[0];
  if (!ws) throw badRequest("الملف فارغ.");
  const meta = wb.getWorksheet(META);
  const fromTemplate = meta && cellText(meta.getCell("A1").value) === ROSTER_MARKER;
  // قالب النظام: البيانات من السطر 8. وغيره: من السطر 2 إن كان الأول عناوين، وإلا من الأول،
  // فلا يُفقد أول طالب في ملف بلا عناوين (كان يُتجاوز بصمت)
  const head = normalizeArabic(cellText(ws.getRow(1).getCell(1).value));
  const first = fromTemplate ? ROSTER_FIRST : head && !head.includes("اسم") && isFourPartName(head) ? 1 : 2;
  const out: RosterRowPreview[] = [];
  const keys = new Map<string, number>();
  for (let r = first; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const fullName = cellText(row.getCell(1).value).replace(/\s+/g, " ");
    if (!fullName) continue;
    const errors: string[] = [];
    if (!isFourPartName(fullName)) errors.push(message("ROSTER_NAME_SHORT"));
    const yearText = cellText(row.getCell(2).value);
    const birthYear = yearText ? Number(yearText) : null;
    if (birthYear !== null && (!Number.isInteger(birthYear) || birthYear < 1940 || birthYear > 2100)) {
      errors.push(message("ROSTER_BAD_YEAR", { value: yearText }));
    }
    const dirText = normalizeArabic(cellText(row.getCell(5).value));
    const direction: Direction | null = !dirText ? defaultDirection
      : dirText.includes("الناس") ? "backward" : dirText.includes("البقره") ? "forward" : null;
    if (!direction) errors.push(message("ROSTER_BAD_DIRECTION"));
    const hifzText = cellText(row.getCell(6).value);
    const hifz = hifzText ? parseLegacyRange(hifzText) : null;
    if (hifzText && !hifz) errors.push(message("ROSTER_HIFZ_UNCLEAR", { value: hifzText }));
    // تاريخ الالتحاق: فارغ = اليوم. وما لا يُفهم أو بعد اليوم خطأ ظاهر (كان يُتجاهل بصمت فيصير تاريخ اليوم)
    const enrolled = cellText(row.getCell(4).value);
    const enrolledOk = /^\d{4}-\d{2}-\d{2}$/.test(enrolled) && new Date(`${enrolled}T00:00:00Z`).toISOString().slice(0, 10) === enrolled;
    if (enrolled && !enrolledOk) errors.push(message("ROSTER_BAD_DATE", { value: enrolled }));
    else if (enrolledOk && enrolled > todayAtCenter()) errors.push(message("ROSTER_FUTURE_DATE", { value: enrolled }));
    const key = nameKey(fullName);
    if (keys.has(key)) errors.push(message("ROSTER_DUPLICATE_FILE", { other: keys.get(key)! }));
    else keys.set(key, r);
    const dup = await findDuplicate(q, circle.branch_id, key);
    out.push({
      row: r, fullName, birthYear: Number.isInteger(birthYear) ? birthYear : null,
      guardianPhone: cellText(row.getCell(3).value) || null,
      enrolledOn: enrolledOk ? enrolled : null,
      direction, hifzText, hifz, errors, duplicateOf: dup?.id ?? null,
    });
    if (out.length > 300) throw badRequest("الكشف أطول من المسموح (300 طالب). قسّمه على الحلقات.");
  }
  if (!out.length) throw badRequest("لم يُعثر على أسماء في الملف. اكتب الأسماء في العمود الأول.");
  return out;
}
