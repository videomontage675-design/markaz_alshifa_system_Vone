// قالب Excel (ق-04، §8) والكشوف الأولى (ق-02) والتصدير (ق-11، ق-13).
// القالب هو التقرير الأسبوعي نفسه: معبأ من الأسبوع السابق، والرقم والاسم مقفلان، والسور والتقدير قوائم منسدلة.
// قراءة الملف تمر بالقواعد نفسها (ASR-05)، وكل خطأ برقم سطره وسببه بالعربية، ولا يُحفظ شيء حتى يُصحَّح.
import ExcelJS from "exceljs";
import {
  JUZ_COUNT, percentText, MONTHLY_STATUS_LABELS, SERIAL, SIGN_ALL, STALL_WEEKS, SURAHS, absentEntry, ayahCount, columnGroups, columnLooks, exceptionsSummary, frontier, isFourPartName, message, monthLabel, nameKey, normalizeArabic, parseLegacyRange,
  parsePlaceCell, placeCells, placeText, prefillEntry, surahName, unitLabel, validateWeeklyEntry, weekLabel, weekRoster, wholeSurah,
  type Direction, type MonthlyDTO, type Range, type ReportColumn, type ReportSection, type RosterRowPreview, type StoredRecord, type Unit,
  type WeekCommand, type WeekErrorDetail, type WeekPreview, type WeeklyEntry,
} from "@alshifa/domain";
import type { Queryable } from "../db/db";
import type { AuthUser } from "../auth/sessions";
import { ApiError, badRequest, invalid, str } from "../http";
import { circleInScope, type CircleRow } from "./organization";
import { toRecord, RECORD_COLS, type RecordRow } from "./week-data";
import { loadSubmission, loadWeekRecords, openSubmission, weekRecordsOf } from "./weeks";
import { fromTo, officialSheet, type Col, type Group } from "./excel-style";
import { findDuplicate } from "./students";

/** حد حجم الملف المرفوع: قالب حلقة ببضع عشرات من الطلاب أقل من 100 كيلوبايت. */
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

/** الرقم يزيد مع كل تغيير لأعمدة القالب: ما نُزّل قبله يُطلب تنزيله من جديد */
const MARKER = "alshifa-week-v2", OLD_MARKER = "alshifa-week-v1";
const ROSTER_MARKER = "alshifa-roster-v1";
const LISTS = "قوائم";
const META = "النظام";

/** قالب الأسبوع. الرقم في النظام في عمود مخفي بعد الجدول، والظاهر «م». */
const WEEK_COLUMNS: (Col | Group)[] = [
  { title: "م", width: 5 }, { title: "اسم الطالب", width: 31, text: true, bold: true },
  { title: "الحضور", cols: [{ title: "غياب", width: 7 }, { title: "عذر", width: 7 }] },
  fromTo("الحفظ"), fromTo("المراجعة"),
  { title: "التقدير", width: 11 }, { title: "ملاحظة", width: 22, text: true },
];
const NAME = 2, ABSENCE = 3, EXCUSE = 4, HIFZ = 5, REVIEW = 7, GRADE = 9, NOTE = 10, ID = 11;
/** في عمود الرقم: سطر من أسفل القالب (الخلاصة والتوقيع)، لا طالب */
const FOOT = "—";
/** أول سطري العناوين، وبعدهما الطلاب */
const WEEK_HEAD = 8;
/** أسماء الخانات في رسائل الخطأ */
const COL_NAMES = ["م", "الاسم", "الغياب", "العذر", "الحفظ «من»", "الحفظ «إلى»", "المراجعة «من»", "المراجعة «إلى»", "التقدير", "الملاحظة"];

