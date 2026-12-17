// قالب الأسبوع (ق-04، §8) وقراءته. القالب هو التقرير الأسبوعي نفسه: معبأ من الأسبوع السابق، والرقم والاسم مقفلان،
// والسور والتقدير قوائم منسدلة. قراءة الملف تمر بالقواعد نفسها (ASR-05)، وكل خطأ برقم سطره وسببه بالعربية، ولا يُحفظ شيء حتى يُصحَّح.
import ExcelJS from "exceljs";
import {
  JUZ_COUNT, SIGN_ALL, unitHasAyahs, STALL_WEEKS, SURAHS, absentEntry, ayahCount, exceptionsSummary, frontier, message, nameKey, normalizeArabic,
  parsePlaceCell, placeCells, placeText, prefillEntry, surahName, validateWeeklyEntry, weekRoster, wholeSurah, type Direction,
  type Range, type StoredRecord, type WeekCommand, type WeekErrorDetail, type WeekPreview, type WeeklyEntry,
} from "@alshifa/domain";
import type { Queryable } from "../../../shared/db/db";
import { positionSelect, readPosition, type PositionFields } from "../../../shared/persistence/positions";
import type { AuthUser } from "../../identity/index";
import { ApiError, badRequest, invalid } from "../../../shared/http";
import { circleInScope } from "../../organization/index";
import { toRecord, RECORD_COLS, type RecordRow } from "./week-data";
import { loadSubmission, loadWeekRecords, openSubmission, weekRecordsOf } from "../application/submit-week";
import { fromTo, officialSheet, type Col, type Group } from "../../../shared/excel/style";
import { cellText, gradeList, META, totalsText, weekTitle } from "../../../shared/excel/cells";

/** الرقم يزيد مع كل تغيير لأعمدة القالب: ما نُزّل قبله يُطلب تنزيله من جديد */
const MARKER = "alshifa-week-v2", OLD_MARKER = "alshifa-week-v1";
const LISTS = "قوائم";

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
  return unitHasAyahs(r.unit) ? wholeSurah(n) : { unit: r.unit, from: n, to: n };
}

/** طلاب كشف الأسبوع، بالقاعدة نفسها التي في الواجهة والخادم (weekRoster). */
async function rosterOf(q: Queryable, circleId: number, weekStart: string, uploaded: boolean) {
  const current = await q.query<{ id: number; full_name: string; status: string; direction: Direction } & PositionFields<"base">>(
    `select id, full_name, status, memorization_direction as direction, ${positionSelect("students", "baseline", "base")}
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
const baselineOf = (st: RosterStudent): Range | null => readPosition(st, "base");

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
      if (!unitHasAyahs(start.unit) || start.n !== end.n) return { unit: start.unit, from: start.n, to: end.n };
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
