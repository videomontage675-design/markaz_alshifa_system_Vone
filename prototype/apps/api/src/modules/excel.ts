// قالب Excel (ق-04، §8) والكشوف الأولى (ق-02) والتصدير (ق-11، ق-13).
// القالب هو التقرير الأسبوعي نفسه: معبأ من الأسبوع السابق، والرقم والاسم مقفلان، والسور والتقدير قوائم منسدلة.
// قراءة الملف تمر بالقواعد نفسها (ASR-05)، وكل خطأ برقم سطره وسببه بالعربية، ولا يُحفظ شيء حتى يُصحَّح.
import ExcelJS from "exceljs";
import {
  JUZ_COUNT, MONTHLY_STATUS_LABELS, STALL_WEEKS, SURAHS, absentEntry, ayahCount, exceptionsSummary, frontier, isFourPartName, message, monthLabel, nameKey, normalizeArabic, parseLegacyRange,
  parsePositionCell, parseUnitCell, prefillEntry, reachedEnd, surahName, unitLabel, validateWeeklyEntry, weekLabel, weekRoster, wholeSurah,
  type Direction, type MonthlyDTO, type Range, type RosterRowPreview, type StoredRecord, type Unit,
  type WeekCommand, type WeekErrorDetail, type WeekPreview, type WeeklyEntry,
} from "@alshifa/domain";
import type { Queryable } from "../db/db";
import type { AuthUser } from "../auth/sessions";
import { ApiError, badRequest, invalid, str } from "../http";
import { circleInScope, pct, toRecord, RECORD_COLS, type CircleRow, type RecordRow } from "./common";
import { loadSubmission, loadWeekRecords, openSubmission, rangeText, weekRecordsOf } from "./weeks";
import { findDuplicate } from "./students";

/** حد حجم الملف المرفوع: قالب حلقة ببضع عشرات من الطلاب أقل من 100 كيلوبايت. */
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

const MARKER = "alshifa-week-v1";
const ROSTER_MARKER = "alshifa-roster-v1";
const LISTS = "قوائم";
const META = "النظام";
const HEADER_ROW = 7;
const FIRST_ROW = 8;

const COLS = [
  "الرقم", "الاسم رباعياً", "الغياب", "العذر", "الحفظ: الوحدة", "من", "إلى", "من آية", "إلى آية",
  "المراجعة: الوحدة", "السورة أو الجزء", "من آية", "إلى آية", "التقدير", "ملاحظة",
];
/** أعمدة الموضع. والمراجعة سورة واحدة أو جزء واحد (ADR-0008، قاعدة 7)، فـ«من» و«إلى» فيها خانة واحدة. */
const HIFZ = { unit: 5, from: 6, to: 7, ayah: 8 }, REVIEW = { unit: 10, from: 11, to: 11, ayah: 12 };
type RangeCols = typeof HIFZ;
const GRADE = 14, NOTE = 15;
/** أسماء الخانات في رسائل الخطأ */
const COL_NAMES = [
  "الرقم", "الاسم", "الغياب", "العذر", "وحدة الحفظ", "الحفظ «من»", "الحفظ «إلى»", "الحفظ «من آية»", "الحفظ «إلى آية»",
  "وحدة المراجعة", "المراجعة", "المراجعة «من آية»", "المراجعة «إلى آية»", "التقدير", "الملاحظة",
];
const WIDTHS = [9, 34, 8, 8, 12, 14, 14, 8, 8, 14, 18, 8, 8, 11, 26];

const FILL = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const EDITABLE = FILL("FFFDF6E3"); // كريمي: الخانات التي يملؤها المشرف (§8: «ملونة»)
const HEAD = FILL("FF1C140D");
const FONT = "Arial";

function rtlSheet(wb: ExcelJS.Workbook, name: string) {
  const ws = wb.addWorksheet(name, { views: [{ rightToLeft: true, state: "frozen", ySplit: HEADER_ROW }] });
  ws.properties.defaultRowHeight = 20;
  return ws;
}

function addLists(wb: ExcelJS.Workbook, grades: string[]) {
  const ls = wb.addWorksheet(LISTS);
  ls.state = "veryHidden";
  SURAHS.forEach((s, i) => { ls.getCell(i + 1, 1).value = s; });
  for (let j = 1; j <= JUZ_COUNT; j++) ls.getCell(j, 2).value = j;
  grades.forEach((g, i) => { ls.getCell(i + 1, 3).value = g; });
  return { surahs: `'${LISTS}'!$A$1:$A$114`, juz: `'${LISTS}'!$B$1:$B$30`, grades: `'${LISTS}'!$C$1:$C$${grades.length}` };
}

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((t) => t.text).join("").trim();
    if ("result" in v) return cellText(v.result as ExcelJS.CellValue);
    if ("text" in v) return cellText(v.text as ExcelJS.CellValue);
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    return "معادلة غير صحيحة";
  }
  return String(v).trim();
}

