// فترات التقارير (R25) وعرض الأسبوع (R26).
import { describe, expect, it } from "vitest";
import {
  limitText, monthsSpanned, previousWeeks, resolvePeriod, schoolYearStart, spanText, studyEndOf, timeSettingsFrom, weekTitle, withinLimit,
} from "./period";

const now = new Date("2026-12-13T08:00:00Z"); // الأحد، والأسبوع الجاري سبته 12 ديسمبر
const s = { school_year_start: { month: 9, day: 1 } };

describe("عرض الأسبوع (R26)", () => {
  it("من السبت إلى آخر يوم دراسي يضبطه المسؤول", () => {
    expect(studyEndOf("2026-12-12", 3)).toBe("2026-12-16");
    expect(studyEndOf("2026-12-12", 4)).toBe("2026-12-17");
    expect(spanText("2026-12-12", "2026-12-12", 3)).toBe("من السبت 12/12/2026 إلى الأربعاء 16/12/2026");
    expect(spanText("2026-11-28", "2026-12-12", 3)).toBe("من السبت 28/11/2026 إلى الأربعاء 16/12/2026");
  });
  it("هذا الأسبوع والأسبوع الماضي بالاسم", () => {
    expect(weekTitle("2026-12-12", now)).toBe("تقرير هذا الأسبوع");
    expect(weekTitle("2026-12-05", now)).toBe("تقرير الأسبوع الماضي");
    expect(weekTitle("2026-11-28", now)).toBe("تقرير أسبوع");
  });
});

describe("الفترة إلى أسابيع كاملة (R25)", () => {
  const w = (c: Parameters<typeof resolvePeriod>[0]) => resolvePeriod(c, s, now);
  it("الخيارات الجاهزة", () => {
    expect(w({ kind: "preset", preset: "week" }).weeks).toEqual(["2026-12-12"]);
    expect(w({ kind: "preset", preset: "month" }).weeks).toEqual(["2026-12-05", "2026-12-12"]);
    expect(w({ kind: "preset", preset: "last_month" }).weeks).toEqual(["2026-11-07", "2026-11-14", "2026-11-21", "2026-11-28"]);
    const last3 = w({ kind: "preset", preset: "last3" }).weeks;
    expect([last3[0], last3.at(-1), monthsSpanned(last3)]).toEqual(["2026-10-03", "2026-12-12", 3]);
    expect(w({ kind: "preset", preset: "school_year" }).weeks[0]).toBe("2026-09-05");
  });
  it("العام الدراسي يحتاج ضبط المسؤول، ويبدأ من آخر موعد مضى", () => {
    expect(resolvePeriod({ kind: "preset", preset: "school_year" }, { school_year_start: null }, now).error).toMatch(/مسؤول النظام/);
    expect(schoolYearStart({ month: 9, day: 1 }, "2027-03-01")).toBe("2026-09-01");
    expect(schoolYearStart({ month: 9, day: 1 }, "2026-09-01")).toBe("2026-09-01");
  });
  it("من تاريخ إلى تاريخ: يدخل الأسبوع إن وقع سبته فيها، ولا يدخل المستقبل", () => {
    expect(w({ kind: "dates", from: "2026-11-01", to: "2026-11-20" }).weeks).toEqual(["2026-11-07", "2026-11-14"]);
    expect(w({ kind: "dates", from: "2026-11-24", to: "2026-11-26" }).weeks).toEqual(["2026-11-21"]); // لا سبت بينهما: أسبوع اليوم الأول
    expect(w({ kind: "dates", from: "2026-12-01", to: "2027-01-30" }).weeks).toEqual(["2026-12-05", "2026-12-12"]);
    expect(w({ kind: "dates", from: "2026-11-20", to: "2026-11-01" }).error).toMatch(/بعد/);
  });
  it("من شهر إلى شهر", () => {
    const r = w({ kind: "months", from: "2026-10", to: "2026-11" }).weeks;
    expect([r[0], r.at(-1), r.length]).toEqual(["2026-10-03", "2026-11-28", 9]);
  });
  it("الفترة السابقة بالطول نفسه", () => {
    expect(previousWeeks(["2026-11-21", "2026-11-28"])).toEqual(["2026-11-07", "2026-11-14"]);
  });
});

describe("حد الفترة", () => {
  it("بالأسابيع أو بالأشهر، أو بلا حد", () => {
    const weeks = ["2026-10-31", "2026-11-07"]; // يمر بشهرين
    expect(withinLimit(weeks, { count: 1, unit: "month" })).toBe(false);
    expect(withinLimit(weeks, { count: 2, unit: "week" })).toBe(true);
    expect(withinLimit(weeks, null)).toBe(true);
    expect([limitText({ count: 3, unit: "month" }), limitText({ count: 1, unit: "week" })]).toEqual(["3 أشهر", "أسبوع واحد"]);
  });
  it("القيم الأولية لما لم يضبطه المسؤول", () => {
    expect(timeSettingsFrom({})).toEqual({ study_last_day: 3, school_year_start: null, report_max: { supervisor: { count: 3, unit: "month" }, manager: null }, low_attendance: 75, drop_alert: 10 });
    expect(timeSettingsFrom({ low_attendance: 80, drop_alert: 5 })).toMatchObject({ low_attendance: 80, drop_alert: 5 });
  });
});