function addLists(wb: ExcelJS.Workbook, grades: string[]) {
  const ls = wb.addWorksheet(LISTS);
  ls.state = "veryHidden";
  // «لا مراجعة» أول القائمة، فقائمة الحفظ تبدأ من السطر الثاني
  const places = ["لا مراجعة", ...SURAHS, ...Array.from({ length: JUZ_COUNT }, (_, i) => placeText("juz", i + 1))];
  places.forEach((p, i) => { ls.getCell(i + 1, 1).value = p; });
  grades.forEach((g, i) => { ls.getCell(i + 1, 2).value = g; });
  return { places: `'${LISTS}'!$A$2:$A$${places.length}`, reviewed: `'${LISTS}'!$A$1:$A$${places.length}`, grades: `'${LISTS}'!$B$1:$B$${grades.length}` };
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

const weekTitle = (weekStart: string) => weekLabel(weekStart);
const totalsText = (students: number, absent: number, excused: number, meetingDays: number) =>
  `عدد الطلاب: ${students}     مجموع الغياب: ${absent}     مجموع العذر: ${excused}     نسبة الحضور: ${percentText(students ? Math.max(0, 1 - (absent + excused) / (meetingDays * students)) : null)}`;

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
  const sheet = officialSheet(wb, "الأسبوع", {
    title: "التقرير الأسبوعي للحلقة", sub: weekTitle(weekStart), columns: WEEK_COLUMNS,
    info: [["الفرع", circle.branch_name], ["الحلقة", circle.name], ["المعلم", circle.teacher_name],
      ["بداية الأسبوع", `السبت ${weekTitle(weekStart).replace("أسبوع ", "")}`], ["أيام الانعقاد", meetingDays], ["عدد الطلاب", students.length]],
  });
  const { ws, first } = sheet;
  const lists = addLists(wb, grades.map((g) => g.label));
  sheet.rows(students.map((st, i) => {
    const e = templateEntry(st, now.get(st.id), history.get(st.id)!, meetingDays);
    return [i + 1, st.full_name, e.absenceDays, e.excuseDays, ...placeCells(e.hifz, ""), ...placeCells(e.review), gradeLabel.get(e.grade) ?? "", e.note ?? ""];
  }));
  students.forEach((st, i) => {
    const row = ws.getRow(first + i);
    row.getCell(ID).value = st.id;
    for (let c = ABSENCE; c <= NOTE; c++) row.getCell(c).protection = { locked: false };
    const days = { type: "whole" as const, operator: "between" as const, allowBlank: true, showErrorMessage: true,
      formulae: [0, meetingDays], errorTitle: "قيمة غير صحيحة", error: `عدد من 0 إلى ${meetingDays}` };
    row.getCell(ABSENCE).dataValidation = days;
    row.getCell(EXCUSE).dataValidation = days;
    // القائمة تساعد ولا تمنع: رقم الآية يُكتب بعد اسم السورة. والفحص عند الرفع
    for (const c of [HIFZ, HIFZ + 1, REVIEW, REVIEW + 1]) {
      const from = c === HIFZ || c === REVIEW;
      row.getCell(c).dataValidation = {
        type: "list", allowBlank: true, showErrorMessage: false, formulae: [c === REVIEW ? lists.reviewed : lists.places],
        showInputMessage: true, promptTitle: from ? "من" : "إلى",
        prompt: from ? "السورة ثم رقم الآية، مثل: عبس 1. وبلا رقم: من أولها." : "السورة ثم رقم الآية، مثل: عبس 42، أو رقم الآية وحده. وبلا رقم: إلى آخرها.",
      };
    }
    row.getCell(GRADE).dataValidation = { type: "list", allowBlank: false, formulae: [lists.grades], showErrorMessage: true, error: "اختر التقدير من القائمة" };
    row.getCell(NOTE).dataValidation = { type: "textLength", operator: "lessThanOrEqual", formulae: [200], allowBlank: true, showErrorMessage: true, error: "200 حرف على الأكثر" };
  });
  // الخلاصة معادلة: تتغير مع ما يكتبه المشرف
  const last = first + students.length - 1;
  const sum = (c: number) => students.reduce((n, _, i) => n + Number(ws.getCell(first + i, c).value), 0);
  const foot = [sheet.summary(students.length ? {
    formula: `"عدد الطلاب: ${students.length}     مجموع الغياب: "&SUM(C${first}:C${last})&"     مجموع العذر: "&SUM(D${first}:D${last})&"     نسبة الحضور: "&ROUND(100*(1-SUM(C${first}:D${last})/${meetingDays * students.length}),0)&"%"`,
    result: totalsText(students.length, sum(ABSENCE), sum(EXCUSE), meetingDays),
  } : "لا طلاب في هذه الحلقة")];
  foot.push(sheet.note("الأسماء مقفلة، وبقية الخانات للمشرف. «من» و«إلى»: اختر السورة من القائمة، ثم اكتب رقم الآية بعدها. المراجعة سورة واحدة أو جزء: آخر ما راجعه الطالب. ومن لم يراجع: اختر «لا مراجعة» وامسح «إلى»."));
  foot.push(sheet.signatures(SIGN_ALL));
  for (const r of foot) ws.getCell(r, ID).value = FOOT;
  ws.getColumn(ID).hidden = true;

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
  if (meta && cellText(meta.getCell("A1").value) === OLD_MARKER) throw badRequest(message("XL_COLUMNS_CHANGED"));
  if (!meta || !ws || cellText(meta.getCell("A1").value) !== MARKER) throw badRequest(message("XL_NOT_TEMPLATE"));
  if (Number(cellText(meta.getCell("A2").value)) !== circle.id || cellText(meta.getCell("A3").value) !== weekStart) {
    throw badRequest(message("XL_WRONG_CIRCLE"));
  }
  const titles = WEEK_COLUMNS.flatMap((g) => ("cols" in g ? g.cols.map((c) => [g.title, c.title]) : [[g.title, g.title]]));
  if (titles.some((pair, i) => pair.some((t, k) => normalizeArabic(cellText(ws.getCell(WEEK_HEAD + k, i + 1).value)) !== normalizeArabic(t)))) {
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

  for (let r = WEEK_HEAD + 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const idText = cellText(row.getCell(ID).value);
    const nameText = cellText(row.getCell(NAME).value);
    if (idText === FOOT) continue;
    if (!idText) {
      const filled = COL_NAMES.some((_, i) => i > 0 && cellText(row.getCell(i + 1).value));
      if (filled) err(r, message("XL_NO_ID", { name: nameText ? ` («${nameText}»)` : "" }));
      continue;
    }
    const id = Number(idText);
    const st = byId.get(id);
    if (!st) { err(r, message("XL_UNKNOWN_STUDENT", { name: nameText || idText })); continue; }
    if (seen.has(id)) { err(r, message("XL_DUPLICATE_STUDENT", { name: st.full_name })); continue; }
    seen.set(id, r);
    if (nameKey(nameText) !== nameKey(st.full_name)) {
      err(r, message("XL_NAME_MISMATCH", { name: st.full_name, value: nameText || "فارغ" }), id);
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
    const given = templateEntry(st, uploadedOf.get(id), history.get(id)!, meetingDays);
    /** خليتا «من» و«إلى» (ADR-0008). was: ما كتبه القالب فيهما. */
    const range = (from: number, column: string, was: Range | null): Range | null | undefined => {
      const isReview = from === REVIEW;
      const texts = [cellText(row.getCell(from).value), cellText(row.getCell(from + 1).value)] as const;
      const fail = (code: Parameters<typeof message>[0], values: Record<string, string | number> = {}) => { err(r, message(code, { column, ...values }), id); return undefined; };
      // لم يُمسّ: يبقى كما كان، ولو كان سجلاً قديماً بلا آيات أو من سورة إلى سورة
      if (was && placeCells(was).every((t, k) => t === texts[k])) return was;
      const a = parsePlaceCell(texts[0]);
      if (a === "none" && isReview) return texts[1] ? fail("XL_REVIEW_BOTH") : null;
      const start = a && a !== "none" ? a : undefined;
      const b = parsePlaceCell(texts[1], start);
      const end = b && b !== "none" ? b : undefined;
      const unread = (k: 0 | 1) => {
        const t = texts[k];
        fail(!t ? "XL_BLANK" : /جزء/.test(t) ? "XL_BAD_JUZ" : "XL_BAD_SURAH", { value: t, column: `${column} «${k ? "إلى" : "من"}»` });
      };
      if (!start) unread(0);
      // رقم وحده في «إلى» لا يُفهم دون «من»: يكفي خطأ «من»
      if (!end && (start || !/^[\d٠-٩]+$/.test(texts[1]))) unread(1);
      if (!start || !end) return undefined;
      if (start.unit !== end.unit) return fail("XL_UNIT_MIXED");
      if (start.n !== end.n) {
        if (isReview) return fail("XL_REVIEW_ONE", { value: `${texts[0]} إلى ${texts[1]}` });
        if (start.ayah !== undefined || end.ayah !== undefined) return fail("XL_AYAH_ONE");
      }
      if (start.unit === "juz" || start.n !== end.n) return { unit: start.unit, from: start.n, to: end.n };
      const max = ayahCount(start.n);
      const bad = [start.ayah, end.ayah].find((v) => v !== undefined && (v < 1 || v > max));
      if (bad !== undefined) return fail("XL_BAD_AYAH", { value: bad, surah: surahName(start.n), max });
      return { ...wholeSurah(start.n), fromAyah: start.ayah ?? 1, toAyah: end.ayah ?? max };
    };
    const absenceDays = num(ABSENCE, "الغياب");
    const excuseDays = num(EXCUSE, "العذر");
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
    if (!seen.has(st.id)) errors.push({ studentId: st.id, message: message("XL_MISSING_STUDENT", { name: st.full_name }) });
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
  const absent = records.reduce((n, r) => n + r.absenceDays, 0), excused = records.reduce((n, r) => n + r.excuseDays, 0);
  const sheet = officialSheet(wb, "التقرير الأسبوعي", {
    title: "التقرير الأسبوعي للحلقة", sub: weekTitle(weekStart),
    info: [["الفرع", circle.branch_name], ["الحلقة", circle.name], ["المعلم", circle.teacher_name],
      ["بداية الأسبوع", `السبت ${weekTitle(weekStart).replace("أسبوع ", "")}`], ["أيام الانعقاد", md], ["عدد الطلاب", records.length]],
    columns: [
      { title: "م", width: 5 }, { title: "اسم الطالب", width: 31, text: true, bold: true },
      { title: "الحضور", cols: [{ title: "حضور", width: 7 }, { title: "غياب", width: 7 }, { title: "عذر", width: 7 }] },
      fromTo("الحفظ"), fromTo("المراجعة"),
      { title: "التقدير", width: 11 }, { title: "ملاحظة", width: 22, text: true },
    ],
  });
  sheet.rows(records.map((r, i) => [i + 1, name.get(r.studentId) ?? "", Math.max(0, md - r.absenceDays - r.excuseDays), r.absenceDays, r.excuseDays,
    ...placeCells(r.hifz), ...placeCells(r.review), label.get(r.grade) ?? r.grade, r.note ?? ""]));
  sheet.summary(totalsText(records.length, absent, excused, md));
  sheet.signatures(SIGN_ALL);
  return { buffer: await wb.xlsx.writeBuffer() as ArrayBuffer, filename: `تقرير-أسبوعي-${circle.name}-${weekStart}.xlsx` };
}

export async function monthlyXlsx(m: MonthlyDTO, grades: { code: string; label: string }[]) {
  const label = new Map(grades.map((g) => [g.code, g.label]));
  const wb = new ExcelJS.Workbook();
  const { rows } = m.report;
  const sheet = officialSheet(wb, "التقرير الشهري", {
    title: "التقرير الشهري للحلقة", sub: `شهر ${monthLabel(m.month)}`,
    info: [["الفرع", m.branchName], ["الحلقة", m.circleName], ["المعلم", m.teacherName],
      ["الحالة", m.managerApproved ? `معتمد من ${m.managerApproved.by}` : MONTHLY_STATUS_LABELS[m.status]],
      ["الأسابيع الناقصة", m.report.missingWeeks.length ? m.report.missingWeeks.map(weekLabel).join("، ") : "لا يوجد"],
      ["عدد الطلاب", rows.length]],
    columns: [
      { title: "م", width: 5 }, { title: "اسم الطالب", width: 31, text: true, bold: true },
      fromTo("آخر الحفظ"), fromTo("آخر المراجعة"),
      { title: "مجموع الأيام", cols: [{ title: "غياب", width: 8 }, { title: "عذر", width: 8 }] },
      { title: "آخر تقدير", width: 12 }, { title: "الأسابيع المسجلة", width: 11 },
    ],
  });
  sheet.rows(rows.map((r, i) => [i + 1, r.fullName, ...placeCells(r.hifz, "—"), ...placeCells(r.review, r.weeksRecorded ? undefined : "—"),
    r.absenceTotal, r.excuseTotal, r.lastGrade ? (label.get(r.lastGrade) ?? r.lastGrade) : "—", r.weeksRecorded]));
  sheet.summary(`عدد الطلاب: ${rows.length}     مجموع الغياب: ${rows.reduce((n, r) => n + r.absenceTotal, 0)}     مجموع العذر: ${rows.reduce((n, r) => n + r.excuseTotal, 0)}`);
  sheet.signatures(SIGN_ALL);
  return { buffer: await wb.xlsx.writeBuffer() as ArrayBuffer, filename: `تقرير-شهري-${m.circleName}-${m.month}.xlsx` };
}

// ═══ الكشوف الأولى (ق-02) ═════════════════════════════════════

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
  // قالب النظام: البيانات من السطر 8؛ وغيره: من السطر 2 (سطر العناوين أولاً)
  const first = fromTemplate ? ROSTER_FIRST : 2;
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

// ═══ تقارير الشاشة (الإحصاء، والطلاب، والفروع، والداعمون) ════════════════

const clip = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const list = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);

function readSection(v: unknown): ReportSection {
  const bad = () => badRequest("الجدول غير صالح.");
  const b = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  if (!Array.isArray(b.columns) || !b.columns.length || b.columns.length > 12 || !Array.isArray(b.rows) || b.rows.length > 5000) throw bad();
  const columns = b.columns.map((c): ReportColumn => (c && typeof c === "object" ? { group: str(c.group, "العمود", 60), title: str(c.title, "العمود", 60) } : str(c, "العمود", 60)));
  const rows = b.rows.map((r) => {
    if (!Array.isArray(r) || r.length !== columns.length) throw bad();
    return r.map((x) => (typeof x === "number" ? x : String(x ?? "").slice(0, 300)));
  });
  return { heading: clip(b.heading, 100), columns, rows };
}

/** التقرير كما تراه المديرة (ReportDoc)، وكل جدول في ورقة. القيم نصوص وأعداد فقط، فلا تُكتب معادلة. */
export async function tableXlsx(b: Record<string, unknown>) {
  const title = str(b.title, "العنوان", 150);
  const sub = clip(b.sub, 500), summary = clip(b.summary, 300);
  const info = list(b.info, 9).flatMap((p): [string, string | number][] => (Array.isArray(p) ? [[clip(p[0], 60), typeof p[1] === "number" ? p[1] : clip(p[1], 150)]] : []));
  const signatures = list(b.signatures, 3).map((s) => clip(s, 40));
  const sections = [b, ...list(b.more, 8)].map(readSection);
  const wb = new ExcelJS.Workbook();
  const used = new Set<string>();
  sections.forEach((s, k) => {
    // اسم الورقة في Excel: 31 حرفاً على الأكثر، دون رموز، ولا يتكرر
    let name = (s.heading ?? "").replace(/[\\/:*?[\]']/g, " ").trim().slice(0, 28) || (k ? `جدول ${k + 1}` : "التقرير");
    if (used.has(name)) name = `${name.slice(0, 25)} ${k + 1}`;
    used.add(name);
    const looks = columnLooks(s);
    let next = 0;
    const leaf = (t: string): Col => {
      const i = next++;
      const width = t === SERIAL ? 6 : Math.min(45, Math.max(12, t.length + 3, ...s.rows.slice(0, 200).map((r) => String(r[i]).length + 3)));
      return { title: t, width, ...looks[i]! };
    };
    const sheet = officialSheet(wb, name, {
      title, sub: k ? [s.heading, sub].filter(Boolean).join(" · ") : sub, ...(!k && { info, note: clip(b.note, 1500) }),
      columns: columnGroups(s.columns).map((g) => (g.group ? { title: g.group, cols: g.titles.map(leaf) } : leaf(g.titles[0]!))),
    });
    sheet.rows(s.rows);
    if (!k && summary) sheet.summary(summary);
    if (!k && signatures.length) sheet.signatures(signatures);
  });
  return { buffer: await wb.xlsx.writeBuffer() as ArrayBuffer, filename: `${title.replace(/[\\/:*?"<>|]/g, " ")}.xlsx` };
}