/** خانة فيها خطأ (#REF!) أو معادلة لم تُحسب. */
function brokenFormula(v: ExcelJS.CellValue): boolean {
  if (v === null || typeof v !== "object" || v instanceof Date) return false;
  if ("error" in v) return true;
  if (!("formula" in v) && !("sharedFormula" in v)) return false;
  return v.result === undefined || brokenFormula(v.result as ExcelJS.CellValue);
}

const unitName = (u: Unit) => (u === "surah" ? "سورة" : "جزء");
const posCell = (u: Unit, n: number) => (u === "surah" ? surahName(n) : n);

const hifzCells = (r: Range | null) =>
  r ? [unitName(r.unit), posCell(r.unit, r.from), posCell(r.unit, r.to), r.fromAyah ?? "", r.toAyah ?? ""] : ["", "", "", "", ""];
/** ما سُجّل من سورة إلى سورة قبل القاعدة 7 يُكتب نصاً في خانته، فيعود كما كان إن لم يُمسّ. */
const reviewCell = (r: Range) => (r.from === r.to ? posCell(r.unit, r.from) : `${posCell(r.unit, r.from)} إلى ${posCell(r.unit, r.to)}`);
const reviewCells = (r: Range | null) =>
  r ? [unitName(r.unit), reviewCell(r), r.fromAyah ?? "", r.toAyah ?? ""] : ["لا مراجعة", "", "", ""];
/** أسبوع جديد لمن راجع عدة سور: آخرها في اتجاه حفظه. */
function lastReviewed(r: Range | null, d: Direction): Range | null {
  if (!r || r.from === r.to) return r;
  const n = frontier(r, d);
  return r.unit === "surah" ? wholeSurah(n) : { unit: r.unit, from: n, to: n };
}

async function gradeList(q: Queryable) {
  return q.query<{ code: string; label: string }>("select code, label from grade_scale where is_active order by sort_order");
}

/** طلاب كشف الأسبوع، بالقاعدة نفسها التي في الواجهة والخادم (weekRoster). */
async function rosterOf(q: Queryable, circleId: number, weekStart: string, uploaded: boolean) {
  const current = await q.query<{ id: number; full_name: string; status: string; direction: Direction; bu: Unit | null; bf: number | null; bt: number | null }>(
    `select id, full_name, status, memorization_direction as direction,
            initial_hifz_unit as bu, initial_hifz_from as bf, initial_hifz_to as bt
       from students where circle_id = $1 and status in ('regular', 'dropout') order by notebook_order, id`,
    [circleId],
  );
  return weekRoster(current, await weekRecordsOf(q, current.map((s) => s.id), weekStart), circleId, uploaded);
}

/** آخر السجلات قبل الأسبوع لكل طالب، الأحدث أولاً: للتعبئة، ولمقارنة التراجع، ولمن لم يتقدم منذ 3 أسابيع. */
async function historyOf(q: Queryable, ids: number[], weekStart: string): Promise<Map<number, StoredRecord[]>> {
  const rows = await q.query<RecordRow>(
    `select ${RECORD_COLS} from (
        select *, row_number() over (partition by student_id order by week_start desc) as n
          from weekly_records where student_id = any($1::int[]) and week_start < $2) r
       join week_submissions s on s.id = r.submission_id
      where r.n <= $3 order by r.student_id, r.n`,
    [ids, weekStart, STALL_WEEKS],
  );
  const out = new Map<number, StoredRecord[]>(ids.map((id) => [id, []]));
  for (const r of rows) out.get(r.student_id)!.push(toRecord(r));
  return out;
}

type RosterStudent = Awaited<ReturnType<typeof rosterOf>>[number];
const baselineOf = (st: RosterStudent): Range | null => (st.bu ? { unit: st.bu, from: st.bf!, to: st.bt! } : null);

/**
 * ما يُكتب في القالب: الأسبوع كما رُفع إن رُفع من قبل، وإلا يُعبأ من السابق (ق-03)، والمراجعة سورة واحدة.
 * والمنقطع يأتي غائباً كما في بطاقته في الواجهة، فلا يُسجَّل له حضور لم يحدث.
 */
