// قالب Excel (ق-04، §8) والكشوف الأولى (ق-02) والتصدير (ق-11، ق-13).
// القالب هو التقرير الأسبوعي نفسه: معبأ من الأسبوع السابق، والرقم والاسم مقفلان، والسور والتقدير قوائم منسدلة.
// قراءة الملف تمر بالقواعد نفسها (ASR-05)، وكل خطأ برقم سطره وسببه بالعربية، ولا يُحفظ شيء حتى يُصحَّح.
import ExcelJS from "exceljs";
import {
  JUZ_COUNT, SURAHS, isFourPartName, message, monthLabel, nameKey, normalizeArabic, parseLegacyRange,
  parsePositionCell, parseUnitCell, prefillEntry, surahName, unitLabel, validateWeeklyEntry, weekLabel,
  type Direction, type MonthlyDTO, type Range, type RosterRowPreview, type StoredRecord, type Unit,
  type WeekCommand, type WeekErrorDetail, type WeeklyEntry,
} from "@alshifa/domain";
import type { Queryable } from "../db/db";
import type { AuthUser } from "../auth/sessions";
import { ApiError, badRequest, invalid } from "../http";
import { circleInScope, pct, toRecord, RECORD_COLS, type CircleRow, type RecordRow } from "./common";
import { loadWeekRecords, rangeText } from "./weeks";
import { findDuplicate } from "./students";

/** حد حجم الملف المرفوع: قالب حلقة ببضع عشرات من الطلاب أقل من 100 كيلوبايت. */
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

const MARKER = "alshifa-week-v1";
const ROSTER_MARKER = "alshifa-roster-v1";
const LISTS = "قوائم";
const META = "النظام";
const HEADER_ROW = 7;
const FIRST_ROW = 8;

const COLS = ["الرقم", "الاسم رباعياً", "الغياب", "العذر", "الحفظ: الوحدة", "من", "إلى", "المراجعة: الوحدة", "من", "إلى", "التقدير", "ملاحظة"];
const WIDTHS = [9, 34, 8, 8, 12, 14, 14, 14, 14, 14, 11, 26];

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
    if ("text" in v) return String(v.text).trim();
    if (v instanceof Date) return v.toISOString().slice(0, 10);
  }
  return String(v).trim();
}

const unitName = (u: Unit) => (u === "surah" ? "سورة" : "جزء");
const posCell = (u: Unit, n: number) => (u === "surah" ? surahName(n) : n);

async function gradeList(q: Queryable) {
  return q.query<{ code: string; label: string }>("select code, label from grade_scale where is_active order by sort_order");
}

async function circleStudents(q: Queryable, circleId: number) {
  return q.query<{ id: number; full_name: string; direction: Direction; bu: Unit | null; bf: number | null; bt: number | null }>(
    `select id, full_name, memorization_direction as direction,
            initial_hifz_unit as bu, initial_hifz_from as bf, initial_hifz_to as bt
       from students where circle_id = $1 and status in ('regular', 'dropout') order by notebook_order, id`,
    [circleId],
  );
}

