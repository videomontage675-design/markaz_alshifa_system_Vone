// تصدير التقارير إلى Excel: الأسبوعي (ق-13)، والشهري (ق-11)، وتقارير الشاشة (الإحصاء، والطلاب، والفروع، والداعمون).
// يقرأ ولا يكتب.
import ExcelJS from "exceljs";
import {
  MONTHLY_STATUS_LABELS, SERIAL, SIGN_ALL, columnGroups, columnLooks, monthLabel, placeCells, weekLabel, type MonthlyDTO,
  type ReportColumn, type ReportSection,
} from "@alshifa/domain";
import type { Queryable } from "../../../shared/db/db";
import type { AuthUser } from "../../identity/index";
import { ApiError, badRequest, str } from "../../../shared/http";
import { circleInScope } from "../../organization/index";
import { loadWeekRecords } from "../../weekly/index";
import { fromTo, officialSheet, type Col } from "../../../shared/excel/style";
import { gradeList, totalsText, weekTitle } from "../../../shared/excel/cells";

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

// ═══ تقارير الشاشة ═══════════════════════════════════════════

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