function templateEntry(st: RosterStudent, uploaded: StoredRecord | undefined, history: readonly StoredRecord[], meetingDays: number): WeeklyEntry {
  if (uploaded) return { ...uploaded, note: uploaded.note ?? "" };
  const last = prefillEntry(history[0], st.direction, baselineOf(st));
  const e = { ...last, review: lastReviewed(last.review, st.direction) };
  return st.status === "dropout" ? { ...e, absenceDays: meetingDays, ...absentEntry(history, st.direction, baselineOf(st)) } : e;
}

const entryKey = (e: WeeklyEntry) => {
  const r = (x: Range | null) => x && [x.unit, x.from, x.to, x.fromAyah, x.toAyah];
  return JSON.stringify([e.absenceDays, e.excuseDays, r(e.hifz), r(e.review), e.grade, e.note ?? ""]);
};

function header(ws: ExcelJS.Worksheet, title: string, pairs: [string, string | number][]) {
  ws.mergeCells(1, 1, 1, COLS.length);
  const t = ws.getCell(1, 1);
  t.value = title;
  t.font = { name: FONT, size: 14, bold: true };
  t.alignment = { horizontal: "center" };
  pairs.forEach(([k, v], i) => {
    const row = 2 + Math.floor(i / 2);
    const col = (i % 2) * 4 + 1;
    ws.getCell(row, col).value = k;
    ws.getCell(row, col).font = { name: FONT, bold: true };
    ws.mergeCells(row, col + 1, row, col + 2);
    ws.getCell(row, col + 1).value = v;
    ws.getCell(row, col + 1).font = { name: FONT };
  });
}

function headRow(ws: ExcelJS.Worksheet, cols: string[], widths: number[]) {
  const r = ws.getRow(HEADER_ROW);
  cols.forEach((c, i) => {
    const cell = r.getCell(i + 1);
    cell.value = c;
    cell.font = { name: FONT, bold: true, color: { argb: "FFF7F1E6" } };
    cell.fill = HEAD;
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    ws.getColumn(i + 1).width = widths[i]!;
  });
  r.height = 30;
}

// ═══ قالب الأسبوع (ق-04) ═══════════════════════════════════════