/** آخر سجل قبل الأسبوع لكل طالب: للتعبئة ولمقارنة التراجع. */
async function previousRecords(q: Queryable, ids: number[], weekStart: string): Promise<Map<number, StoredRecord>> {
  const rows = await q.query<RecordRow>(
    `select distinct on (r.student_id) ${RECORD_COLS} from weekly_records r
      where r.student_id = any($1::int[]) and r.week_start < $2 order by r.student_id, r.week_start desc`,
    [ids, weekStart],
  );
  return new Map(rows.map((r) => [r.student_id, toRecord(r)]));
}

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
  const [students, grades, current] = await Promise.all([circleStudents(q, circleId), gradeList(q), loadWeekRecords(q, circleId, weekStart)]);
  const prev = await previousRecords(q, students.map((s) => s.id), weekStart);
  const gradeLabel = new Map(grades.map((g) => [g.code, g.label]));
  const now = new Map(current.map((r) => [r.studentId, r]));

  const wb = new ExcelJS.Workbook();
  wb.creator = "مركز الشفاء";
  const ws = rtlSheet(wb, "الأسبوع");
  const lists = addLists(wb, grades.map((g) => g.label));
  header(ws, "التقرير الأسبوعي للحلقة · مركز الشفاء", [
    ["الفرع", circle.branch_name], ["الحلقة", circle.name],
    ["المعلم", circle.teacher_name], ["الأسبوع", `${weekLabel(weekStart)} (${weekStart})`],
    ["أيام الانعقاد", circle.meeting_days], ["عدد الطلاب", students.length],
  ]);
  ws.getCell(5, 1).value = "املأ الخانات الملونة فقط. الرقم والاسم لا يُعدَّلان. السور والأجزاء والتقدير من القوائم. والمراجعة قد تكون «لا مراجعة».";
  ws.mergeCells(5, 1, 5, COLS.length);
  ws.getCell(5, 1).font = { name: FONT, italic: true, color: { argb: "FF6B5A4A" } };
  headRow(ws, COLS, WIDTHS);

  students.forEach((st, i) => {
    const r = FIRST_ROW + i;
    // إن رُفع الأسبوع من قبل يُنزَّل كما رُفع، وإلا يُعبأ من السابق (ق-03)
    const done = now.get(st.id);
    const e: WeeklyEntry = done ? { ...done, note: done.note ?? "" } : prefillEntry(prev.get(st.id), st.direction,
      st.bu ? { unit: st.bu, from: st.bf!, to: st.bt! } : null);
    const row = ws.getRow(r);
    row.values = [
      st.id, st.full_name, e.absenceDays, e.excuseDays,
      e.hifz ? unitName(e.hifz.unit) : "", e.hifz ? posCell(e.hifz.unit, e.hifz.from) : "", e.hifz ? posCell(e.hifz.unit, e.hifz.to) : "",
      e.review ? unitName(e.review.unit) : "لا مراجعة", e.review ? posCell(e.review.unit, e.review.from) : "", e.review ? posCell(e.review.unit, e.review.to) : "",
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
      formulae: [0, circle.meeting_days], errorTitle: "قيمة غير صحيحة", error: `عدد من 0 إلى ${circle.meeting_days}` };
    row.getCell(3).dataValidation = days;
    row.getCell(4).dataValidation = days;
    row.getCell(5).dataValidation = { type: "list", allowBlank: false, formulae: ['"سورة,جزء"'], showErrorMessage: true, error: "اختر سورة أو جزء" };
    row.getCell(8).dataValidation = { type: "list", allowBlank: false, formulae: ['"سورة,جزء,لا مراجعة"'], showErrorMessage: true, error: "اختر من القائمة" };
    for (const [unitCol, cols] of [[5, [6, 7]], [8, [9, 10]]] as const) {
      const u = `$${String.fromCharCode(64 + unitCol)}${r}`;
      for (const c of cols) {
        row.getCell(c).dataValidation = {
          type: "list", allowBlank: true, showErrorMessage: true, error: "اختر من القائمة",
          formulae: [`IF(${u}="جزء",${lists.juz},${lists.surahs})`],
        };
      }
    }
    row.getCell(11).dataValidation = { type: "list", allowBlank: false, formulae: [lists.grades], showErrorMessage: true, error: "اختر التقدير من القائمة" };
    row.getCell(12).dataValidation = { type: "textLength", operator: "lessThanOrEqual", formulae: [200], allowBlank: true, showErrorMessage: true, error: "200 حرف على الأكثر" };
  });

  const meta = wb.addWorksheet(META);
  meta.state = "veryHidden";
  meta.getCell("A1").value = MARKER;
  meta.getCell("A2").value = circle.id;
  meta.getCell("A3").value = weekStart;
  meta.getCell("A4").value = circle.meeting_days;
  await ws.protect("", { selectLockedCells: true, selectUnlockedCells: true, formatColumns: true, formatRows: true });

  return { buffer: await wb.xlsx.writeBuffer() as ArrayBuffer, filename: `أسبوع-${circle.name}-${weekStart}.xlsx` };
}

export interface ParsedWeek {
  command: Omit<WeekCommand, "idempotencyKey">;
  /** تراجع يحتاج تأكيد المشرف (R8) */
  regressions: { row: number; studentId: number; name: string }[];
}