export async function weekTemplate(q: Queryable, user: AuthUser, circleId: number, weekStart: string): Promise<{ buffer: ArrayBuffer; filename: string }> {
  const circle = await circleInScope(q, user, circleId);
  const sub = await loadSubmission(q, circleId, weekStart);
  const meetingDays = sub?.meetingDays ?? circle.meeting_days; // R19
  const [students, grades, current] = await Promise.all([
    rosterOf(q, circleId, weekStart, Boolean(sub)), gradeList(q), loadWeekRecords(q, circleId, weekStart)]);
  const history = await historyOf(q, students.map((s) => s.id), weekStart);
  const gradeLabel = new Map(grades.map((g) => [g.code, g.label]));
  const now = new Map(current.map((r) => [r.studentId, r]));

  const wb = new ExcelJS.Workbook();
  wb.creator = "مركز الشفاء";
  const ws = rtlSheet(wb, "الأسبوع");
  const lists = addLists(wb, grades.map((g) => g.label));
  header(ws, "التقرير الأسبوعي للحلقة · مركز الشفاء", [
    ["الفرع", circle.branch_name], ["الحلقة", circle.name],
    ["المعلم", circle.teacher_name], ["الأسبوع", `${weekLabel(weekStart)} (${weekStart})`],
    ["أيام الانعقاد", meetingDays], ["عدد الطلاب", students.length],
  ]);
  ws.getCell(5, 1).value = "املأ الخانات الملونة فقط. الرقم والاسم لا يُعدَّلان. السور والأجزاء والتقدير من القوائم. الآيات لسورة واحدة: اتركها فارغة إن كانت السورة كاملة. المراجعة سورة واحدة، أو جزء: آخر ما راجعه الطالب. ومن لم يراجع: اختر «لا مراجعة» وامسح ما بعدها.";
  ws.mergeCells(5, 1, 5, COLS.length);
  ws.getCell(5, 1).font = { name: FONT, italic: true, color: { argb: "FF6B5A4A" } };
  headRow(ws, COLS, WIDTHS);

  students.forEach((st, i) => {
    const r = FIRST_ROW + i;
    const e = templateEntry(st, now.get(st.id), history.get(st.id)!, meetingDays);
    const row = ws.getRow(r);
    row.values = [
      st.id, st.full_name, e.absenceDays, e.excuseDays,
      ...hifzCells(e.hifz), ...reviewCells(e.review),
      gradeLabel.get(e.grade) ?? "", e.note ?? "",
    ];
    row.font = { name: FONT };
    for (let c = 3; c <= COLS.length; c++) {
      const cell = row.getCell(c);
      cell.protection = { locked: false };
      cell.fill = EDITABLE;
      cell.border = { bottom: { style: "hair", color: { argb: "FFE3D6BD" } } };
    }
    const days = { type: "whole" as const, operator: "between" as const, allowBlank: true, showErrorMessage: true,
      formulae: [0, meetingDays], errorTitle: "قيمة غير صحيحة", error: `عدد من 0 إلى ${meetingDays}` };
    row.getCell(3).dataValidation = days;
    row.getCell(4).dataValidation = days;
    row.getCell(HIFZ.unit).dataValidation = { type: "list", allowBlank: false, formulae: ['"سورة,جزء"'], showErrorMessage: true, error: "اختر سورة أو جزء" };
    row.getCell(REVIEW.unit).dataValidation = { type: "list", allowBlank: false, formulae: ['"سورة,جزء,لا مراجعة"'], showErrorMessage: true, error: "اختر من القائمة" };
    for (const cols of [HIFZ, REVIEW]) {
      const u = `$${String.fromCharCode(64 + cols.unit)}${r}`;
      for (const c of [cols.ayah, cols.ayah + 1]) {
        row.getCell(c).dataValidation = { type: "whole", operator: "between", allowBlank: true, showErrorMessage: true, formulae: [1, 286], errorTitle: "قيمة غير صحيحة", error: "رقم الآية، أو اتركها فارغة للسورة كاملة" };
      }
      for (const c of new Set([cols.from, cols.to])) {
        row.getCell(c).dataValidation = {
          type: "list", allowBlank: true, showErrorMessage: true, error: "اختر من القائمة",
          formulae: [`IF(${u}="جزء",${lists.juz},${lists.surahs})`],
        };
      }
    }
    row.getCell(GRADE).dataValidation = { type: "list", allowBlank: false, formulae: [lists.grades], showErrorMessage: true, error: "اختر التقدير من القائمة" };
    row.getCell(NOTE).dataValidation = { type: "textLength", operator: "lessThanOrEqual", formulae: [200], allowBlank: true, showErrorMessage: true, error: "200 حرف على الأكثر" };
  });

  const meta = wb.addWorksheet(META);
  meta.state = "veryHidden";
  meta.getCell("A1").value = MARKER;
  meta.getCell("A2").value = circle.id;
  meta.getCell("A3").value = weekStart;
  meta.getCell("A4").value = meetingDays;
  await ws.protect("", { selectLockedCells: true, selectUnlockedCells: true, formatColumns: true, formatRows: true });

  return { buffer: await wb.xlsx.writeBuffer() as ArrayBuffer, filename: `أسبوع-${circle.name}-${weekStart}.xlsx` };
}

export interface ParsedWeek {
  command: Omit<WeekCommand, "idempotencyKey">;
  preview: WeekPreview;
}

/** قراءة القالب المرفوع وتحويله إلى أمر رفع الأسبوع، أو أخطاء بأرقام الأسطر. */
export async function parseWeekFile(
  q: Queryable, user: AuthUser, circleId: number, weekStart: string, data: ArrayBuffer, confirmed: Set<number>, now?: Date,
): Promise<ParsedWeek> {
  const circle = await circleInScope(q, user, circleId);
  const open = await openSubmission(q, circle, weekStart, now); // المقفل يُرفض قبل قراءة الملف (R16)
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(data);
  } catch {
    throw badRequest(message("XL_NOT_TEMPLATE"));
  }
  const meta = wb.getWorksheet(META);
  const ws = wb.getWorksheet("الأسبوع");
  if (!meta || !ws || cellText(meta.getCell("A1").value) !== MARKER) throw badRequest(message("XL_NOT_TEMPLATE"));
  if (Number(cellText(meta.getCell("A2").value)) !== circle.id || cellText(meta.getCell("A3").value) !== weekStart) {
    throw badRequest(message("XL_WRONG_CIRCLE"));
  }
  if (COLS.some((c, i) => normalizeArabic(cellText(ws.getRow(HEADER_ROW).getCell(i + 1).value)) !== normalizeArabic(c))) {
    throw badRequest(message("XL_COLUMNS_CHANGED"));
  }
  const meetingDays = open?.meeting_days ?? circle.meeting_days; // R19: من النظام لا من الملف

  const [students, grades, uploaded] = await Promise.all([
    rosterOf(q, circleId, weekStart, Boolean(open)), gradeList(q), loadWeekRecords(q, circleId, weekStart)]);
  const history = await historyOf(q, students.map((s) => s.id), weekStart);
  const byId = new Map(students.map((s) => [s.id, s]));
  const uploadedOf = new Map(uploaded.map((r) => [r.studentId, r]));
  const gradeByLabel = new Map(grades.map((g) => [normalizeArabic(g.label), g.code]));
  const errors: WeekErrorDetail[] = [];
  /** تراجع يحتاج تأكيد المشرف (R8) */
  const regressions: { row: number; studentId: number; name: string }[] = [];
  const records: WeekCommand["records"] = [];
  const seen = new Map<number, number>();
  const err = (row: number, reason: string, studentId?: number) =>
    errors.push({ row, studentId, message: message("XL_ROW", { row, reason }) });

  for (let r = FIRST_ROW; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const idText = cellText(row.getCell(1).value);
    if (!idText) {
      const texts = COLS.map((_, i) => cellText(row.getCell(i + 1).value));
      if (texts.some(Boolean)) err(r, message("XL_NO_ID", { name: texts[1] ? ` («${texts[1]}»)` : "" }));
      continue;
    }
    const id = Number(idText);
    const st = byId.get(id);
    if (!st) { err(r, message("XL_UNKNOWN_STUDENT", { id: idText })); continue; }
    if (seen.has(id)) { err(r, message("XL_DUPLICATE_STUDENT", { id })); continue; }
    seen.set(id, r);
    const nameText = cellText(row.getCell(2).value);
    if (nameKey(nameText) !== nameKey(st.full_name)) {
      err(r, message("XL_NAME_MISMATCH", { id, name: st.full_name, value: nameText || "فارغ" }), id);
      continue;
    }
    const broken = COL_NAMES.filter((_, i) => i >= 2 && brokenFormula(row.getCell(i + 1).value));
    if (broken.length) {
      for (const column of broken) err(r, message("XL_FORMULA", { column }), id);
      continue;
    }

    const digits = (c: number) => cellText(row.getCell(c).value).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
    const num = (c: number, column: string) => {
      const t = digits(c);
      if (t === "") return 0; // §8: صفر افتراضياً
      const n = Number(t);
      if (!Number.isInteger(n) || n < 0) { err(r, message("XL_BAD_NUMBER", { value: t, column }), id); return NaN; }
      return n;
    };
    /** الآيات (ADR-0008). given: ما كتبه القالب في السطر، ليُعرف ما غيّره المشرف. */
    const withAyat = (cols: RangeCols, column: string, p: Range, given: Range | null): Range | undefined => {
      const texts = [digits(cols.ayah), digits(cols.ayah + 1)];
      const one = p.unit === "surah" && p.from === p.to;
      const moved = !given || given.unit !== p.unit || given.from !== p.from || given.to !== p.to;
      const untouched = given?.toAyah !== undefined && texts[0] === String(given.fromAyah) && texts[1] === String(given.toAyah);
      if (moved && untouched) {
        // غيّر السورة وترك آيات ما قبلها: الكاملة تبقى كاملة، وبعض السورة لا معنى له في غيرها
        if (given!.fromAyah === 1 && reachedEnd(given!)) return one ? wholeSurah(p.from) : p;
        err(r, message("XL_AYAH_STALE", { column }), id);
        return undefined;
      }
      if (!texts[0] && !texts[1]) return one && (moved || given?.toAyah !== undefined) ? wholeSurah(p.from) : p;
      if (!one) { err(r, message("XL_AYAH_ONE", { column }), id); return undefined; }
      if (!texts[0] || !texts[1]) { err(r, message("XL_AYAH_HALF", { column }), id); return undefined; }
      const max = ayahCount(p.from);
      const bad = texts.find((t) => !/^\d+$/.test(t) || Number(t) < 1 || Number(t) > max);
      if (bad !== undefined) { err(r, message("XL_BAD_AYAH", { value: bad, column, surah: surahName(p.from), max }), id); return undefined; }
      return { ...p, fromAyah: Number(texts[0]), toAyah: Number(texts[1]) };
    };
    const given = templateEntry(st, uploadedOf.get(id), history.get(id)!, meetingDays);
    const range = (cols: RangeCols, column: string, was: Range | null): Range | null | undefined => {
      const single = cols.from === cols.to; // المراجعة: خانة واحدة، وتقبل «لا مراجعة»
      const ut = cellText(row.getCell(cols.unit).value);
      const unit = parseUnitCell(ut);
      if (unit === "none" && single) {
        if ([cols.from, cols.ayah, cols.ayah + 1].every((c) => !cellText(row.getCell(c).value))) return null;
        err(r, message("XL_REVIEW_BOTH"), id);
        return undefined;
      }
      if (!unit || unit === "none") {
        err(r, message("XL_BAD_UNIT", { column, orNone: single ? " أو «لا مراجعة»" : "" }), id);
        return undefined;
      }
      const read = (c: number, name: string) => {
        const t = cellText(row.getCell(c).value);
        const n = parsePositionCell(unit, t);
        if (n === null) {
          const many = single && t.split(/\s+إلى\s+|\s*[-–،,]\s*/).filter((p) => parsePositionCell(unit, p) !== null).length > 1;
          const code = !t ? "XL_BLANK" : many ? "XL_REVIEW_ONE" : unit === "surah" ? "XL_BAD_SURAH" : "XL_BAD_JUZ";
          err(r, message(code, { value: t, column: name }), id);
        }
        return n;
      };
      if (single) {
        // نطاق قديم في كشف مفتوح للتعديل، ولم يُمسّ
        if (was && was.from !== was.to && was.unit === unit && cellText(row.getCell(cols.from).value) === reviewCell(was)) {
          return withAyat(cols, column, { unit, from: was.from, to: was.to }, was);
        }
        const n = read(cols.from, column);
        return n ? withAyat(cols, column, { unit, from: n, to: n }, was) : undefined;
      }
      const from = read(cols.from, `${column} «من»`), to = read(cols.to, `${column} «إلى»`);
      return from && to ? withAyat(cols, column, { unit, from, to }, was) : undefined;
    };
    const absenceDays = num(3, "الغياب");
    const excuseDays = num(4, "العذر");
    const hifz = range(HIFZ, "الحفظ", given.hifz);
    const review = range(REVIEW, "المراجعة", given.review);
    const gradeText = cellText(row.getCell(GRADE).value);
    const grade = gradeByLabel.get(normalizeArabic(gradeText));
    if (!grade) err(r, gradeText ? message("XL_BAD_GRADE", { value: gradeText }) : message("XL_BLANK", { column: "التقدير" }), id);
    const note = cellText(row.getCell(NOTE).value);
    if (Number.isNaN(absenceDays) || Number.isNaN(excuseDays) || hifz === undefined || review === undefined || !grade) continue;

    const entry: WeeklyEntry = { absenceDays, excuseDays, hifz, review, grade, note, regressionConfirmed: confirmed.has(id) };
    for (const i of validateWeeklyEntry(entry, { meetingDays, gradeCodes: grades.map((g) => g.code), direction: st.direction, previousHifz: history.get(id)![0]?.hifz ?? null })) {
      if (i.code === "HIFZ_REGRESSED") regressions.push({ row: r, studentId: id, name: st.full_name });
      else err(r, i.message, id);
    }
    records.push({ studentId: id, ...entry });
  }
  for (const st of students) {
    if (!seen.has(st.id)) errors.push({ studentId: st.id, message: message("XL_MISSING_STUDENT", { name: st.full_name, id: st.id }) });
  }
  if (errors.length) throw invalid(message("WEEK_HAS_ERRORS", { count: errors.length }), errors);
  if (regressions.length) {
    throw new ApiError(422, "VALIDATION", message("XL_REGRESSIONS"),
      regressions.map((x) => ({ row: x.row, studentId: x.studentId, message: message("XL_ROW", { row: x.row, reason: `${x.name}: ${message("HIFZ_REGRESSED")}` }) })),
      { regressions });
  }
  const entries = new Map(records.map(({ studentId, ...e }) => [studentId, e]));
  const stalled = new Set(exceptionsSummary(
    students.map((s) => ({ studentId: s.id, name: s.full_name, direction: s.direction, entry: entries.get(s.id)!, history: history.get(s.id)! })),
    { meetingDays, gradeCodes: grades.map((g) => g.code) }).stalled);
  return {
    command: { circleId, weekStart, meetingDays, records },
    preview: {
      unchanged: students.every((s) => entryKey(entries.get(s.id)!) === entryKey(templateEntry(s, uploadedOf.get(s.id), history.get(s.id)!, meetingDays))),
      rows: students.map((s) => {
        const entry = entries.get(s.id)!;
        return {
          id: s.id, name: s.full_name, direction: s.direction, entry, stalled: stalled.has(s.id),
          before: history.get(s.id)![0]?.hifz ?? baselineOf(s), fullyAbsent: entry.absenceDays + entry.excuseDays >= meetingDays,
        };
      }),
    },
  };
}