/** قراءة القالب المرفوع وتحويله إلى أمر رفع الأسبوع، أو أخطاء بأرقام الأسطر. */
export async function parseWeekFile(
  q: Queryable, user: AuthUser, circleId: number, weekStart: string, data: ArrayBuffer, confirmed: Set<number>,
): Promise<ParsedWeek> {
  const circle = await circleInScope(q, user, circleId);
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
  const meetingDays = Number(cellText(meta.getCell("A4").value)) || circle.meeting_days;

  const [students, grades] = await Promise.all([circleStudents(q, circleId), gradeList(q)]);
  const prev = await previousRecords(q, students.map((s) => s.id), weekStart);
  const byId = new Map(students.map((s) => [s.id, s]));
  const gradeByLabel = new Map(grades.map((g) => [normalizeArabic(g.label), g.code]));
  const errors: WeekErrorDetail[] = [];
  const regressions: ParsedWeek["regressions"] = [];
  const records: WeekCommand["records"] = [];
  const seen = new Map<number, number>();
  const err = (row: number, reason: string, studentId?: number) =>
    errors.push({ row, studentId, message: message("XL_ROW", { row, reason }) });

  for (let r = FIRST_ROW; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const idText = cellText(row.getCell(1).value);
    if (!idText) continue;
    const id = Number(idText);
    const st = byId.get(id);
    if (!st) { err(r, message("XL_UNKNOWN_STUDENT", { id: idText })); continue; }
    if (seen.has(id)) { err(r, message("XL_DUPLICATE_STUDENT", { id })); continue; }
    seen.set(id, r);

    const num = (c: number, column: string) => {
      const t = cellText(row.getCell(c).value).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
      if (t === "") return 0; // §8: صفر افتراضياً
      const n = Number(t);
      if (!Number.isInteger(n) || n < 0) { err(r, message("XL_BAD_NUMBER", { value: t, column }), id); return NaN; }
      return n;
    };
    const range = (uc: number, column: string, allowNone: boolean): Range | null | undefined => {
      const ut = cellText(row.getCell(uc).value);
      const unit = parseUnitCell(ut);
      if (unit === "none" && allowNone) return null;
      if (!unit || unit === "none") {
        err(r, message("XL_BAD_UNIT", { column, orNone: allowNone ? " أو «لا مراجعة»" : "" }), id);
        return undefined;
      }
      const ends = [uc + 1, uc + 2].map((c, k) => {
        const t = cellText(row.getCell(c).value);
        const n = parsePositionCell(unit, t);
        if (n === null) {
          err(r, message("XL_BAD_POSITION", { value: t || "فارغ", column: `${column} ${k ? "إلى" : "من"}`, unit: unit === "surah" ? "سورة" : "جزءاً" }), id);
        }
        return n;
      });
      return ends[0] && ends[1] ? { unit, from: ends[0], to: ends[1] } : undefined;
    };
    const absenceDays = num(3, "الغياب");
    const excuseDays = num(4, "العذر");
    const hifz = range(5, "الحفظ", false);
    const review = range(8, "المراجعة", true);
    const gradeText = cellText(row.getCell(11).value);
    const grade = gradeByLabel.get(normalizeArabic(gradeText));
    if (!grade) err(r, message("XL_BAD_GRADE", { value: gradeText || "فارغ" }), id);
    const note = cellText(row.getCell(12).value);
    if (Number.isNaN(absenceDays) || Number.isNaN(excuseDays) || hifz === undefined || review === undefined || !grade) continue;

    const entry: WeeklyEntry = { absenceDays, excuseDays, hifz, review, grade, note, regressionConfirmed: confirmed.has(id) };
    for (const i of validateWeeklyEntry(entry, { meetingDays, gradeCodes: grades.map((g) => g.code), direction: st.direction, previousHifz: prev.get(id)?.hifz ?? null })) {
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
    throw new ApiError(422, "VALIDATION", "في الملف تراجع في الحفظ يحتاج تأكيدك قبل الحفظ.",
      regressions.map((x) => ({ row: x.row, studentId: x.studentId, message: message("XL_ROW", { row: x.row, reason: `${x.name}: ${message("HIFZ_REGRESSED")}` }) })),
      { regressions });
  }
  return { command: { circleId, weekStart, meetingDays, records }, regressions };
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
    ["الحالة", m.managerApproved ? `معتمد من ${m.managerApproved.by}` : m.supervisorApproved ? `اعتمده ${m.supervisorApproved.by}، بانتظار المديرة` : "بانتظار اعتماد المشرف"],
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