// ═══ التصدير: التقرير الأسبوعي (ق-13) والشهري (ق-11) ══════════════

export async function weekReportXlsx(q: Queryable, user: AuthUser, circleId: number, weekStart: string) {
  const circle = await circleInScope(q, user, circleId);
  const [records, grades, names, sub] = await Promise.all([
    loadWeekRecords(q, circleId, weekStart), gradeList(q),
    q.query<{ id: number; full_name: string }>(
      `select st.id, st.full_name from students st join weekly_records r on r.student_id = st.id
         join week_submissions s on s.id = r.submission_id where s.circle_id = $1 and s.week_start = $2`, [circleId, weekStart]),
    q.query<{ meeting_days: number }>("select meeting_days from week_submissions where circle_id = $1 and week_start = $2", [circleId, weekStart]),
  ]);
  if (!sub[0]) throw new ApiError(404, "NOT_FOUND", "لم يُرفع هذا الأسبوع بعد.");
  const md = sub[0].meeting_days;
  const label = new Map(grades.map((g) => [g.code, g.label]));
  const name = new Map(names.map((n) => [n.id, n.full_name]));
  const wb = new ExcelJS.Workbook();
  const ws = rtlSheet(wb, "التقرير الأسبوعي");
  const attended = records.reduce((n, r) => n + Math.max(0, md - r.absenceDays - r.excuseDays), 0);
  header(ws, "التقرير الأسبوعي للحلقة · مركز الشفاء", [
    ["الفرع", circle.branch_name], ["الحلقة", circle.name], ["المعلم", circle.teacher_name],
    ["الأسبوع", `${weekLabel(weekStart)} (${weekStart})`], ["أيام الانعقاد", md],
    ["نسبة الحضور", pct(records.length ? attended / (md * records.length) : null)],
  ]);
  const cols = ["الرقم", "الاسم", "الحضور", "الغياب", "العذر", "الحفظ", "المراجعة", "التقدير", "ملاحظة"];
  headRow(ws, cols, [9, 34, 8, 8, 8, 26, 26, 11, 30]);
  records.forEach((r, i) => {
    const row = ws.getRow(FIRST_ROW + i);
    row.values = [r.studentId, name.get(r.studentId) ?? "", Math.max(0, md - r.absenceDays - r.excuseDays), r.absenceDays, r.excuseDays,
      rangeText(r.hifz), rangeText(r.review), label.get(r.grade) ?? r.grade, r.note ?? ""];
    row.font = { name: FONT };
  });
  return { buffer: await wb.xlsx.writeBuffer() as ArrayBuffer, filename: `تقرير-أسبوعي-${circle.name}-${weekStart}.xlsx` };
}

export async function monthlyXlsx(m: MonthlyDTO, grades: { code: string; label: string }[]) {
  const label = new Map(grades.map((g) => [g.code, g.label]));
  const wb = new ExcelJS.Workbook();
  const ws = rtlSheet(wb, "التقرير الشهري");
  header(ws, `التقرير الشهري للحلقة · ${monthLabel(m.month)}`, [
    ["الفرع", m.branchName], ["الحلقة", m.circleName], ["المعلم", m.teacherName],
    ["الحالة", m.managerApproved ? `معتمد من ${m.managerApproved.by}` : MONTHLY_STATUS_LABELS[m.status]],
    ["الأسابيع الناقصة", m.report.missingWeeks.length ? m.report.missingWeeks.map(weekLabel).join("، ") : "لا يوجد"],
  ]);
  const cols = ["الرقم", "الاسم", "ما وصل إليه في الحفظ", "ما وصل إليه في المراجعة", "مجموع الغياب", "مجموع العذر", "آخر تقدير", "الأسابيع المسجلة"];
  headRow(ws, cols, [9, 34, 26, 26, 12, 12, 12, 12]);
  m.report.rows.forEach((r, i) => {
    const row = ws.getRow(FIRST_ROW + i);
    row.values = [r.studentId, r.fullName, r.hifz ? rangeText(r.hifz) : "—", r.weeksRecorded ? rangeText(r.review) : "—",
      r.absenceTotal, r.excuseTotal, r.lastGrade ? (label.get(r.lastGrade) ?? r.lastGrade) : "—", r.weeksRecorded];
    row.font = { name: FONT };
  });
  return { buffer: await wb.xlsx.writeBuffer() as ArrayBuffer, filename: `تقرير-شهري-${m.circleName}-${m.month}.xlsx` };
}

// ═══ الكشوف الأولى (ق-02) ═════════════════════════════════════

const ROSTER_COLS = ["الاسم رباعياً", "سنة الميلاد", "جوال ولي الأمر", "تاريخ الالتحاق", "اتجاه الحفظ", "الحفظ الحالي (كما في الدفتر)"];
const DIR_LABEL: Record<Direction, string> = { backward: "من الناس", forward: "من البقرة" };

export async function rosterTemplate(q: Queryable, user: AuthUser, circleId: number) {
  const circle = await circleInScope(q, user, circleId);
  const wb = new ExcelJS.Workbook();
  const ws = rtlSheet(wb, "الكشف");
  ws.mergeCells(1, 1, 1, ROSTER_COLS.length);
  ws.getCell(1, 1).value = `كشف طلاب ${circle.name} · فرع ${circle.branch_name}`;
  ws.getCell(1, 1).font = { name: FONT, size: 14, bold: true };
  ws.getCell(2, 1).value = "سطر لكل طالب بترتيب الدفتر. «الحفظ الحالي» يُكتب كما في الدفتر، مثل: الملك، أو من النبأ إلى الناس، أو الجزء الثاني. وما لا يُفهم يُعرض عليك لتختاره.";
  ws.mergeCells(2, 1, 2, ROSTER_COLS.length);
  headRow(ws, ROSTER_COLS, [34, 12, 16, 15, 13, 34]);
  for (let r = FIRST_ROW; r < FIRST_ROW + 60; r++) {
    for (let c = 1; c <= ROSTER_COLS.length; c++) ws.getCell(r, c).fill = EDITABLE;
    ws.getCell(r, 5).dataValidation = { type: "list", allowBlank: true, formulae: ['"من الناس,من البقرة"'] };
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
  // قالب النظام: البيانات من السطر 8؛ وغيره: من السطر 2 (سطر العناوين أولاً)
  const first = fromTemplate ? FIRST_ROW : 2;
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
    const enrolled = cellText(row.getCell(4).value);
    const key = nameKey(fullName);
    if (keys.has(key)) errors.push(message("ROSTER_DUPLICATE_FILE", { other: keys.get(key)! }));
    else keys.set(key, r);
    const dup = await findDuplicate(q, circle.branch_id, key);
    out.push({
      row: r, fullName, birthYear: Number.isInteger(birthYear) ? birthYear : null,
      guardianPhone: cellText(row.getCell(3).value) || null,
      enrolledOn: /^\d{4}-\d{2}-\d{2}$/.test(enrolled) ? enrolled : null,
      direction, hifzText, hifz, errors, duplicateOf: dup?.id ?? null,
    });
    if (out.length > 300) throw badRequest("الكشف أطول من المسموح (300 طالب). قسّمه على الحلقات.");
  }
  if (!out.length) throw badRequest("لم يُعثر على أسماء في الملف. اكتب الأسماء في العمود الأول.");
  return out;
}

// ═══ جدول من شاشة الإدارة (الإحصاء، وقوائم الطلاب) ════════════════

/** الجدول كما تراه المديرة. القيم نصوص وأعداد فقط، فلا تُكتب معادلة. */
export async function tableXlsx(b: Record<string, unknown>) {
  const title = str(b.title, "العنوان", 150);
  const sub = typeof b.sub === "string" ? b.sub.slice(0, 500) : "";
  const cols = Array.isArray(b.columns) ? b.columns.map((c) => str(c, "العمود", 60)) : [];
  if (!cols.length || cols.length > 12 || !Array.isArray(b.rows) || b.rows.length > 5000) throw badRequest("الجدول غير صالح.");
  const rows = b.rows.map((r) => {
    if (!Array.isArray(r) || r.length !== cols.length) throw badRequest("الجدول غير صالح.");
    return r.map((v) => (typeof v === "number" ? v : String(v ?? "").slice(0, 300)));
  });
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("البيانات", { views: [{ rightToLeft: true, state: "frozen", ySplit: 4 }] });
  const put = (n: number, values: (string | number)[], font: object) => {
    const row = ws.getRow(n);
    row.values = values;
    row.font = { name: "Arial", ...font };
  };
  put(1, [`${title} · مركز الشفاء`], { size: 14, bold: true });
  put(2, [sub], { color: { argb: "FF555555" } });
  put(4, cols, { bold: true });
  rows.forEach((r, i) => put(5 + i, r, {}));
  cols.forEach((c, i) => {
    ws.getColumn(i + 1).width = Math.min(40, Math.max(12, c.length + 2, ...rows.slice(0, 200).map((r) => String(r[i]).length + 2)));
  });
  return { buffer: await wb.xlsx.writeBuffer() as ArrayBuffer, filename: `${title.replace(/[\\/:*?"<>|]/g, " ")}.xlsx` };
}
